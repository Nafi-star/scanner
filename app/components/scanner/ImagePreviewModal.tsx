// components/scanner/ImagePreviewModal.tsx

import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Platform,
  Dimensions,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ScannedDocument } from '@/types/scanner-types';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ImagePreviewModalProps {
  visible: boolean;
  selectedPreviewImage: string | null;
  scannedDocuments: ScannedDocument[];
  removeDocument: (id: string) => void;
  rotateImageInPreview: (degrees: number) => Promise<void>;
  openCropInterface: () => void;
  cropMode: boolean; // Not directly used here, but kept for consistency if needed
  showCropConfirmation: boolean;
  handleConfirmCrop: () => void;
  setPreviewVisible: React.Dispatch<React.SetStateAction<boolean>>;
  setCropMode: React.Dispatch<React.SetStateAction<boolean>>;
  setSelectedPreviewImage: React.Dispatch<React.SetStateAction<string | null>>;
  setShowCropConfirmation: React.Dispatch<React.SetStateAction<boolean>>;
}

const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  visible,
  selectedPreviewImage,
  scannedDocuments,
  removeDocument,
  rotateImageInPreview,
  openCropInterface,
  cropMode,
  showCropConfirmation,
  handleConfirmCrop,
  setPreviewVisible,
  setCropMode,
  setSelectedPreviewImage,
  setShowCropConfirmation,
}) => {
  return (
    <Modal
      visible={visible}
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
  );
};

const styles = StyleSheet.create({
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
});

export default ImagePreviewModal;