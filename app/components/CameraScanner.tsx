import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  SafeAreaView,
  StyleSheet,
} from 'react-native';
import { CameraView } from 'expo-camera';
import { ArrowLeft, FileText, Scan, Check, Save } from 'lucide-react-native';

export default function CameraScanner({
  cameraRef,
  cameraType,
  setCameraType,
  transactionType,
  documentSubtype,
  scannedDocuments,
  lastScannedImage,
  showLastScannedInFrame,
  isProcessing,
  isSaving,
  onTakePicture,
  onSave,
  onBack,
  onPreview,
}: any) {
  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} />
      <View style={styles.uiContainer}>
        <SafeAreaView style={styles.cameraHeader}>
          <TouchableOpacity style={styles.headerButton} onPress={onBack}>
            <ArrowLeft color="#fff" size={24} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <View style={styles.documentTypeTag}>
              <FileText size={16} color="#fff" style={{ marginRight: 4 }} />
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
                  <Check size={20} color="#fff" />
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
                  onPreview(scannedDocuments[scannedDocuments.length - 1])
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
              onPress={onTakePicture}
              disabled={isProcessing || showLastScannedInFrame}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#6366F1" />
              ) : (
                <View style={styles.captureButtonInner}>
                  <Scan color="#6366F1" size={30} />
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
                      { text: 'Save', onPress: onSave },
                    ]
                  );
                }}
                disabled={isSaving || showLastScannedInFrame}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Save color="#fff" size={24} />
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
}

const styles = StyleSheet.create({
  cameraContainer: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  uiContainer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
  },
  headerButton: { padding: 4 },
  headerCenter: { justifyContent: 'center', alignItems: 'center', flex: 1 },
  documentTypeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#6366F1',
    padding: 6,
    borderRadius: 6,
  },
  documentTypeText: { color: '#fff', fontWeight: '600' },
  scanFrameContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: 320, // Increased frame size
    height: 420, // Increased frame size
    borderWidth: 2, // Thicker border for better visibility
    borderColor: '#fff',
    position: 'relative',
    borderRadius: 10, // Rounded corners for a modern look
  },
  cornerTL: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 35,
    height: 5,
    backgroundColor: '#fff',
  },
  cornerTR: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 35,
    height: 5,
    backgroundColor: '#fff',
  },
  cornerBL: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 35,
    height: 5,
    backgroundColor: '#fff',
  },
  cornerBR: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 35,
    height: 5,
    backgroundColor: '#fff',
  },
  guideTextContainer: { position: 'absolute', top: '45%', alignSelf: 'center' },
  guideText: { color: '#fff', fontSize: 16, textAlign: 'center' },
  scannedPreview: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: '#000000aa',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scannedImage: { width: '100%', height: '100%', opacity: 0.8 },
  scannedBadge: {
    position: 'absolute',
    bottom: 16,
    backgroundColor: '#10B981',
    padding: 8,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  scannedBadgeText: { color: '#fff', marginLeft: 4 },
  bottomControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  controlSide: { width: 70, alignItems: 'center' },
  controlCenter: { flex: 1, alignItems: 'center' },
  captureButton: { backgroundColor: '#fff', borderRadius: 36, padding: 12 },
  captureButtonInner: { justifyContent: 'center', alignItems: 'center' },
  captureText: { color: '#fff', marginTop: 4 },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    padding: 10,
    borderRadius: 6,
  },
  saveText: { color: '#fff', marginLeft: 4 },
  docStack: { position: 'relative' },
  docStackImage: { width: 50, height: 50, borderRadius: 6 },
  docCountBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  docCountText: { color: '#fff', fontSize: 12 },
});
