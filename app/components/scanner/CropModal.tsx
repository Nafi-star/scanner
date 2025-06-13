// components/scanner/CropModal.tsx

import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Dimensions,
  PanResponder,
} from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';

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

interface CropModalProps {
  visible: boolean;
  imageUri: string | null;
  onApply: (croppedUri: string) => void;
  onCancel: () => void;
  CROP_CONSTANTS: typeof CROP_CONSTANTS; // Pass the constants here
}

const CropModal: React.FC<CropModalProps> = ({
  visible,
  imageUri,
  onApply,
  onCancel,
  CROP_CONSTANTS,
}) => {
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

      // Calculate the inverse of the image scale to map from screen coordinates to original image coordinates
      const scaleToOriginal = 1 / imageScale;

      // Calculate crop coordinates relative to the original image
      // First, get the position relative to the image's top-left corner in screen coordinates
      const relativeScreenX = Math.max(0, cropArea.x - imagePosition.x);
      const relativeScreenY = Math.max(0, cropArea.y - imagePosition.y);

      // Then, map these screen coordinates to the original image coordinates
      const relativeX = relativeScreenX * scaleToOriginal;
      const relativeY = relativeScreenY * scaleToOriginal;
      const relativeWidth = cropArea.width * scaleToOriginal;
      const relativeHeight = cropArea.height * scaleToOriginal;

      // Ensure coordinates are within original image bounds
      const finalX = Math.max(
        0,
        Math.min(relativeX, localImageDimensions.width - 1)
      );
      const finalY = Math.max(
        0,
        Math.min(relativeY, localImageDimensions.height - 1)
      );

      // Ensure crop area doesn't exceed image bounds
      const finalWidth = Math.min(
        relativeWidth,
        localImageDimensions.width - finalX
      );
      const finalHeight = Math.min(
        relativeHeight,
        localImageDimensions.height - finalY
      );

      // Ensure minimum crop dimensions (10% of original image's smaller dimension)
      const minOriginalSize =
        Math.min(localImageDimensions.width, localImageDimensions.height) *
        0.1;

      if (finalWidth < minOriginalSize || finalHeight < minOriginalSize) {
        Alert.alert(
          'Crop Error',
          'Selected area is too small. Please select a larger area.'
        );
        setIsApplying(false);
        return;
      }

      // Apply crop using ImageManipulator
      const result = await ImageManipulator.manipulateAsync(
        imageUri,
        [
          {
            crop: {
              originX: finalX,
              originY: finalY,
              width: finalWidth,
              height: finalHeight,
            },
          },
        ],
        { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Add checkmark overlay to indicate processed state
      // This part depends on how you want to handle the checkmark,
      // The original code passed result.uri to `addCheckmarkToImage`.
      // For now, I'm just passing result.uri directly.
      // You might need to integrate `addCheckmarkToImage` here if it's a visual overlay,
      // or modify your `onApply` to handle marking the document as processed.
      onApply(result.uri); // Pass the cropped URI directly
      setIsApplying(false);
    } catch (error) {
      console.error('Crop error:', error);
      Alert.alert('Crop Error', 'Failed to crop image. Please try again.');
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

const styles = StyleSheet.create({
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
});

export default CropModal;