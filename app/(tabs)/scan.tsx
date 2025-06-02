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
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useCameraPermissions, CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { useRouter, useNavigation } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons,MaterialCommunityIcons } from '@expo/vector-icons';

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
  fetchActiveTaxPeriods,
  selectTaxPeriod,
  clearTaxPeriods,
} from '@/store/slices/bussiness';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');

// Define a type for scanned documents
interface ScannedDocument {
  id: string;
  imageUri: string;
  extractedText?: string;
  showInfo?: boolean;
  expandedText?: boolean;
  parsedData?: DocumentData;
  editedUri?: string;
}

// Document types
const DOCUMENT_TYPES = {
  purchase: ['Invoice', 'Bill', 'General', 'WH1', 'WH2'],
  sale: ['Invoice', 'Bill', 'General', 'GV1', 'GV2'],
  other: Object.values(OtherDocumentType),
};

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    activeTaxPeriods = [],
    selectedTaxPeriod: reduxSelectedTaxPeriod,
    loading: companiesLoading = false,
  } = useSelector((state: RootState) => state.bussiness);

  // State for selection flow
  const [step, setStep] = useState<
    'company' | 'document' | 'taxPeriod' | 'scan'
  >('company');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [transactionType, setTransactionType] =
    useState<DocumentCategory>('purchase');
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null);
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(
    null
  );

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cropMode, setCropMode] = useState(false);

  // Fixed crop box initialization and state management
  const [cropBox, setCropBox] = useState({
    x: 50,
    y: 100,
    width: width - 100, // Make it more reasonable relative to screen
    height: 200,
  });

  // Store image dimensions for proper scaling
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const cropBoxRef = useRef(cropBox);

  useEffect(() => {
    cropBoxRef.current = cropBox;
  }, [cropBox]);

  // Fixed corner responder with proper bounds checking
  const createCornerResponder = (corner: string) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        cropBoxRef.current = cropBox;
      },
      onPanResponderMove: (_, gesture) => {
        const box = cropBoxRef.current;
        const newBox = { ...box };

        const minSize = 50; // Minimum crop size
        const maxWidth = width - 40; // Account for padding
        const maxHeight = height * 0.7; // Preview area height

        switch (corner) {
          case 'topLeft':
            newBox.x = Math.max(
              20,
              Math.min(box.x + gesture.dx, box.x + box.width - minSize)
            );
            newBox.y = Math.max(
              20,
              Math.min(box.y + gesture.dy, box.y + box.height - minSize)
            );
            newBox.width = box.width - (newBox.x - box.x);
            newBox.height = box.height - (newBox.y - box.y);
            break;
          case 'topRight':
            newBox.y = Math.max(
              20,
              Math.min(box.y + gesture.dy, box.y + box.height - minSize)
            );
            newBox.width = Math.max(
              minSize,
              Math.min(maxWidth - box.x, box.width + gesture.dx)
            );
            newBox.height = box.height - (newBox.y - box.y);
            break;
          case 'bottomLeft':
            newBox.x = Math.max(
              20,
              Math.min(box.x + gesture.dx, box.x + box.width - minSize)
            );
            newBox.width = box.width - (newBox.x - box.x);
            newBox.height = Math.max(
              minSize,
              Math.min(maxHeight - box.y, box.height + gesture.dy)
            );
            break;
          case 'bottomRight':
            newBox.width = Math.max(
              minSize,
              Math.min(maxWidth - box.x, box.width + gesture.dx)
            );
            newBox.height = Math.max(
              minSize,
              Math.min(maxHeight - box.y, box.height + gesture.dy)
            );
            break;
        }

        // Ensure the crop box stays within bounds
        if (newBox.x + newBox.width > maxWidth) {
          newBox.width = maxWidth - newBox.x;
        }
        if (newBox.y + newBox.height > maxHeight) {
          newBox.height = maxHeight - newBox.y;
        }

        setCropBox(newBox);
      },
    });

  const responders = {
    topLeft: createCornerResponder('topLeft'),
    topRight: createCornerResponder('topRight'),
    bottomLeft: createCornerResponder('bottomLeft'),
    bottomRight: createCornerResponder('bottomRight'),
  };

  // Fixed crop application with proper coordinate transformation
  const applyDraggableCrop = async () => {
    if (!selectedPreviewImage || !imageDimensions) return;
    setIsProcessing(true);

    try {
      const docIndex = scannedDocuments.findIndex(
        (doc) =>
          doc.imageUri === selectedPreviewImage ||
          doc.editedUri === selectedPreviewImage
      );

      const doc = scannedDocuments[docIndex];
      const sourceUri = doc.editedUri || doc.imageUri;

      // Get the actual preview container dimensions
      const previewContainerWidth = width;
      const previewContainerHeight = height * 0.7;

      // Calculate the actual displayed image dimensions within the preview container
      const imageAspectRatio = imageDimensions.width / imageDimensions.height;
      const containerAspectRatio =
        previewContainerWidth / previewContainerHeight;

      let displayedImageWidth: number;
      let displayedImageHeight: number;
      let imageOffsetX = 0;
      let imageOffsetY = 0;

      if (imageAspectRatio > containerAspectRatio) {
        // Image is wider - fit to width
        displayedImageWidth = previewContainerWidth;
        displayedImageHeight = previewContainerWidth / imageAspectRatio;
        imageOffsetY = (previewContainerHeight - displayedImageHeight) / 2;
      } else {
        // Image is taller - fit to height
        displayedImageHeight = previewContainerHeight;
        displayedImageWidth = previewContainerHeight * imageAspectRatio;
        imageOffsetX = (previewContainerWidth - displayedImageWidth) / 2;
      }

      // Adjust crop coordinates relative to the displayed image
      const adjustedCropX = Math.max(0, cropBox.x - imageOffsetX);
      const adjustedCropY = Math.max(0, cropBox.y - imageOffsetY);
      const adjustedCropWidth = Math.min(
        cropBox.width,
        displayedImageWidth - adjustedCropX
      );
      const adjustedCropHeight = Math.min(
        cropBox.height,
        displayedImageHeight - adjustedCropY
      );

      // Calculate scale factors from displayed image to actual image
      const scaleX = imageDimensions.width / displayedImageWidth;
      const scaleY = imageDimensions.height / displayedImageHeight;

      // Apply scaling to get actual crop coordinates
      const actualCropX = adjustedCropX * scaleX;
      const actualCropY = adjustedCropY * scaleY;
      const actualCropWidth = adjustedCropWidth * scaleX;
      const actualCropHeight = adjustedCropHeight * scaleY;

      // Ensure crop coordinates are within image bounds
      const finalCropX = Math.max(
        0,
        Math.min(actualCropX, imageDimensions.width)
      );
      const finalCropY = Math.max(
        0,
        Math.min(actualCropY, imageDimensions.height)
      );
      const finalCropWidth = Math.min(
        actualCropWidth,
        imageDimensions.width - finalCropX
      );
      const finalCropHeight = Math.min(
        actualCropHeight,
        imageDimensions.height - finalCropY
      );

      console.log('Crop Debug Info:', {
        originalImage: imageDimensions,
        previewContainer: {
          width: previewContainerWidth,
          height: previewContainerHeight,
        },
        displayedImage: {
          width: displayedImageWidth,
          height: displayedImageHeight,
        },
        offset: { x: imageOffsetX, y: imageOffsetY },
        cropBox: cropBox,
        adjustedCrop: {
          x: adjustedCropX,
          y: adjustedCropY,
          width: adjustedCropWidth,
          height: adjustedCropHeight,
        },
        scale: { x: scaleX, y: scaleY },
        finalCrop: {
          x: finalCropX,
          y: finalCropY,
          width: finalCropWidth,
          height: finalCropHeight,
        },
      });

      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [
          {
            crop: {
              originX: finalCropX,
              originY: finalCropY,
              width: finalCropWidth,
              height: finalCropHeight,
            },
          },
        ],
        { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
      );

      const updated = [...scannedDocuments];
      updated[docIndex].editedUri = result.uri;
      setScannedDocuments(updated);
      setSelectedPreviewImage(result.uri);

      // Reset crop mode and update image dimensions for the new cropped image
      setCropMode(false);
      setImageDimensions(null); // Will be recalculated when image loads
    } catch (err) {
      console.error('Crop error:', err);
      Alert.alert('Crop Error', 'Failed to crop image. Please try again.');
    } finally {
      setIsProcessing(false);
    }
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
      dispatch(fetchActiveTaxPeriods(companyId));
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
          // Reset crop box to a reasonable default when switching images
          setCropBox({
            x: 50,
            y: 100,
            width: Math.min(width - 100, 300),
            height: Math.min(200, height - 200),
          });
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
    setDocumentSubtype(null);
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
    dispatch(clearTaxPeriods());
  };

  // Handle company selection
  const handleCompanySelect = (companyId: number) => {
    setSelectedCompany(String(companyId));
    dispatch(selectCompany(companyId));
  };

  // Handle document type selection
  const handleDocumentTypeSelect = (type: string) => {
    setDocumentSubtype(type);
  };

  // Handle tax period selection
  const handleTaxPeriodSelect = (taxPeriodId: number) => {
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
          dispatch(fetchActiveTaxPeriods(companyId));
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

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current || showLastScannedInFrame) return;

    try {
      setIsProcessing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
      });

      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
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

      const company = companies.find((c) => String(c.id) === selectedCompany);
      console.log('WHILLLLLL SAVING',company)
      let companyName = 'Unknown';
      let companyId = undefined;

      if (company) {
        companyName = company.org_name.replace(/\s+/g, '_');
        console.log('COOOM NAMEEE',companyName)
        companyId = company.id;
        console.log('COOOM ID',companyId)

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
        documentType: transactionType,
        documentSubtype: documentSubtype,
        companyId: companyId,
        companyName: company?.org_name,
        file_url: newUri,
      };
      console.log('META DDDDDATEEE',documentMetadata)
      if (transactionType === 'other' && selectedTaxPeriod) {
        documentMetadata.tax_period = selectedTaxPeriod;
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

  // Rotate image in preview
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
          compress: 0.9,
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
                  selectedCompany === String(item.id) &&
                    styles.companyItemSelected,
                ]}
                onPress={() => handleCompanySelect(item.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.companyLogo,
                    selectedCompany === String(item.id) &&
                      styles.companyLogoSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.companyLogoText,
                      selectedCompany === String(item.id) &&
                        styles.companyLogoTextSelected,
                    ]}
                  >
                    {item.org_name.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.companyName,
                    selectedCompany === String(item.id) &&
                      styles.companyNameSelected,
                  ]}
                >
                  {item.org_name}
                </Text>
                {selectedCompany === String(item.id) && (
                  <View style={styles.checkmark}>
                    <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.companiesList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              companiesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#6366F1" />
                  <Text style={styles.loadingText}>Loading companies...</Text>
                </View>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>No companies found</Text>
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

  // Render document type selection screen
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
              onPress={() => setTransactionType('purchase')}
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
              onPress={() => setTransactionType('sale')}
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
              onPress={() => setTransactionType('other')}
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
                 
                  <Ionicons name="document-text-outline" size={24} color={documentSubtype === type ? '#6366F1' : '#666'} style={styles.subtypeIcon} />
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
                    {new Date(item.start_date).toLocaleDateString()} -{' '}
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
                  <Text style={styles.loadingText}>Loading tax periods...</Text>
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
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} />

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
            <Ionicons name="document-text-outline" size={16} color="#fff" style={{ marginRight: 4 }} />
              <Text style={styles.documentTypeText}>
                {transactionType} - {documentSubtype}
              </Text>
            </View>
          </View>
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
                  {scannedDocuments.length === 0
                    ? 'Position document within frame'
                    : 'Position next document within frame'}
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

      {/* Enhanced Image Preview Modal with Fixed Cropping */}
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
              <MaterialCommunityIcons name="rotate-left" size={24} color={cropMode ? '#666' : '#fff'} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.rotationControlButton}
              onPress={() => rotateImageInPreview(90)}
              disabled={cropMode}
            >
             <MaterialCommunityIcons name="rotate-right" size={24} color={cropMode ? '#666' : '#fff'} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                if (cropMode) {
                  setCropMode(false);
                } else {
                  setCropMode(true);
                  // Reset crop box when entering crop mode
                  setCropBox({
                    x: 50,
                    y: 100,
                    width: width - 100,
                    height: 200,
                  });
                }
              }}
              style={[
                styles.rotationControlButton,
                cropMode && styles.rotationControlButtonActive,
              ]}
            >
              <Ionicons name="crop-outline" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {selectedPreviewImage && (
            <View style={styles.previewContent}>
              <Image
                source={{ uri: selectedPreviewImage }}
                style={styles.previewImage}
                resizeMode="contain"
              />

              {/* Enhanced Crop Overlay */}
              {cropMode && (
                <View style={styles.cropOverlay}>
                  {/* Crop Box */}
                  <View
                    style={[
                      styles.cropBox,
                      {
                        top: cropBox.y,
                        left: cropBox.x,
                        width: cropBox.width,
                        height: cropBox.height,
                      },
                    ]}
                  >
                    {/* Corner Handles */}
                    <View
                      style={[styles.cropHandle, styles.cropHandleTopLeft]}
                      {...responders.topLeft.panHandlers}
                    />
                    <View
                      style={[styles.cropHandle, styles.cropHandleTopRight]}
                      {...responders.topRight.panHandlers}
                    />
                    <View
                      style={[styles.cropHandle, styles.cropHandleBottomLeft]}
                      {...responders.bottomLeft.panHandlers}
                    />
                    <View
                      style={[styles.cropHandle, styles.cropHandleBottomRight]}
                      {...responders.bottomRight.panHandlers}
                    />

                    {/* Grid Lines */}
                    <View style={styles.cropGrid}>
                      <View
                        style={[
                          styles.gridLine,
                          styles.gridLineVertical,
                          { left: '33%' },
                        ]}
                      />
                      <View
                        style={[
                          styles.gridLine,
                          styles.gridLineVertical,
                          { left: '66%' },
                        ]}
                      />
                      <View
                        style={[
                          styles.gridLine,
                          styles.gridLineHorizontal,
                          { top: '33%' },
                        ]}
                      />
                      <View
                        style={[
                          styles.gridLine,
                          styles.gridLineHorizontal,
                          { top: '66%' },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Crop Controls */}
                  <View style={styles.cropControls}>
                    <TouchableOpacity
                      onPress={() => setCropMode(false)}
                      style={styles.rotationControlButton} // Same style as rotate buttons
                    >
                      <Ionicons name="close-outline" color="#fff" size={24} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={applyDraggableCrop}
                      style={styles.rotationControlButton}
                      disabled={isProcessing}
                    >
                      <Ionicons name="checkmark-circle" size={24} color={isProcessing ? '#666' : '#fff'}/>
                    </TouchableOpacity>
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
                    }
                  }
                }}
              >
                <Ionicons name="arrow-back-outline" size={30} color="#fff" style={{ transform: [{ rotate: '180deg' }] }} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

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
    // marginTop:50,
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
    fontFamily:'Inter_600SemiBold',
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
    fontFamily:'Inter_600SemiBold',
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
    fontFamily:'Inter_400Regular',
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
    fontFamily:'Inter_600SemiBold',
    color: '#4b5563',
  },
  companyLogoTextSelected: {
    color: '#fff',
  },
  companyName: {
    fontSize: 16,
    fontFamily:'Inter_600SemiBold',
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
    fontFamily:'Inter_600SemiBold',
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
    fontFamily:'Inter_400Regular',
    color: '#4b5563',
  },
  radioTextSelected: {
    color: '#6366F1',
    fontFamily:'Inter_400Regular',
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
    fontFamily:'Inter_400Regular'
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
    fontFamily:'Inter_400Regular'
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
    fontFamily:'Inter_400Regular',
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
  saveButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  saveText: {
    color: '#fff',
    fontSize: 14,
    marginTop: 4,
    backgroundColor: 'transparent',
    fontFamily:'Inter_600SemiBold'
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
    width: width,
    height: height * 0.7,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  previewImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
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

  // Enhanced Crop Styles
  cropOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  cropBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#6366F1',
    backgroundColor: 'transparent',
  },
  cropHandle: {
    position: 'absolute',
    width: 20,
    height: 20,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#fff',
  },
  cropHandleTopLeft: {
    top: -10,
    left: -10,
  },
  cropHandleTopRight: {
    top: -10,
    right: -10,
  },
  cropHandleBottomLeft: {
    bottom: -10,
    left: -10,
  },
  cropHandleBottomRight: {
    bottom: -10,
    right: -10,
  },
  cropGrid: {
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
  gridLineVertical: {
    width: 1,
    height: '100%',
  },
  gridLineHorizontal: {
    height: 1,
    width: '100%',
  },
  cropControls: {
    position: 'absolute',
    bottom: 40,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 40,
  },
  cropControlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    minWidth: 100,
    justifyContent: 'center',
  },
  cropCancelButton: {
    backgroundColor: 'rgba(220,20,60,0.8)',
  },
  cropApplyButton: {
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
  },
  cropControlText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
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
    width: width * 0.8,
  },
  savingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily:'Inter_600SemiBold',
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
    fontFamily:'Inter_400Regular',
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
    fontFamily:'Inter_400Regular'
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
    fontFamily:'Inter_400Regular'
  },
});