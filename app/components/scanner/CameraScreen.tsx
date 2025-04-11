import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, SafeAreaView, Animated, Dimensions } from "react-native"
import { CameraView } from "expo-camera"
import {
  ArrowLeft,
  Camera,
  FlipHorizontal,
  FileText,
  CheckCircle,
  Zap,
  ZapOff,
  Scan,
} from "lucide-react-native"
import { Platform } from "react-native"
const { width } = Dimensions.get("window")

interface CameraScreenProps {
  cameraRef: React.RefObject<any>
  cameraType: "front" | "back"
  documentType: string | null
  flashMode: "on" | "off"
  isProcessing: boolean
  isFocused: boolean
  scannedDocuments: any[]
  scanAnimation: Animated.Value
  pulseAnimation: Animated.Value
  animateButtonPress: () => void
  setIsScanning: (isScanning: boolean) => void
  setCameraType: (type: "front" | "back") => void
  toggleFlash: () => void
  takePicture: () => void
}

export default function CameraScreen({
  cameraRef,
  cameraType,
  documentType,
  flashMode,
  isProcessing,
  isFocused,
  scannedDocuments,
  scanAnimation,
  pulseAnimation,
  animateButtonPress,
  setIsScanning,
  setCameraType,
  toggleFlash,
  takePicture,
}: CameraScreenProps) {
  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} flashMode={flashMode}>
        {/* Semi-transparent overlay with cutout for document */}
        <View style={styles.overlay}>
          {/* Top overlay */}
          <View style={styles.overlaySection} />

          {/* Middle section with cutout */}
          <View style={styles.middleSection}>
            <View style={styles.overlaySide} />

            {/* Document frame with animated border */}
            <Animated.View
              style={[
                styles.documentFrame,
                {
                  transform: [{ scale: pulseAnimation }],
                  borderColor: isFocused ? "#00ff00" : "#ffffff",
                },
              ]}
            >
              {/* Scanning line animation */}
              <Animated.View
                style={[
                  styles.scanLine,
                  {
                    transform: [
                      {
                        translateY: scanAnimation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, width * 1.1],
                        }),
                      },
                    ],
                  },
                ]}
              />

              {/* Corner markers */}
              <View style={[styles.cornerMarker, styles.topLeftMarker]} />
              <View style={[styles.cornerMarker, styles.topRightMarker]} />
              <View style={[styles.cornerMarker, styles.bottomLeftMarker]} />
              <View style={[styles.cornerMarker, styles.bottomRightMarker]} />
            </Animated.View>

            <View style={styles.overlaySide} />
          </View>

          {/* Bottom overlay */}
          <View style={styles.overlaySection} />
        </View>

        <SafeAreaView style={styles.cameraControls}>
          <View style={styles.cameraHeader}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => {
                animateButtonPress()
                setIsScanning(false)
              }}
            >
              <ArrowLeft color="#fff" width={24} height={24} />
            </TouchableOpacity>

            {scannedDocuments.length > 0 && (
              <View style={styles.documentCountBadge}>
                <Text style={styles.documentCountText}>{scannedDocuments.length}</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.iconButton, flashMode === "on" ? styles.flashActive : {}]}
              onPress={() => {
                animateButtonPress()
                toggleFlash()
              }}
            >
              {flashMode === "on" ? (
                <Zap color="#fff" width={24} height={24} />
              ) : (
                <ZapOff color="#fff" width={24} height={24} />
              )}
            </TouchableOpacity>
          </View>

          {/* Document type indicator */}
          <View style={styles.documentTypeIndicator}>
            <FileText color="#fff" width={16} height={16} style={{ marginRight: 5 }} />
            <Text style={styles.documentTypeIndicatorText}>{documentType}</Text>
          </View>

          {/* Camera controls */}
          <View style={styles.cameraFooterAdjusted}>
            <TouchableOpacity
              style={styles.cameraControlButton}
              onPress={() => {
                animateButtonPress()
                setCameraType((prev: string) => (prev === "back" ? "front" : "back"))
              }}
            >
              <FlipHorizontal color="#fff" width={24} height={24} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.captureButton, isFocused && styles.captureButtonFocused]}
              onPress={() => {
                animateButtonPress()
                takePicture()
              }}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#fff" />
              ) : (
                <View style={styles.captureInner}>
                  <Camera color="#007AFF" width={30} height={30} style={{ opacity: 0.8 }} />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.cameraControlButton}
              onPress={() => {
                animateButtonPress()
                setIsScanning(false)
              }}
            >
              <CheckCircle color="#fff" width={24} height={24} />
            </TouchableOpacity>
          </View>

          {/* Scanning instructions */}
          <View style={styles.instructionsContainer}>
            <Text style={styles.instructionsText}>Position document within frame and tap capture</Text>
          </View>

          {/* Flash status indicator */}
          {flashMode === "on" && (
            <View style={styles.flashIndicator}>
              <Zap color="#ffeb3b" width={16} height={16} style={{ marginRight: 5 }} />
              <Text style={styles.flashIndicatorText}>Flash ON</Text>
            </View>
          )}

          {/* OCR indicator for first page */}
          {scannedDocuments.length === 0 && (
            <View style={styles.ocrIndicator}>
              <Scan color="#4CAF50" width={16} height={16} style={{ marginRight: 5 }} />
              <Text style={styles.ocrIndicatorText}>OCR Active (First Page)</Text>
            </View>
          )}
        </SafeAreaView>
      </CameraView>
    </View>
  )
}

const styles = StyleSheet.create({
  // Camera styles
  cameraContainer: {
    flex: 1,
    backgroundColor: "#000",
  },
  camera: {
    flex: 1,
  },
  cameraControls: {
    flex: 1,
    justifyContent: "space-between",
  },
  cameraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 15,
    zIndex: 10,
  },
  // Overlay styles for camera
  overlay: {
    position: "absolute",
    height: "100%",
    width: "100%",
    zIndex: 1,
  },
  overlaySection: {
    flex: 0.15,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  middleSection: {
    flex: 0.7,
    flexDirection: "row",
  },
  overlaySide: {
    flex: 0.1,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  documentFrame: {
    flex: 0.8,
    borderWidth: 2,
    borderColor: "#ffffff",
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
  },
  scanLine: {
    position: "absolute",
    height: 2,
    width: "100%",
    backgroundColor: "rgba(0, 255, 0, 0.5)",
    shadowColor: "#00ff00",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
  },
  cornerMarker: {
    position: "absolute",
    width: 20,
    height: 20,
    borderColor: "#ffffff",
  },
  topLeftMarker: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 8,
  },
  topRightMarker: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 8,
  },
  bottomLeftMarker: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 8,
  },
  bottomRightMarker: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 8,
  },
  // Document type indicator
  documentTypeIndicator: {
    position: "absolute",
    top: 60,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  documentTypeIndicatorText: {
    color: "#ffffff",
    fontWeight: "600",
    fontSize: 14,
  },
  // Flash indicator
  flashIndicator: {
    position: "absolute",
    top: 100,
    right: 15,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  flashIndicatorText: {
    color: "#ffeb3b",
    fontWeight: "600",
    fontSize: 14,
  },
  // OCR indicator
  ocrIndicator: {
    position: "absolute",
    top: 100,
    left: 15,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  ocrIndicatorText: {
    color: "#4CAF50",
    fontWeight: "600",
    fontSize: 14,
  },
  // Instructions container
  instructionsContainer: {
    position: "absolute",
    bottom: 100,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    zIndex: 10,
  },
  instructionsText: {
    color: "#ffffff",
    textAlign: "center",
    fontSize: 14,
  },
  // Camera footer adjusted
  cameraFooterAdjusted: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    zIndex: 10,
  },
  // Icon button for camera controls
  iconButton: {
    backgroundColor: "rgba(0,0,0,0.7)",
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  flashActive: {
    backgroundColor: "rgba(255, 235, 59, 0.3)",
    borderWidth: 1,
    borderColor: "#ffeb3b",
  },
  cameraControlButton: {
    backgroundColor: "rgba(0,0,0,0.7)",
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  documentCountBadge: {
    backgroundColor: "#4CAF50",
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  documentCountText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#ffffff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  captureButtonFocused: {
    borderColor: "#00ff00",
    backgroundColor: "rgba(0,255,0,0.2)",
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
})
