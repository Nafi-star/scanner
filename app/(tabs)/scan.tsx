'use client';

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  StyleSheet,
  Platform,
  PanResponder,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useCameraPermissions, CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { useRouter, useNavigation } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '@/store/store';
import type { DocumentData, DocumentCategory } from '@/types/scanner-types';
import {
  OtherDocumentType,
  type DocumentMetadata,
} from '@/types/scanner-types';
import {
  fetchCompanies,
  selectCompany,
  fetchActiveTaxPeriods, // KEEP THIS ONE!
  fetchTaxYears, // NEW IMPORT for fetching tax years
  selectTaxYear, // NEW IMPORT for selecting a tax year
  fetchTaxPeriodsByTaxYear, // NEW IMPORT for year-specific tax periods
  selectTaxPeriod,
  clearTaxPeriods,
  clearTaxYears, // NEW IMPORT to clear tax years state if needed
  getBusinessIdFromOrganization, // NEW IMPORT if you use this helper
} from '@/store/slices/bussiness';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Get device dimensions
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Device-independent constants for cropping that scale based on base units rather than pixels
// This ensures consistent behavior across different screen sizes and densities
const CROP_CONSTANTS = {
  // Use percentage-based values for sizes that should scale with the screen
  MIN_CROP_SIZE_PERCENTAGE: 0.1, // 10% of the crop container
  HANDLE_SIZE_PERCENTAGE: 0.06, // 6% of the smaller dimension for handles
  BORDER_WIDTH_PERCENTAGE: 0.005, // 0.5% of the smaller dimension for borders

  // Some fixed dimensions in dp (density-independent pixels) for elements that should be fixed size
  HANDLE_TOUCH_AREA: 44, // iOS minimum touch target size (in dp)
  GRID_LINE_WIDTH: 1,
};

// Define a type for scanned documents
interface ScannedDocument {
  id: string;
  imageUri: string;
  extractedText?: string;
  showInfo?: boolean;
  expandedText?: boolean;
  parsedData?: DocumentData;
  editedUri?: string;
  hasCheckmark?: boolean;
}

// Document types with Invoice as default
const DOCUMENT_TYPES = {
  purchase: ['Invoice', 'General', 'WH1', 'WH2'],
  sale: ['Invoice', 'General', 'GV1', 'GV2'],
  other: Object.values(OtherDocumentType),
};

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();
  const [localSelectedTaxYearId, setLocalSelectedTaxYearId] = useState<
    number | null
  >(null);

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    taxYears = [], // NEW: State for fetched tax years
    selectedTaxYear: reduxSelectedTaxYear, // NEW: State for currently selected tax year
    activeTaxPeriods = [],
    selectedTaxPeriod: reduxSelectedTaxPeriod,
    loading: companiesLoading = false,
    taxYearsLoading = false, // NEW: Loading state for tax years
    taxPeriodsLoading = false, // NEW: Loading state for tax periods for any method
  } = useSelector((state: RootState) => state.bussiness);

  console.log('Tax periods', activeTaxPeriods);

  useEffect(() => {
    const fetchAndLogTaxYears = async () => {
      console.log(
        'DEBUG_API: Attempting to fetch tax years directly from API...'
      );
      try {
        const data = await dispatch(fetchTaxYears()).unwrap();
        console.log('DEBUG_API: Raw Tax Years API Data:', data);
      } catch (error) {
        console.error('DEBUG_API: Error fetching tax years:', error);
      }
    };

    fetchAndLogTaxYears();
  }, [dispatch]);

  // State for selection flow - Set Invoice as default for purchase and sale
  const [step, setStep] = useState<
    'company' | 'document' | 'taxPeriod' | 'scan'
  >('company');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [activeYear, setActiveYear] = useState<number | null>(null);

  const [transactionType, setTransactionType] =
    useState<DocumentCategory>('purchase');
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(
    'Invoice'
  ); // Default to Invoice
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (taxYears.length > 0 && !reduxSelectedTaxYear && selectedCompany) {
      const activeYear = taxYears.find((y) => y.is_active);
      setActiveYear(activeYear?.year);
      if (activeYear) {
        dispatch(selectTaxYear(activeYear.id));
        dispatch(
          fetchTaxPeriodsByTaxYear({
            businessId: parseInt(selectedCompany),
            taxYear: activeYear.year,
          })
        );
      }
    }
  }, [taxYears, selectedCompany, reduxSelectedTaxYear, dispatch]);
  console.log('After Effect', activeYear);

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');

  // Enhanced cropping state with device-independent calculations
  const [cropModalVisible, setCropModalVisible] = useState(false);
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [showCropConfirmation, setShowCropConfirmation] = useState(false);

  // Device-independent Professional Crop Interface Component
  const CropModal = ({ visible, imageUri, onApply, onCancel }: any) => {
    const [localImageDimensions, setLocalImageDimensions] = useState<{
      width: number;
      height: number;
    } | null>(null);
    const [imageScale, setImageScale] = useState(1);
    const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });
    const [cropArea, setCropArea] = useState({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    const [isDragging, setIsDragging] = useState(false);
    const [dragType, setDragType] = useState<string | null>(null);
    const [isApplying, setIsApplying] = useState(false);

    // Reference to crop container dimensions
    const [cropContainerSize, setCropContainerSize] = useState({
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT * 0.75,
    });

    // Calculate device-independent sizes
    const minDimension = Math.min(
      cropContainerSize.width,
      cropContainerSize.height
    );
    const handleSize = minDimension * CROP_CONSTANTS.HANDLE_SIZE_PERCENTAGE;
    const cornerSize = handleSize * 1.5;
    const borderWidth = Math.max(
      1,
      minDimension * CROP_CONSTANTS.BORDER_WIDTH_PERCENTAGE
    );
    const minCropSize = minDimension * CROP_CONSTANTS.MIN_CROP_SIZE_PERCENTAGE;

    // Handle crop container layout changes
    const onCropContainerLayout = (event: any) => {
      const { width, height } = event.nativeEvent.layout;
      setCropContainerSize({ width, height });
    };

    // Initialize image and crop area with device-independent calculations
    useEffect(() => {
      if (
        !imageUri ||
        !visible ||
        !cropContainerSize.width ||
        !cropContainerSize.height
      )
        return;

      Image.getSize(
        imageUri,
        (imgWidth, imgHeight) => {
          setLocalImageDimensions({ width: imgWidth, height: imgHeight });

          // Calculate safe area for image display (90% of container)
          const safeAreaWidth = cropContainerSize.width * 0.9;
          const safeAreaHeight = cropContainerSize.height * 0.9;

          // Calculate scale to fit image in safe area while maintaining aspect ratio
          const scaleX = safeAreaWidth / imgWidth;
          const scaleY = safeAreaHeight / imgHeight;
          const scale = Math.min(scaleX, scaleY, 1); // Never scale up
          setImageScale(scale);

          // Center the image
          const scaledWidth = imgWidth * scale;
          const scaledHeight = imgHeight * scale;
          const centerX = (cropContainerSize.width - scaledWidth) / 2;
          const centerY = (cropContainerSize.height - scaledHeight) / 2;
          setImagePosition({ x: centerX, y: centerY });

          // Set initial crop area
          const cropWidthRatio = 0.8; // 80% of image width
          const cropHeightRatio = 0.6; // 60% of image height
          const cropWidth = scaledWidth * cropWidthRatio;
          const cropHeight = scaledHeight * cropHeightRatio;
          const cropX = centerX + (scaledWidth - cropWidth) / 2;
          const cropY = centerY + (scaledHeight - cropHeight) / 2;

          setCropArea({
            x: cropX,
            y: cropY,
            width: cropWidth,
            height: cropHeight,
          });
        },
        (error) => {
          console.error('Error getting image size:', error);
        }
      );
    }, [imageUri, visible, cropContainerSize]);

    // Device-independent image pan responder
    const imagePanResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => !isDragging,
      onMoveShouldSetPanResponder: () => !isDragging,
      onPanResponderGrant: () => {
        setIsDragging(true);
        setDragType('image');
      },
      onPanResponderMove: (_, gesture) => {
        if (dragType === 'image') {
          setImagePosition((prev) => ({
            x: prev.x + gesture.dx,
            y: prev.y + gesture.dy,
          }));
        }
      },
      onPanResponderRelease: () => {
        setIsDragging(false);
        setDragType(null);
      },
    });

    // Device-independent crop area center pan responder
    const cropCenterPanResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        setIsDragging(true);
        setDragType('cropCenter');
      },
      onPanResponderMove: (_, gesture) => {
        if (dragType === 'cropCenter') {
          setCropArea((prev) => {
            // Ensure crop area stays within container bounds
            const newX = Math.max(
              0,
              Math.min(
                cropContainerSize.width - prev.width,
                prev.x + gesture.dx
              )
            );
            const newY = Math.max(
              0,
              Math.min(
                cropContainerSize.height - prev.height,
                prev.y + gesture.dy
              )
            );
            return { ...prev, x: newX, y: newY };
          });
        }
      },
      onPanResponderRelease: () => {
        setIsDragging(false);
        setDragType(null);
      },
    });

    // Create resize pan responder factory - device independent
    const createResizePanResponder = (type: string) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          setIsDragging(true);
          setDragType(type);
        },
        onPanResponderMove: (_, gesture) => {
          if (dragType === type) {
            setCropArea((prev) => {
              let newArea = { ...prev };

              switch (type) {
                case 'topLeft':
                  // Calculate new position and dimensions
                  const newTLX = Math.min(
                    prev.x + prev.width - minCropSize,
                    Math.max(0, prev.x + gesture.dx)
                  );
                  const newTLY = Math.min(
                    prev.y + prev.height - minCropSize,
                    Math.max(0, prev.y + gesture.dy)
                  );
                  newArea = {
                    x: newTLX,
                    y: newTLY,
                    width: prev.width - (newTLX - prev.x),
                    height: prev.height - (newTLY - prev.y),
                  };
                  break;

                case 'topRight':
                  // Calculate new position and dimensions
                  const newTRY = Math.min(
                    prev.y + prev.height - minCropSize,
                    Math.max(0, prev.y + gesture.dy)
                  );
                  newArea = {
                    ...prev,
                    y: newTRY,
                    width: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.width - prev.x,
                        prev.width + gesture.dx
                      )
                    ),
                    height: prev.height - (newTRY - prev.y),
                  };
                  break;

                case 'bottomLeft':
                  // Calculate new position and dimensions
                  const newBLX = Math.min(
                    prev.x + prev.width - minCropSize,
                    Math.max(0, prev.x + gesture.dx)
                  );
                  newArea = {
                    ...prev,
                    x: newBLX,
                    width: prev.width - (newBLX - prev.x),
                    height: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.height - prev.y,
                        prev.height + gesture.dy
                      )
                    ),
                  };
                  break;

                case 'bottomRight':
                  // Calculate new position and dimensions
                  newArea = {
                    ...prev,
                    width: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.width - prev.x,
                        prev.width + gesture.dx
                      )
                    ),
                    height: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.height - prev.y,
                        prev.height + gesture.dy
                      )
                    ),
                  };
                  break;

                case 'topEdge':
                  // Calculate new position and dimensions
                  const newTopY = Math.min(
                    prev.y + prev.height - minCropSize,
                    Math.max(0, prev.y + gesture.dy)
                  );
                  newArea = {
                    ...prev,
                    y: newTopY,
                    height: prev.height - (newTopY - prev.y),
                  };
                  break;

                case 'bottomEdge':
                  // Calculate new position and dimensions
                  newArea = {
                    ...prev,
                    height: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.height - prev.y,
                        prev.height + gesture.dy
                      )
                    ),
                  };
                  break;

                case 'leftEdge':
                  // Calculate new position and dimensions
                  const newLeftX = Math.min(
                    prev.x + prev.width - minCropSize,
                    Math.max(0, prev.x + gesture.dx)
                  );
                  newArea = {
                    ...prev,
                    x: newLeftX,
                    width: prev.width - (newLeftX - prev.x),
                  };
                  break;

                case 'rightEdge':
                  // Calculate new position and dimensions
                  newArea = {
                    ...prev,
                    width: Math.max(
                      minCropSize,
                      Math.min(
                        cropContainerSize.width - prev.x,
                        prev.width + gesture.dx
                      )
                    ),
                  };
                  break;
              }

              // Additional boundary checks
              if (newArea.x < 0) {
                newArea.width += newArea.x;
                newArea.x = 0;
              }

              if (newArea.y < 0) {
                newArea.height += newArea.y;
                newArea.y = 0;
              }

              if (newArea.x + newArea.width > cropContainerSize.width) {
                newArea.width = cropContainerSize.width - newArea.x;
              }

              if (newArea.y + newArea.height > cropContainerSize.height) {
                newArea.height = cropContainerSize.height - newArea.y;
              }

              // Final check for minimum size
              if (newArea.width < minCropSize) newArea.width = minCropSize;
              if (newArea.height < minCropSize) newArea.height = minCropSize;

              return newArea;
            });
          }
        },
        onPanResponderRelease: () => {
          setIsDragging(false);
          setDragType(null);
        },
      });

    // Create the pan responders for each resize handle
    const topLeftPanResponder = createResizePanResponder('topLeft');
    const topRightPanResponder = createResizePanResponder('topRight');
    const bottomLeftPanResponder = createResizePanResponder('bottomLeft');
    const bottomRightPanResponder = createResizePanResponder('bottomRight');
    const topEdgePanResponder = createResizePanResponder('topEdge');
    const bottomEdgePanResponder = createResizePanResponder('bottomEdge');
    const leftEdgePanResponder = createResizePanResponder('leftEdge');
    const rightEdgePanResponder = createResizePanResponder('rightEdge');

    // Apply crop with device-independent coordinate mapping
    const handleApplyCrop = async () => {
      if (!localImageDimensions || !imageUri) return;

      try {
        setIsApplying(true);

        const displayedWidth = localImageDimensions.width * imageScale;
        const displayedHeight = localImageDimensions.height * imageScale;

        console.log('[CROP_DEBUG] Displayed width:', displayedWidth);
        console.log('[CROP_DEBUG] Displayed height:', displayedHeight);
        console.log('[CROP_DEBUG] imagePosition:', imagePosition);
        console.log('[CROP_DEBUG] cropArea:', cropArea);

        // Calculate crop as percentages
        const cropLeftPercent = Math.max(
          0,
          Math.min(1, (cropArea.x - imagePosition.x) / displayedWidth)
        );
        const cropTopPercent = Math.max(
          0,
          Math.min(1, (cropArea.y - imagePosition.y) / displayedHeight)
        );
        const cropWidthPercent = Math.max(
          0,
          Math.min(1, cropArea.width / displayedWidth)
        );
        const cropHeightPercent = Math.max(
          0,
          Math.min(1, cropArea.height / displayedHeight)
        );

        console.log('[CROP_DEBUG] cropLeftPercent:', cropLeftPercent);
        console.log('[CROP_DEBUG] cropTopPercent:', cropTopPercent);
        console.log('[CROP_DEBUG] cropWidthPercent:', cropWidthPercent);
        console.log('[CROP_DEBUG] cropHeightPercent:', cropHeightPercent);

        // Convert to pixel crop region
        const rawCrop = {
          originX: cropLeftPercent * localImageDimensions.width,
          originY: cropTopPercent * localImageDimensions.height,
          width: cropWidthPercent * localImageDimensions.width,
          height: cropHeightPercent * localImageDimensions.height,
        };

        console.log('[CROP_DEBUG] Raw crop before adjustment:', rawCrop);

        // Clamp crop to ensure it stays within image boundaries
        const adjustedCrop = {
          originX: Math.max(
            0,
            Math.min(rawCrop.originX, localImageDimensions.width - 1)
          ),
          originY: Math.max(
            0,
            Math.min(rawCrop.originY, localImageDimensions.height - 1)
          ),
          width: Math.max(
            1,
            Math.min(
              rawCrop.width,
              localImageDimensions.width - rawCrop.originX
            )
          ),
          height: Math.max(
            1,
            Math.min(
              rawCrop.height,
              localImageDimensions.height - rawCrop.originY
            )
          ),
        };

        console.log('[CROP_DEBUG] Adjusted crop:', adjustedCrop);

        // Skip if it's too small
        const minSize =
          Math.min(localImageDimensions.width, localImageDimensions.height) *
          0.05;
        if (adjustedCrop.width < minSize || adjustedCrop.height < minSize) {
          console.warn(
            '[CROP_DEBUG] Skipping crop: crop area too small after adjustment'
          );
          setIsApplying(false);
          return;
        }

        const result = await ImageManipulator.manipulateAsync(
          imageUri,
          [{ crop: adjustedCrop }],
          { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
        );

        console.log('[CROP_DEBUG] Cropped image result:', result);

        const markedResult = await addCheckmarkToImage(result.uri);

        onApply(markedResult);
        setIsApplying(false);
        setShowCropConfirmation(true);
      } catch (error) {
        console.error('[CROP_DEBUG] Unexpected crop error:', error);
        setIsApplying(false);
      }
    };

    if (!visible) return null;

    return (
      <Modal visible={visible} transparent animationType="fade">
        <View style={styles.cropModalContainer}>
          {/* Header */}
          <SafeAreaView style={styles.cropModalHeader}>
            <TouchableOpacity onPress={onCancel} style={styles.cropModalButton}>
              <Text style={styles.cropModalButtonText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.cropModalTitle}>Move and Scale</Text>
            <TouchableOpacity
              onPress={handleApplyCrop}
              style={styles.cropModalButton}
              disabled={isApplying}
            >
              <Text
                style={[styles.cropModalButtonText, styles.cropModalApplyText]}
              >
                Apply
              </Text>
            </TouchableOpacity>
          </SafeAreaView>

          {/* Crop Container */}
          <View style={styles.cropContainer} onLayout={onCropContainerLayout}>
            {/* Image Layer with device-independent positioning */}
            {imageUri && localImageDimensions && (
              <View
                style={[
                  styles.imageContainer,
                  {
                    transform: [
                      { translateX: imagePosition.x },
                      { translateY: imagePosition.y },
                    ],
                  },
                ]}
                {...imagePanResponder.panHandlers}
              >
                <Image
                  source={{ uri: imageUri }}
                  style={{
                    width: localImageDimensions.width * imageScale,
                    height: localImageDimensions.height * imageScale,
                  }}
                  resizeMode="contain"
                />
              </View>
            )}

            {/* Overlay with crop area cutout */}
            <View style={styles.cropOverlayContainer}>
              {/* Semi-transparent overlay sections around the crop area */}
              <View
                style={[
                  styles.overlaySection,
                  {
                    top: 0,
                    left: 0,
                    right: 0,
                    height: cropArea.y,
                  },
                ]}
              />
              <View
                style={[
                  styles.overlaySection,
                  {
                    top: cropArea.y,
                    left: 0,
                    width: cropArea.x,
                    height: cropArea.height,
                  },
                ]}
              />
              <View
                style={[
                  styles.overlaySection,
                  {
                    top: cropArea.y,
                    left: cropArea.x + cropArea.width,
                    right: 0,
                    height: cropArea.height,
                  },
                ]}
              />
              <View
                style={[
                  styles.overlaySection,
                  {
                    top: cropArea.y + cropArea.height,
                    left: 0,
                    right: 0,
                    bottom: 0,
                  },
                ]}
              />
            </View>

            {/* Device-independent Crop Area Controls */}
            <View
              style={[
                styles.cropAreaBox,
                {
                  left: cropArea.x,
                  top: cropArea.y,
                  width: cropArea.width,
                  height: cropArea.height,
                },
              ]}
            >
              {/* Grid Lines */}
              <View style={styles.gridOverlay}>
                <View
                  style={[
                    styles.gridLine,
                    styles.gridVertical,
                    { left: '33.33%' },
                  ]}
                />
                <View
                  style={[
                    styles.gridLine,
                    styles.gridVertical,
                    { left: '66.66%' },
                  ]}
                />
                <View
                  style={[
                    styles.gridLine,
                    styles.gridHorizontal,
                    { top: '33.33%' },
                  ]}
                />
                <View
                  style={[
                    styles.gridLine,
                    styles.gridHorizontal,
                    { top: '66.66%' },
                  ]}
                />
              </View>

              {/* Center drag area */}
              <View
                style={styles.cropCenterArea}
                {...cropCenterPanResponder.panHandlers}
              />

              {/* Device-independent Corner Handles */}
              <View
                style={[
                  styles.cornerHandle,
                  {
                    top: -handleSize / 2,
                    left: -handleSize / 2,
                    width: handleSize,
                    height: handleSize,
                    borderWidth: borderWidth,
                  },
                ]}
                {...topLeftPanResponder.panHandlers}
              />
              <View
                style={[
                  styles.cornerHandle,
                  {
                    top: -handleSize / 2,
                    right: -handleSize / 2,
                    width: handleSize,
                    height: handleSize,
                    borderWidth: borderWidth,
                  },
                ]}
                {...topRightPanResponder.panHandlers}
              />
              <View
                style={[
                  styles.cornerHandle,
                  {
                    bottom: -handleSize / 2,
                    left: -handleSize / 2,
                    width: handleSize,
                    height: handleSize,
                    borderWidth: borderWidth,
                  },
                ]}
                {...bottomLeftPanResponder.panHandlers}
              />
              <View
                style={[
                  styles.cornerHandle,
                  {
                    bottom: -handleSize / 2,
                    right: -handleSize / 2,
                    width: handleSize,
                    height: handleSize,
                    borderWidth: borderWidth,
                  },
                ]}
                {...bottomRightPanResponder.panHandlers}
              />

              {/* Device-independent Edge Handles */}
              <View
                style={[
                  styles.edgeHandle,
                  {
                    top: -CROP_CONSTANTS.HANDLE_TOUCH_AREA / 2,
                    left: cornerSize,
                    right: cornerSize,
                    height: CROP_CONSTANTS.HANDLE_TOUCH_AREA,
                  },
                ]}
                {...topEdgePanResponder.panHandlers}
              />
              <View
                style={[
                  styles.edgeHandle,
                  {
                    bottom: -CROP_CONSTANTS.HANDLE_TOUCH_AREA / 2,
                    left: cornerSize,
                    right: cornerSize,
                    height: CROP_CONSTANTS.HANDLE_TOUCH_AREA,
                  },
                ]}
                {...bottomEdgePanResponder.panHandlers}
              />
              <View
                style={[
                  styles.edgeHandle,
                  {
                    left: -CROP_CONSTANTS.HANDLE_TOUCH_AREA / 2,
                    top: cornerSize,
                    bottom: cornerSize,
                    width: CROP_CONSTANTS.HANDLE_TOUCH_AREA,
                  },
                ]}
                {...leftEdgePanResponder.panHandlers}
              />
              <View
                style={[
                  styles.edgeHandle,
                  {
                    right: -CROP_CONSTANTS.HANDLE_TOUCH_AREA / 2,
                    top: cornerSize,
                    bottom: cornerSize,
                    width: CROP_CONSTANTS.HANDLE_TOUCH_AREA,
                  },
                ]}
                {...rightEdgePanResponder.panHandlers}
              />

              {/* Border */}
              <View style={[styles.cropBorder, { borderWidth }]} />
            </View>
          </View>

          {/* Processing overlay */}
          {isApplying && (
            <View style={styles.cropProcessingOverlay}>
              <View style={styles.cropProcessingCard}>
                <ActivityIndicator size="large" color="#6366F1" />
              </View>
            </View>
          )}
        </View>
      </Modal>
    );
  };

  // Function to add checkmark overlay to image
  const addCheckmarkToImage = async (imageUri: string): Promise<string> => {
    try {
      // Get image dimensions
      const { width: imgWidth, height: imgHeight } = await new Promise<{
        width: number;
        height: number;
      }>((resolve, reject) => {
        Image.getSize(
          imageUri,
          (width, height) => resolve({ width, height }),
          reject
        );
      });

      // Create a subtle processing effect that works consistently across devices
      const result = await ImageManipulator.manipulateAsync(
        imageUri,
        [
          // Just resize to the same dimensions to preserve the image quality
          { resize: { width: imgWidth, height: imgHeight } },
        ],
        {
          compress: 0.95, // Keep high quality
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      return result.uri;
    } catch (error) {
      console.error('Error adding checkmark:', error);
      return imageUri; // Return original if failed
    }
  };

  // Function to open device-independent crop interface
  const openCropInterface = () => {
    if (!selectedPreviewImage) return;
    setCropModalVisible(true);
  };

  const handleCropApply = async (croppedUri: string) => {
    const docIndex = scannedDocuments.findIndex(
      (doc) =>
        doc.imageUri === selectedPreviewImage ||
        doc.editedUri === selectedPreviewImage
    );

    if (docIndex !== -1) {
      const updated = [...scannedDocuments];
      updated[docIndex].editedUri = croppedUri;
      updated[docIndex].hasCheckmark = true; // Mark as processed
      setScannedDocuments(updated);
      setSelectedPreviewImage(croppedUri);
    }

    setCropModalVisible(false);
    setImageDimensions(null); // Reset to recalculate

    // Show confirmation button after cropping
    setShowCropConfirmation(true);
  };

  const handleConfirmCrop = () => {
    // Hide confirmation and close preview
    setShowCropConfirmation(false);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
  };

  const handleCropCancel = () => {
    setCropModalVisible(false);
  };

  const [isSaving, setIsSaving] = useState(false);
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>(
    []
  );
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<
    string | null
  >(null);
  const [showLastScannedInFrame, setShowLastScannedInFrame] = useState(false);
  const [lastScannedImage, setLastScannedImage] = useState<string | null>(null);
  const [refreshingCompanies, setRefreshingCompanies] = useState(false);

  const cameraRef = useRef<any>(null);

  // Reset everything when the component mounts
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      resetScan();
    });
    return unsubscribe;
  }, [navigation]);

  // Fetch companies when component mounts
  useEffect(() => {
    dispatch(fetchCompanies());
  }, [dispatch]);

  // Hide tab bar when this screen is focused
  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: { display: 'none' },
    });

    return () => {
      navigation.setOptions({
        headerShown: true,
        tabBarStyle: {
          display: 'flex',
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderTopColor: '#f5f5f5',
        },
      });
    };
  }, [navigation]);

  // Fetch tax periods when a company is selected and document type is "other"
  useEffect(() => {
    if (
      selectedCompany &&
      transactionType === 'other' &&
      step === 'document' &&
      documentSubtype
    ) {
      const companyId = Number.parseInt(selectedCompany);
      dispatch(
        fetchTaxPeriodsByTaxYear({
          businessId: companyId,
          taxYear: activeYear.year,
        })
      );
    }
  }, [selectedCompany, transactionType, step, documentSubtype, dispatch]);

  // Handle camera reinitialization after scanning
  useEffect(() => {
    if (
      !showLastScannedInFrame &&
      lastScannedImage === null &&
      scannedDocuments.length > 0
    ) {
      const timer = setTimeout(() => {
        if (cameraRef.current) {
          setCameraType((prev) => prev);
          setTimeout(() => setCameraType((prev) => prev), 50);
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [showLastScannedInFrame, lastScannedImage, scannedDocuments.length]);

  // Get image dimensions when preview image changes
  useEffect(() => {
    if (selectedPreviewImage) {
      Image.getSize(
        selectedPreviewImage,
        (width, height) => {
          setImageDimensions({ width, height });
        },
        (error) => {
          console.error('Error getting image size:', error);
          setImageDimensions(null);
        }
      );
    }
  }, [selectedPreviewImage]);

  const resetScan = () => {
    setStep('company');
    setSelectedCompany(null);
    setTransactionType('purchase');
    setDocumentSubtype('Invoice'); // Reset to Invoice default
    setSelectedTaxPeriod(null);
    setIsScanning(false);
    setScannedDocuments([]);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
    setIsProcessing(false);
    setIsSaving(false);
    setShowLastScannedInFrame(false);
    setLastScannedImage(null);
    setCropMode(false);
    setImageDimensions(null);
    setCropModalVisible(false);
    dispatch(clearTaxPeriods());
  };

  // Handle company selection
  const handleCompanySelect = (companyId: number) => {
    setSelectedCompany(String(companyId));
    dispatch(selectCompany(companyId));
  };

  // Handle document type selection with Invoice default
  const handleDocumentTypeSelect = (type: string) => {
    setDocumentSubtype(type);
  };

  // Handle transaction type change with Invoice default
  const handleTransactionTypeChange = (type: DocumentCategory) => {
    setTransactionType(type);
    // Set Invoice as default for purchase and sale, keep current for other
    if (type === 'purchase' || type === 'sale') {
      setDocumentSubtype('Invoice');
    } else {
      setDocumentSubtype(null);
    }
  };

  // Handle tax period selection
  const handleTaxPeriodSelect = (taxPeriodId: number) => {
    console.log('selected ID ...', taxPeriodId);
    setSelectedTaxPeriod(taxPeriodId);
    dispatch(selectTaxPeriod(taxPeriodId));
  };

  // Handle next step in the flow
  const handleNext = () => {
    if (step === 'company' && selectedCompany) {
      setStep('document');
    } else if (step === 'document') {
      if (transactionType === 'other') {
        setDocumentSubtype('Other Document');
        setStep('taxPeriod');
        if (selectedCompany) {
          const companyId = Number.parseInt(selectedCompany);
          dispatch(
            fetchTaxPeriodsByTaxYear({
              businessId: companyId,
              taxYear: activeYear.year,
            })
          );
        }
      } else if (documentSubtype && selectedCompany) {
        setStep('scan');
        setIsScanning(true);
      }
    } else if (step === 'taxPeriod' && selectedTaxPeriod) {
      setStep('scan');
      setIsScanning(true);
    }
  };

  const toggleFlash = () => {
    setFlashMode((prev) => (prev === 'off' ? 'on' : 'off'));
  };

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current || showLastScannedInFrame) return;
    try {
      setIsProcessing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
        flash: flashMode,
      });

      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
        hasCheckmark: false,
      };

      setScannedDocuments((prev) => [...prev, newDocument]);
      setLastScannedImage(photo.uri);
      setShowLastScannedInFrame(true);

      setTimeout(() => {
        setShowLastScannedInFrame(false);
        setLastScannedImage(null);
      }, 2000);

      setTimeout(() => {
        setIsProcessing(false);
      }, 500);
    } catch (error) {
      console.error('Camera error:', error);
      setIsProcessing(false);
    }
  };

  // Save all documents to a PDF
  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) {
      return;
    }

    try {
      setIsSaving(true);

      const company = companies.find(
        (c) => String(c.businesses[0].id) === selectedCompany
      );
      console.log('Companyyyyyyy ....s', company);
      let companyName = 'Unknown';
      let companyId = undefined;

      if (company) {
        companyName = company.org_name.replace(/\s+/g, '_');
        companyId = company.businesses[0].id;
      }

      const timestamp = Date.now();
      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        throw new Error('Document directory not available');
      }

      const companyFolderPath = `${documentDir}${companyName}_documents/`;

      try {
        const folderInfo = await FileSystem.getInfoAsync(companyFolderPath);
        if (!folderInfo.exists) {
          await FileSystem.makeDirectoryAsync(companyFolderPath);
        }
      } catch (error) {
        console.log('Error creating company folder:', error);
      }

      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`;

      let imagesHtml = '';

      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i];
          const imageUri = doc.editedUri || doc.imageUri;

          const processedImage = await ImageManipulator.manipulateAsync(
            imageUri,
            [],
            {
              compress: 0.8,
              format: ImageManipulator.SaveFormat.JPEG,
            }
          );

          const base64Image = await FileSystem.readAsStringAsync(
            processedImage.uri,
            {
              encoding: FileSystem.EncodingType.Base64,
            }
          );

          imagesHtml += `
            <div class="page">
              <div class="image-container">
                <img src="data:image/jpeg;base64,${base64Image}" class="document-image" />
              </div>
            </div>
          `;
        } catch (err) {
          console.error(`Error processing image ${i + 1}:`, err);
        }
      }

      const htmlContent = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <title>Scanned Documents - ${companyName}</title>
            <style>
              @page {
                size: A4 portrait;
                margin: 0;
              }
              body {
                margin: 0;
                padding: 0;
                font-family: Arial, sans-serif;
              }
              .page {
                page-break-after: always;
                height: 100vh;
                width: 100%;
                position: relative;
                padding: 10px;
                box-sizing: border-box;
                display: flex;
                justify-content: center;
                align-items: center;
              }
              .page:last-child {
                page-break-after: avoid;
              }
              .image-container {
                max-width: 100%;
                max-height: 100%;
                display: flex;
                justify-content: center;
                align-items: center;
                position: relative;
              }
              .document-image {
                max-width: 100%;
                max-height: 98vh;
                object-fit: contain;
              }
            </style>
          </head>
          <body>
            ${imagesHtml}
          </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      const newUri = companyFolderPath + filename;
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      });

      const documentMetadata: DocumentMetadata = {
        name: `${documentSubtype} Document`,
        documentType: transactionType === 'other' ? 'others' : transactionType,
        documentSubtype: documentSubtype,
        companyId: companyId,
        companyName: company?.org_name,
        file_url: newUri,
      };

      if (transactionType === 'other' && selectedTaxPeriod) {
        documentMetadata.tax_period = selectedTaxPeriod;
        console.log('Tax period ..... Selcted ', selectedTaxPeriod);
        console.log('METDTATATTTT', documentMetadata);
      }

      try {
        const metadataKey = `document_metadata_${timestamp}`;
        await AsyncStorage.setItem(
          metadataKey,
          JSON.stringify(documentMetadata)
        );

        if (transactionType === 'other') {
          const uploadMetadata = {
            name: `file for ${documentSubtype}`,
            tax_period: selectedTaxPeriod,
            file_url: newUri,
          };

          await AsyncStorage.setItem(
            `upload_metadata_${timestamp}`,
            JSON.stringify(uploadMetadata)
          );
        }
      } catch (metadataError) {
        console.log('Error saving document metadata:', metadataError);
      }
      router.push('/');
    } catch (error) {
      console.error('Error saving PDF:', error);
      Alert.alert(
        'Error',
        'Failed to save document: ' +
          (error instanceof Error ? error.message : String(error))
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Remove a document from the list
  const removeDocument = (id: string) => {
    setScannedDocuments((prev) => {
      const newDocs = prev.filter((doc) => doc.id !== id);

      if (
        selectedPreviewImage &&
        prev.find(
          (doc) =>
            doc.id === id &&
            (doc.imageUri === selectedPreviewImage ||
              doc.editedUri === selectedPreviewImage)
        )
      ) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }

      if (newDocs.length === 0) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }

      return newDocs;
    });
  };

  // Rotate image in preview - device independent
  const rotateImageInPreview = async (degrees: number) => {
    if (!selectedPreviewImage) return;

    try {
      const docIndex = scannedDocuments.findIndex(
        (doc) =>
          doc.imageUri === selectedPreviewImage ||
          doc.editedUri === selectedPreviewImage
      );

      if (docIndex === -1) return;

      const doc = scannedDocuments[docIndex];
      const sourceUri = doc.editedUri || doc.imageUri;

      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [{ rotate: degrees }],
        {
          compress: 0.95,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      const updatedDocs = [...scannedDocuments];
      updatedDocs[docIndex] = {
        ...doc,
        editedUri: result.uri,
      };

      setScannedDocuments(updatedDocs);
      setSelectedPreviewImage(result.uri);

      // Reset image dimensions to trigger recalculation
      setImageDimensions(null);
    } catch (error) {
      console.error('Error rotating image:', error);
    }
  };

  // Preview a document
  const previewDocument = (imageUri: string) => {
    setSelectedPreviewImage(imageUri);
    setPreviewVisible(true);
    setCropMode(false); // Reset crop mode when opening preview
    setShowCropConfirmation(false); // Reset confirmation state
  };

  // Camera Permission Check
  if (!permission && step === 'scan') {
    return (
      <View style={styles.permissionContainer}>
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    );
  }

  if (!permission?.granted && step === 'scan') {
    return (
      <View style={styles.permissionContainer}>
        <Ionicons name="camera-outline" size={60} color="#6366F1" />
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionText}>
          We need camera access to scan your documents
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
        >
          <Text style={styles.permissionButtonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Render company selection screen
  if (step === 'company') {
    const handleRefreshCompanies = async () => {
      setRefreshingCompanies(true);
      await dispatch(fetchCompanies());
      setRefreshingCompanies(false);
    };

    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          style="dark"
          backgroundColor="#fff"
          translucent={false}
          hidden={false}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back-outline" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Company</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>1</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>2</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>
                {transactionType === 'other' ? '3' : '3'}
              </Text>
            </View>
            {transactionType === 'other' && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.subtitle}>
            Select a company to scan documents for
          </Text>

          <FlatList
            data={companies}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.companyItem,
                  selectedCompany === String(item.businesses[0].id) &&
                    styles.companyItemSelected,
                ]}
                onPress={() => handleCompanySelect(item.businesses[0].id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.companyLogo,
                    selectedCompany === String(item.businesses[0].id) &&
                      styles.companyLogoSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.companyLogoText,
                      selectedCompany === String(item.businesses[0].id) &&
                        styles.companyLogoTextSelected,
                    ]}
                  >
                    {item.org_name.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.companyName,
                    selectedCompany === String(item.businesses[0].id) &&
                      styles.companyNameSelected,
                  ]}
                >
                  {item.org_name}
                </Text>
                {selectedCompany === String(item.businesses[0].id) && (
                  <View style={styles.checkmark}>
                    <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => String(item.businesses[0].id)}
            contentContainerStyle={styles.companiesList}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshingCompanies}
                onRefresh={handleRefreshCompanies}
                colors={['#6366F1']}
                tintColor="#6366F1"
              />
            }
            ListEmptyComponent={
              companiesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#6366F1" />
                  <Text style={styles.loadingText}>Loading companies...</Text>
                </View>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>No companies found</Text>
                  <TouchableOpacity
                    style={styles.refreshButton}
                    onPress={handleRefreshCompanies}
                    disabled={refreshingCompanies}
                  >
                    <Text style={styles.refreshButtonText}>
                      {refreshingCompanies ? 'Refreshing...' : 'Refresh'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              !selectedCompany && styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!selectedCompany}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Render document type selection screen with Invoice default
  if (step === 'document') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          style="dark"
          backgroundColor="#fff"
          translucent={false}
          hidden={false}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setStep('company')}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back-outline" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Document Type</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Ionicons name="checkmark-circle" size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>2</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>
                {transactionType === 'other' ? '3' : '3'}
              </Text>
            </View>
            {transactionType === 'other' && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
          </View>

          <Text style={styles.subtitle}>Select document type</Text>

          <View style={styles.radioContainer}>
            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'purchase' && styles.radioSelected,
              ]}
              onPress={() => handleTransactionTypeChange('purchase')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'purchase' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'purchase' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'purchase' && styles.radioTextSelected,
                ]}
              >
                Purchase
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'sale' && styles.radioSelected,
              ]}
              onPress={() => handleTransactionTypeChange('sale')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'sale' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'sale' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'sale' && styles.radioTextSelected,
                ]}
              >
                Sale
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'other' && styles.radioSelected,
              ]}
              onPress={() => handleTransactionTypeChange('other')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'other' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'other' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'other' && styles.radioTextSelected,
                ]}
              >
                Other
              </Text>
            </TouchableOpacity>
          </View>

          {transactionType !== 'other' && (
            <ScrollView
              style={styles.subtypeScrollContainer}
              contentContainerStyle={styles.subtypeContainer}
              showsVerticalScrollIndicator={true}
            >
              {DOCUMENT_TYPES[transactionType].map((type) => (
                <TouchableOpacity
                  key={type}
                  style={[
                    styles.subtypeButton,
                    documentSubtype === type && styles.subtypeButtonSelected,
                  ]}
                  onPress={() => handleDocumentTypeSelect(type)}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={24}
                    color={documentSubtype === type ? '#6366F1' : '#666'}
                    style={styles.subtypeIcon}
                  />
                  <Text
                    style={[
                      styles.subtypeText,
                      documentSubtype === type && styles.subtypeTextSelected,
                    ]}
                  >
                    {type}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              !(transactionType === 'other' || documentSubtype) &&
                styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!(transactionType === 'other' || documentSubtype)}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Render tax period selection screen for "other" document types
  if (step === 'taxPeriod') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          style="dark"
          backgroundColor="#fff"
          translucent={false}
          hidden={false}
        />
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setStep('document')}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back-outline" size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Tax Period</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Ionicons name="checkmark-circle" size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Ionicons name="checkmark-circle" size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>3</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>4</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>
            Select active tax period for {documentSubtype}
          </Text>

          {taxYears.length > 0 && (
            <View style={{ marginBottom: 16 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: '600',
                  marginBottom: 10,
                  color: '#111827',
                  textAlign: 'center',
                }}
              >
                Select Tax Year
              </Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {[...taxYears]
                  .sort((a, b) => {
                    if (a.is_active && !b.is_active) return -1;
                    if (!a.is_active && b.is_active) return 1;
                    return b.year - a.year;
                  })
                  .map((year) => {
                    const isSelected = localSelectedTaxYearId === year.id;
                    const isActive = year.is_active;

                    const buttonStyle = [
                      styles.taxYearButtonBase,
                      isActive // Priority for active year: always show active style if it's active
                        ? styles.taxYearButtonActive
                        : isSelected // If not active, then check if it's selected
                        ? styles.taxYearButtonSelected
                        : styles.taxYearButtonDefault, // Otherwise, default
                    ];

                    const textStyle = isActive // Priority for active year: always show active text style
                      ? styles.taxYearTextActive
                      : isSelected // If not active, then check if it's selected
                      ? styles.taxYearTextSelected
                      : styles.taxYearTextDefault;

                    return (
                      <TouchableOpacity
                        key={year.id}
                        onPress={() => {
                          dispatch(selectTaxYear(year.id));
                          setLocalSelectedTaxYearId(year.id);
                          if (selectedCompany) {
                            const businessId = parseInt(selectedCompany);
                            dispatch(
                              fetchTaxPeriodsByTaxYear({
                                businessId,
                                taxYear: year.year,
                              })
                            );
                          }
                        }}
                        activeOpacity={0.9}
                        style={buttonStyle}
                      >
                        <Text style={textStyle}>{year.year}</Text>
                      </TouchableOpacity>
                    );
                  })}
              </ScrollView>

              {taxPeriodsLoading && (
                <View style={{ marginTop: 12, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color="#6366F1" />
                </View>
              )}
            </View>
          )}

          <FlatList
            data={activeTaxPeriods}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.taxPeriodItem,
                  selectedTaxPeriod === item.id && styles.taxPeriodItemSelected,
                ]}
                onPress={() => handleTaxPeriodSelect(item.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.taxPeriodIcon,
                    selectedTaxPeriod === item.id &&
                      styles.taxPeriodIconSelected,
                  ]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={24}
                    color={selectedTaxPeriod === item.id ? '#fff' : '#666'}
                  />
                </View>
                <View style={styles.taxPeriodInfo}>
                  <Text style={styles.taxPeriodDate}>
                    <Text
                      style={{
                        color: '#000',
                        borderRadius: 50,
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        overflow: 'hidden',
                        fontWeight: 'bold',
                        marginRight: 4,
                      }}
                    >
                      {item.numerical_code}
                    </Text>{' '}
                    : {new Date(item.start_date).toLocaleDateString()} -{' '}
                    {new Date(item.end_date).toLocaleDateString()}
                  </Text>
                </View>
                {selectedTaxPeriod === item.id && (
                  <View style={styles.checkmark}>
                    <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.taxPeriodsList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              companiesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#6366F1" />
                </View>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>
                    No active tax periods found
                  </Text>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              !selectedTaxPeriod && styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!selectedTaxPeriod}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Render camera screen
  return (
    <View style={styles.cameraContainer}>
      <StatusBar
        style="dark"
        backgroundColor="#fff"
        translucent={false}
        hidden={false}
      />
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        type={cameraType}
        flash={flashMode}
      />

      <View style={styles.uiContainer}>
        <SafeAreaView style={styles.cameraHeader}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() =>
              transactionType === 'other'
                ? setStep('taxPeriod')
                : setStep('document')
            }
          >
            <Ionicons name="arrow-back-outline" size={24} color="#fff" />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <View style={styles.documentTypeTag}>
              <Ionicons
                name="document-text-outline"
                size={16}
                color="#fff"
                style={{ marginRight: 4 }}
              />
              <Text style={styles.documentTypeText}>
                {transactionType} - {documentSubtype}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.headerButton,
              flashMode === 'off' ? {} : styles.flashButtonOn,
            ]}
            onPress={toggleFlash}
          >
            <Ionicons
              name={flashMode === 'off' ? 'flash-off-outline' : 'flash-outline'}
              size={24}
              color="#fff"
            />
          </TouchableOpacity>
        </SafeAreaView>

        <View style={styles.scanFrameContainer}>
          <View style={styles.scanFrame}>
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />

            {!showLastScannedInFrame && !isProcessing && (
              <View style={styles.guideTextContainer}>
                <Text style={styles.guideText}>
                  Position document within frame
                </Text>
              </View>
            )}

            {showLastScannedInFrame && lastScannedImage && (
              <View style={styles.scannedPreview}>
                <Image
                  source={{ uri: lastScannedImage }}
                  style={styles.scannedImage}
                  resizeMode="contain"
                />
                <View style={styles.scannedBadge}>
                  <Ionicons name="checkmark-circle" size={20} color="#fff" />
                  <Text style={styles.scannedBadgeText}>Document Scanned</Text>
                </View>
              </View>
            )}
          </View>
        </View>

        <SafeAreaView style={styles.bottomControls}>
          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 && (
              <TouchableOpacity
                style={styles.docStack}
                onPress={() =>
                  previewDocument(
                    scannedDocuments[scannedDocuments.length - 1].editedUri ||
                      scannedDocuments[scannedDocuments.length - 1].imageUri
                  )
                }
              >
                <Image
                  source={{
                    uri:
                      scannedDocuments[scannedDocuments.length - 1].editedUri ||
                      scannedDocuments[scannedDocuments.length - 1].imageUri,
                  }}
                  style={styles.docStackImage}
                />
                <View style={styles.docCountBadge}>
                  <Text style={styles.docCountText}>
                    {scannedDocuments.length}
                  </Text>
                </View>
                {scannedDocuments[scannedDocuments.length - 1].hasCheckmark && (
                  <View style={styles.docProcessedIndicator}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color="#10B981"
                    />
                  </View>
                )}
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.controlCenter}>
            <TouchableOpacity
              style={styles.captureButton}
              onPress={takePicture}
              disabled={isProcessing || showLastScannedInFrame}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#6366F1" />
              ) : (
                <View style={styles.captureButtonInner}>
                  <Ionicons name="scan-outline" color="#6366F1" size={30} />
                </View>
              )}
            </TouchableOpacity>
            <Text style={styles.captureText}>
              {showLastScannedInFrame ? 'Processing...' : 'Tap to Scan'}
            </Text>
          </View>

          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 ? (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={() => {
                  Alert.alert(
                    'Save Documents',
                    `Save ${scannedDocuments.length} document${
                      scannedDocuments.length > 1 ? 's' : ''
                    }?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Save', onPress: saveDocumentsToPDF },
                    ]
                  );
                }}
                disabled={isSaving || showLastScannedInFrame}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="save-outline" color="#fff" size={40} />
                )}
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 50 }} />
            )}
          </View>
        </SafeAreaView>
      </View>

      {/* Enhanced Image Preview Modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setPreviewVisible(false);
          setCropMode(false);
        }}
      >
        <View style={styles.previewModal}>
          <View style={styles.previewHeader}>
            <TouchableOpacity
              onPress={() => {
                setPreviewVisible(false);
                setCropMode(false);
              }}
              style={styles.previewCloseButton}
            >
              <Ionicons name="close-outline" color="#fff" size={24} />
            </TouchableOpacity>

            <View style={styles.previewHeaderActions}>
              <TouchableOpacity
                onPress={() => {
                  if (selectedPreviewImage) {
                    const docToDelete = scannedDocuments.find(
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (docToDelete) {
                      removeDocument(docToDelete.id);
                    }
                  }
                }}
                style={styles.previewDeleteButton}
              >
                <Ionicons name="trash-outline" color="#fff" size={24} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.rotationControls}>
            <TouchableOpacity
              style={styles.rotationControlButton}
              onPress={() => rotateImageInPreview(-90)}
              disabled={cropMode}
            >
              <MaterialCommunityIcons
                name="rotate-left"
                size={24}
                color={cropMode ? '#666' : '#fff'}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.rotationControlButton}
              onPress={() => rotateImageInPreview(90)}
              disabled={cropMode}
            >
              <MaterialCommunityIcons
                name="rotate-right"
                size={24}
                color={cropMode ? '#666' : '#fff'}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={openCropInterface}
              style={styles.rotationControlButton}
            >
              <Ionicons name="crop-outline" size={24} color="#fff" />
            </TouchableOpacity>

            {showCropConfirmation && (
              <TouchableOpacity
                style={styles.cropConfirmationButton}
                onPress={handleConfirmCrop}
              >
                <Ionicons name="checkmark-circle" size={24} color="#fff" />
                <Text style={styles.cropConfirmationText}>Done</Text>
              </TouchableOpacity>
            )}
          </View>

          {selectedPreviewImage && (
            <View style={styles.previewContent}>
              <Image
                source={{ uri: selectedPreviewImage }}
                style={styles.previewImage}
                resizeMode="contain"
              />

              {/* Show checkmark overlay if document has been processed */}
              {scannedDocuments.find(
                (doc) =>
                  (doc.imageUri === selectedPreviewImage ||
                    doc.editedUri === selectedPreviewImage) &&
                  doc.hasCheckmark
              ) && (
                <View style={styles.previewCheckmarkOverlay}>
                  <View style={styles.previewCheckmark}>
                    <Ionicons name="checkmark" size={24} color="#fff" />
                  </View>
                </View>
              )}

              <View style={styles.previewInfo}>
                <Text style={styles.previewInfoText}>
                  {scannedDocuments.findIndex(
                    (doc) =>
                      doc.imageUri === selectedPreviewImage ||
                      doc.editedUri === selectedPreviewImage
                  ) + 1}{' '}
                  of {scannedDocuments.length}
                </Text>
              </View>
            </View>
          )}

          {/* Navigation controls */}
          {scannedDocuments.length > 1 && !cropMode && (
            <View style={styles.previewNav}>
              <TouchableOpacity
                style={styles.previewNavButton}
                onPress={() => {
                  if (selectedPreviewImage) {
                    const currentIndex = scannedDocuments.findIndex(
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (currentIndex > 0) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex - 1].editedUri ||
                          scannedDocuments[currentIndex - 1].imageUri
                      );
                      setShowCropConfirmation(false); // Reset confirmation when navigating
                    }
                  }
                }}
              >
                <Ionicons name="arrow-back-outline" size={30} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.previewNavButton}
                onPress={() => {
                  if (selectedPreviewImage) {
                    const currentIndex = scannedDocuments.findIndex(
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (currentIndex < scannedDocuments.length - 1) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex + 1].editedUri ||
                          scannedDocuments[currentIndex + 1].imageUri
                      );
                      setShowCropConfirmation(false); // Reset confirmation when navigating
                    }
                  }
                }}
              >
                <Ionicons
                  name="arrow-back-outline"
                  size={30}
                  color="#fff"
                  style={{ transform: [{ rotate: '180deg' }] }}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      {/* Device-independent Professional Crop Modal */}
      <CropModal
        visible={cropModalVisible}
        imageUri={selectedPreviewImage}
        onApply={handleCropApply}
        onCancel={handleCropCancel}
      />

      {/* Processing Overlay */}
      {isSaving && (
        <View style={styles.savingOverlay}>
          <View style={styles.savingCard}>
            <ActivityIndicator size="large" color="#6366F1" />
            <Text style={styles.savingText}>Saving documents...</Text>
          </View>
        </View>
      )}
    </View>
  );
}

// Device-independent StyleSheet with improved crop functionality
const styles = StyleSheet.create({
  // Common styles
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 10 : 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: '#333',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  stepActive: {
    backgroundColor: '#6366F1',
    borderColor: '#6366F1',
  },
  stepCompleted: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  stepNumber: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  stepLine: {
    height: 2,
    width: 40,
    backgroundColor: '#f0f0f0',
    marginHorizontal: 8,
  },
  stepLineActive: {
    backgroundColor: '#6366F1',
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  companiesList: {
    paddingVertical: 10,
  },
  companyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  companyItemSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  companyLogo: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e5e7eb',
    marginRight: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  companyLogoSelected: {
    backgroundColor: '#6366F1',
  },
  companyLogoText: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: '#4b5563',
  },
  companyLogoTextSelected: {
    color: '#fff',
  },
  companyName: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    flex: 1,
    color: '#333',
  },
  companyNameSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#6366F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
  },
  nextButton: {
    backgroundColor: '#6366F1',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    backgroundColor: '#d1d5db',
  },
  nextButtonText: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },
  radioContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 20,
    flexWrap: 'wrap',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 8,
    marginBottom: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  radioSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#999',
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonSelected: {
    borderColor: '#6366F1',
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#6366F1',
  },
  radioText: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: '#4b5563',
  },
  radioTextSelected: {
    color: '#6366F1',
    fontFamily: 'Inter_400Regular',
  },
  subtypeScrollContainer: {
    maxHeight: 300,
    marginBottom: 20,
  },
  subtypeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
    marginTop: 20,
  },
  permissionText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: '#6366F1',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },

  // Tax Period styles

  taxYearButtonBase: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
    marginRight: 12,
    borderWidth: 2,
  },
  taxYearButtonSelected: {
    borderColor: '#6366F1',
  },
  taxYearButtonActive: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
  },
  taxYearButtonDefault: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  taxYearTextSelected: {
    fontSize: 16,
    fontWeight: '700',
  },
  taxYearTextActive: {
    color: '#065F46',
    fontSize: 16,
    fontWeight: '700',
  },
  taxYearTextDefault: {
    color: '#1F2937',
    fontSize: 16,
    fontWeight: '700',
  },

  taxPeriodsList: {
    paddingVertical: 10,
  },
  taxPeriodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  taxPeriodItemSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  taxPeriodIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e5e7eb',
    marginRight: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  taxPeriodIconSelected: {
    backgroundColor: '#6366F1',
  },
  taxPeriodInfo: {
    flex: 1,
  },
  taxPeriodDate: {
    fontSize: 14,
    color: '#666',
  },

  // Camera screen styles
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  uiContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
    paddingBottom: 10,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    alignItems: 'center',
  },
  documentTypeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.7)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  documentTypeText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },

  // Scan frame styles
  scanFrameContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  scanFrame: {
    width: '100%',
    aspectRatio: 0.7,
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  cornerTL: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#fff',
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: '#fff',
    borderTopRightRadius: 8,
  },
  cornerBL: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#fff',
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: '#fff',
    borderBottomRightRadius: 8,
  },
  guideTextContainer: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  guideText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  scannedPreview: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  scannedImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  scannedBadge: {
    position: 'absolute',
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  scannedBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Bottom controls
  bottomControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    backgroundColor: 'transparent',
  },
  controlSide: {
    width: 70,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  controlCenter: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  captureButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#6366F1',
  },
  captureText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    backgroundColor: 'transparent',
  },
  docStack: {
    width: 50,
    height: 70,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#fff',
    position: 'relative',
  },
  docStackImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  docCountBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  docCountText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  docProcessedIndicator: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: '#fff',
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  saveText: {
    color: '#fff',
    fontSize: 14,
    marginTop: 4,
    backgroundColor: 'transparent',
    fontFamily: 'Inter_600SemiBold',
  },

  // Preview modal
  previewModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    zIndex: 10,
  },
  previewHeaderActions: {
    flexDirection: 'row',
  },
  previewCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewDeleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(220,20,60,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewContent: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.7,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  previewImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  previewCheckmarkOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -20 }, { translateY: -20 }],
    zIndex: 5,
  },
  previewCheckmark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewInfo: {
    position: 'absolute',
    bottom: 20,
    alignItems: 'center',
  },
  previewInfoText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
  },
  previewNav: {
    position: 'absolute',
    bottom: 100,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  previewNavButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Rotation controls
  rotationControls: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 100 : 70,
    right: 20,
    flexDirection: 'row',
    zIndex: 10,
  },
  rotationControlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  rotationControlButtonActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.8)',
  },

  // Device-independent Professional Crop Modal Styles
  cropModalContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  cropModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  cropModalButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  cropModalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
  },
  cropModalApplyText: {
    color: '#007AFF',
    fontFamily: 'Inter_600SemiBold',
  },
  cropModalTitle: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },
  cropContainer: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000',
  },
  imageContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
  },
  cropOverlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  overlaySection: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cropAreaBox: {
    position: 'absolute',
    zIndex: 3,
  },
  gridOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  gridVertical: {
    width: CROP_CONSTANTS.GRID_LINE_WIDTH,
    height: '100%',
  },
  gridHorizontal: {
    height: CROP_CONSTANTS.GRID_LINE_WIDTH,
    width: '100%',
  },
  cropCenterArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  cornerHandle: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderColor: '#007AFF',
    zIndex: 4,
  },
  edgeHandle: {
    position: 'absolute',
    backgroundColor: 'transparent',
    zIndex: 4,
  },
  cropBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderColor: '#fff',
  },

  // Crop processing overlay styles
  cropProcessingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  cropProcessingCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  cropProcessingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#333',
  },

  // Saving overlay
  savingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  savingCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    width: SCREEN_WIDTH * 0.8,
  },
  savingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#333',
  },

  // Other styles
  subtypeButton: {
    width: '48%',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#eee',
  },
  subtypeButtonSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  subtypeText: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: '#666',
  },
  subtypeTextSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  subtypeIcon: {
    marginBottom: 8,
  },
  emptyContainer: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular',
  },
  refreshButton: {
    marginTop: 16,
    backgroundColor: '#6366F1',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  refreshButtonText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
  },
  cropConfirmationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 22,
    marginLeft: 10,
    minWidth: 80,
    justifyContent: 'center',
  },
  cropConfirmationText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    marginLeft: 4,
  },
  flashButtonOn: {
    backgroundColor: 'rgba(255, 215, 0, 0.8)', // Gold for ON
  },
});
