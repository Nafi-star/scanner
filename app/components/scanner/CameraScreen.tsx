// components/scanner/CameraScreen.tsx

import React, { RefObject } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
  Image,
  ActivityIndicator,
  StyleSheet,
  Platform,
  Dimensions,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { DocumentCategory, ScannedDocument } from '@/types/scanner-types';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface CameraScreenProps {
  cameraRef: RefObject<CameraView>;
  cameraType: CameraType;
  flashMode: 'off' | 'on';
  setStep: (step: 'company' | 'document' | 'taxPeriod' | 'scan') => void;
  transactionType: DocumentCategory;
  documentSubtype: string | null;
  toggleFlash: () => void;
  showLastScannedInFrame: boolean;
  lastScannedImage: string | null;
  isProcessing: boolean;
  takePicture: () => Promise<void>;
  scannedDocuments: ScannedDocument[];
  previewDocument: (imageUri: string) => void;
  isSaving: boolean;
  saveDocumentsToPDF: () => Promise<void>;
}

const CameraScreen: React.FC<CameraScreenProps> = ({
  cameraRef,
  cameraType,
  flashMode,
  setStep,
  transactionType,
  documentSubtype,
  toggleFlash,
  showLastScannedInFrame,
  lastScannedImage,
  isProcessing,
  takePicture,
  scannedDocuments,
  previewDocument,
  isSaving,
  saveDocumentsToPDF,
}) => {
  return (
    <View style={styles.cameraContainer}>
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
    </View>
  );
};

const styles = StyleSheet.create({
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
  flashButtonOn: {
    backgroundColor: 'rgba(255, 215, 0, 0.8)', // Gold for ON
  },
});

export default CameraScreen;