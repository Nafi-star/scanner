"use client"

import { useEffect, useRef, useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Animated,
  Dimensions,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
} from "react-native"
import { useCameraPermissions, type CameraType } from "expo-camera"
import { useRouter, useNavigation, useLocalSearchParams } from "expo-router"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as ImageManipulator from "expo-image-manipulator"
import { CameraView } from "expo-camera"
import { Camera, FlipHorizontal, X, ArrowLeft, ZapOff, Zap, Check, FileText } from "lucide-react-native"
import { useDispatch } from "react-redux"
import { saveDocument } from "@/store/slices/document"
import type { AppDispatch } from "@/store/store"

const { width, height } = Dimensions.get("window")

// Define a type for scanned documents
interface ScannedDocument {
  id: string
  imageUri: string
  documentType: string // "Invoice", "WH1", "WH2"
  pdfUri?: string
}

// Sample company data
const COMPANIES = [
  { id: "1", name: "ABC Corporation", logo: "https://via.placeholder.com/100/0066cc/FFFFFF?text=ABC" },
  { id: "2", name: "XYZ Enterprises", logo: "https://via.placeholder.com/100/cc0000/FFFFFF?text=XYZ" },
  { id: "3", name: "Global Solutions", logo: "https://via.placeholder.com/100/00cc66/FFFFFF?text=GS" },
  { id: "4", name: "Tech Innovations", logo: "https://via.placeholder.com/100/cc6600/FFFFFF?text=TI" },
]

export default function SequentialScanScreen() {
  const router = useRouter()
  const navigation = useNavigation()
  const params = useLocalSearchParams()
  const dispatch = useDispatch<AppDispatch>()

  // Get parameters from URL
  const companyIdParam = params.companyId as string
  const transactionTypeParam = params.transactionType as "purchase" | "sale"
  const documentSubtypeParam = params.documentSubtype as string

  // State for selection flow
  const [selectedCompany, setSelectedCompany] = useState<string | null>(companyIdParam || null)
  const [transactionType, setTransactionType] = useState<"purchase" | "sale">(transactionTypeParam || "purchase")
  const [currentDocumentType, setCurrentDocumentType] = useState<"Invoice" | "WH1" | "WH2">(
    (documentSubtypeParam as "Invoice" | "WH1" | "WH2") || "Invoice",
  )

  // State for folder path
  const [folderPath, setFolderPath] = useState<string | null>(null)
  const [purchaseSetId, setPurchaseSetId] = useState<string>(`PurchaseSet_${Date.now()}`)

  // State for document prompts
  const [showWH1Prompt, setShowWH1Prompt] = useState(false)
  const [showWH2Prompt, setShowWH2Prompt] = useState(false)
  const [showCompletionPrompt, setShowCompletionPrompt] = useState(false)

  // State for scanned documents
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>([])

  // Camera states
  const [permission, requestPermission] = useCameraPermissions()
  const [cameraType, setCameraType] = useState<CameraType>("back")
  const [isScanning, setIsScanning] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [flashMode, setFlashMode] = useState<"off" | "on">("off")
  const [isFocused, setIsFocused] = useState(false)
  const [previewVisible, setPreviewVisible] = useState(false)
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null)
  const [showScanEffect, setShowScanEffect] = useState(false)
  const [showScanFrame, setShowScanFrame] = useState(true)

  const cameraRef = useRef(null)

  // Animation values
  const scanAnimation = useRef(new Animated.Value(0)).current
  const pulseAnimation = useRef(new Animated.Value(1)).current
  const buttonScaleAnimation = useRef(new Animated.Value(1)).current
  const scanEffectOpacity = useRef(new Animated.Value(0)).current

  // Create folder structure on component mount
  useEffect(() => {
    if (selectedCompany) {
      createFolderStructure()
    }
  }, [selectedCompany])

  // Reset everything when the component mounts
  useEffect(() => {
    // Reset everything when the component mounts or when it's focused again
    const unsubscribe = navigation.addListener("focus", () => {
      if (!selectedCompany) {
        router.replace("/scan-flow")
      }
    })

    // Return the unsubscribe function to clean up the listener
    return unsubscribe
  }, [navigation, selectedCompany])

  // Hide tab bar when this screen is focused
  useEffect(() => {
    // Hide the tab bar when the component mounts
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: { display: "none" },
    })

    // Return a cleanup function to restore the tab bar when the component unmounts
    return () => {
      navigation.setOptions({
        headerShown: true,
        tabBarStyle: {
          display: "flex",
          backgroundColor: "#fff",
          borderTopWidth: 1,
          borderTopColor: "#f5f5f5",
        },
      })
    }
  }, [navigation])

  // Start scan animation when camera is active
  useEffect(() => {
    if (isScanning && showScanFrame) {
      // Scanning line animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnimation, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scanAnimation, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ]),
      ).start()

      // Pulse animation for the frame
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnimation, {
            toValue: 1.03,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnimation, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ]),
      ).start()
    } else {
      scanAnimation.stopAnimation()
      pulseAnimation.stopAnimation()
    }
  }, [isScanning, showScanFrame])

  // Create folder structure for saving documents
  const createFolderStructure = async () => {
    try {
      // Get the company name
      const company = COMPANIES.find((c) => c.id === selectedCompany)
      const companyName = company ? company.name.replace(/\s+/g, "_") : "Unknown"

      // Get the document directory
      const documentDir = FileSystem.documentDirectory
      if (!documentDir) {
        throw new Error("Document directory not available")
      }

      // Create the folder structure
      // First level: transaction type (purchase or sale)
      const mainFolder = transactionType.toLowerCase() // "purchase" or "sale"

      // Second level: company name folder
      const companyFolder = companyName

      // For purchase documents, create a purchase set folder
      const path = `${documentDir}${mainFolder}/${companyFolder}/${purchaseSetId}/`
      setFolderPath(path)

      // Create folders if they don't exist
      try {
        // Create main transaction type folder
        const mainFolderInfo = await FileSystem.getInfoAsync(`${documentDir}${mainFolder}`)
        if (!mainFolderInfo.exists) {
          await FileSystem.makeDirectoryAsync(`${documentDir}${mainFolder}`)
        }

        // Create company folder
        const companyFolderPath = `${documentDir}${mainFolder}/${companyFolder}/`
        const companyFolderInfo = await FileSystem.getInfoAsync(companyFolderPath)
        if (!companyFolderInfo.exists) {
          await FileSystem.makeDirectoryAsync(companyFolderPath)
        }

        // Create purchase set folder
        const purchaseSetFolderInfo = await FileSystem.getInfoAsync(path)
        if (!purchaseSetFolderInfo.exists) {
          await FileSystem.makeDirectoryAsync(path)
        }
      } catch (error) {
        console.log("Error creating folders:", error)
        // Continue anyway, as the error might be that the folder already exists
      }
    } catch (error) {
      console.error("Error creating folder structure:", error)
      Alert.alert(
        "Error",
        "Failed to create folder structure: " + (error instanceof Error ? error.message : String(error)),
      )
    }
  }

  // Button press animation
  const animateButtonPress = () => {
    Animated.sequence([
      Animated.timing(buttonScaleAnimation, {
        toValue: 0.9,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(buttonScaleAnimation, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start()
  }

  // Scan effect animation
  const playScanEffect = () => {
    setShowScanEffect(true)
    Animated.sequence([
      Animated.timing(scanEffectOpacity, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scanEffectOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowScanEffect(false)
    })
  }

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current) return

    try {
      // Visual feedback - focus animation
      setIsFocused(true)
      setTimeout(() => setIsFocused(false), 300)

      // Play scan effect
      playScanEffect()

      // Set processing state
      setIsProcessing(true)

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true, // Ensure EXIF data is preserved for orientation
      })

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
        documentType: currentDocumentType,
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Save the document immediately
      await saveDocumentToPDF(newDocument)

      // Delay to show processing state
      setTimeout(() => {
        setIsProcessing(false)

        // Show appropriate prompt based on current document type
        if (currentDocumentType === "Invoice" && transactionType === "purchase") {
          setShowWH1Prompt(true)
        } else if (currentDocumentType === "WH1" && transactionType === "purchase") {
          setShowWH2Prompt(true)
        } else {
          setShowCompletionPrompt(true)
        }
      }, 500)
    } catch (error) {
      console.error("Camera error:", error)
      setIsProcessing(false)
    }
  }

  // Save a single document to PDF
  const saveDocumentToPDF = async (document: ScannedDocument) => {
    if (!folderPath) {
      await createFolderStructure()
    }

    try {
      setIsSaving(true)

      // Get the company name
      const company = COMPANIES.find((c) => c.id === selectedCompany)
      const companyName = company ? company.name.replace(/\s+/g, "_") : "Unknown"

      // Create a timestamp for the filename
      const timestamp = Date.now()

      // Format document type for filename
      const filename = `${companyName}_${transactionType}_${document.documentType}_${timestamp}.pdf`

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = ""

      try {
        // Process the image to maintain orientation
        const processedImage = await ImageManipulator.manipulateAsync(
          document.imageUri,
          [], // No transformations to preserve orientation
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
        )

        // Convert image to base64
        const base64Image = await FileSystem.readAsStringAsync(processedImage.uri, {
          encoding: FileSystem.EncodingType.Base64,
        })

        // Add to HTML - each image in its own page with proper sizing
        imagesHtml += `
          <div class="page">
            <div class="image-container">
              <img src="data:image/jpeg;base64,${base64Image}" class="document-image" />
            </div>
          </div>
        `
      } catch (err) {
        console.error(`Error processing image:`, err)
      }

      const htmlContent = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <title>Scanned Document</title>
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
      `

      // Generate the PDF
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      })

      // Move the PDF to the organized folder
      const newUri = folderPath + filename
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      })

      // Update the document with the PDF URI
      setScannedDocuments((prev) =>
        prev.map((doc) =>
          doc.id === document.id
            ? {
                ...doc,
                pdfUri: newUri,
              }
            : doc,
        ),
      )

      console.log(`Document saved: ${newUri}`)
    } catch (error) {
      console.error("Error saving PDF:", error)
      Alert.alert("Error", "Failed to save document: " + (error instanceof Error ? error.message : String(error)))
    } finally {
      setIsSaving(false)
    }
  }

  // Handle WH1 prompt response
  const handleWH1Response = (hasWH1: boolean) => {
    setShowWH1Prompt(false)
    if (hasWH1) {
      // Continue to scan WH1
      setCurrentDocumentType("WH1")
    } else {
      // Skip to WH2 prompt
      setShowWH2Prompt(true)
    }
  }

  // Handle WH2 prompt response
  const handleWH2Response = (hasWH2: boolean) => {
    setShowWH2Prompt(false)
    if (hasWH2) {
      // Continue to scan WH2
      setCurrentDocumentType("WH2")
    } else {
      // Complete the process
      setShowCompletionPrompt(true)
    }
  }

  // Complete the scanning process
  const completeScanning = () => {
    setShowCompletionPrompt(false)
    // Navigate to documents screen
    router.push("/")
  }

  // Send all documents to API
  const sendDocumentsToAPI = async () => {
    if (scannedDocuments.length === 0 || !selectedCompany) {
      return
    }

    try {
      // Get the company name
      const company = COMPANIES.find((c) => c.id === selectedCompany)
      const companyName = company ? company.name : "Unknown"

      // Create document payload
      const documentPayload = {
        vendor: {
          name: companyName,
          tin: "",
          address: "",
          phoneNumber: "",
        },
        type: transactionType,
        details: {
          amount: 0,
          vat: 0,
          reff: `${transactionType}_${Date.now()}`,
          mrc: "",
          status: "Document",
          mode: "Cash",
          ext: 0,
        },
        extra_items: [
          {
            description: `${companyName} ${transactionType} documents`,
            quantity: 1,
            unit_price: 0,
            total_price: 0,
            tax: 0,
            tt: 0,
            vd: 0,
          },
        ],
        documents: scannedDocuments.map((doc) => ({
          name: `${companyName} ${doc.documentType}`,
          url: doc.pdfUri || doc.imageUri,
          description: `${transactionType} ${doc.documentType}`,
          document_type: transactionType,
        })),
      }

      // Dispatch the saveDocument action
      await dispatch(saveDocument(documentPayload))

      Alert.alert("Success", "All documents sent successfully", [
        {
          text: "OK",
          onPress: () => router.push("/"),
        },
      ])
    } catch (error) {
      console.error("Error sending documents:", error)
      Alert.alert("Error", "Failed to send documents: " + (error instanceof Error ? error.message : String(error)))
    }
  }

  // Toggle flash mode
  const toggleFlash = () => {
    setFlashMode((prev) => (prev === "off" ? "on" : "off"))
  }

  // Preview a document
  const previewDocument = (imageUri: string) => {
    setSelectedPreviewImage(imageUri)
    setPreviewVisible(true)
  }

  // Camera Permission Check
  if (!permission) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    )
  }

  if (!permission?.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionText}>We need camera access to scan your documents</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    )
  }

  // Render camera screen
  return (
    <View style={styles.cameraContainer}>
      <StatusBar barStyle="light-content" />

      {/* Camera View */}
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} flashMode={flashMode}>
        {/* Semi-transparent overlay with cutout for document */}
        {showScanFrame && (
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
                            outputRange: [0, width * 0.8],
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

                {/* Scan effect overlay */}
                {showScanEffect && (
                  <Animated.View style={[styles.scanEffect, { opacity: scanEffectOpacity }]}>
                    <Check size={60} color="#fff" />
                  </Animated.View>
                )}
              </Animated.View>

              <View style={styles.overlaySide} />
            </View>

            {/* Bottom overlay with document type indicator */}
            <View style={styles.bottomSection}>
              {/* Document type indicator */}
              <View style={styles.documentTypeIndicator}>
                <FileText size={16} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.documentTypeIndicatorText}>
                  {transactionType} - {currentDocumentType}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Header */}
        <SafeAreaView style={styles.cameraControls}>
          <View style={styles.cameraHeader}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => router.back()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft color="#fff" width={24} height={24} />
            </TouchableOpacity>

            <View style={styles.headerTitle}>
              <Text style={styles.headerTitleText}>Scanning {currentDocumentType}</Text>
            </View>

            <TouchableOpacity
              style={[styles.iconButton, flashMode === "on" ? styles.flashActive : {}]}
              onPress={toggleFlash}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              {flashMode === "on" ? (
                <Zap color="#fff" width={24} height={24} />
              ) : (
                <ZapOff color="#fff" width={24} height={24} />
              )}
            </TouchableOpacity>
          </View>

          {/* Camera controls */}
          <View style={styles.cameraFooter}>
            <TouchableOpacity
              style={styles.cameraControlButton}
              onPress={() => {
                setCameraType((prev) => (prev === "back" ? "front" : "back"))
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <FlipHorizontal color="#fff" width={24} height={24} />
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.captureButton, isFocused && styles.captureButtonFocused]}
              onPress={takePicture}
              disabled={isProcessing}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#fff" />
              ) : (
                <View style={styles.captureInner}>
                  <Camera color="#007AFF" width={30} height={30} style={{ opacity: 0.8 }} />
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.placeholderButton} />
          </View>
        </SafeAreaView>
      </CameraView>

      {/* WH1 Prompt Modal */}
      <Modal
        visible={showWH1Prompt}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowWH1Prompt(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <FileText size={30} color="#007AFF" />
              <Text style={styles.modalTitle}>Invoice Saved</Text>
            </View>
            <Text style={styles.modalText}>Do you have a WH1 document for this invoice?</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButtonSecondary} onPress={() => handleWH1Response(false)}>
                <Text style={styles.modalButtonSecondaryText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButtonPrimary} onPress={() => handleWH1Response(true)}>
                <Text style={styles.modalButtonPrimaryText}>Yes, Scan WH1</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* WH2 Prompt Modal */}
      <Modal
        visible={showWH2Prompt}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowWH2Prompt(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <FileText size={30} color="#007AFF" />
              <Text style={styles.modalTitle}>{currentDocumentType === "WH1" ? "WH1 Saved" : "Continue to WH2"}</Text>
            </View>
            <Text style={styles.modalText}>Do you have a WH2 document for this invoice?</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButtonSecondary} onPress={() => handleWH2Response(false)}>
                <Text style={styles.modalButtonSecondaryText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButtonPrimary} onPress={() => handleWH2Response(true)}>
                <Text style={styles.modalButtonPrimaryText}>Yes, Scan WH2</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Completion Prompt Modal */}
      <Modal
        visible={showCompletionPrompt}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowCompletionPrompt(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Check size={30} color="#4CAF50" />
              <Text style={styles.modalTitle}>Document Set Complete</Text>
            </View>
            <Text style={styles.modalText}>
              All documents have been saved successfully. Would you like to send them now or view them in the documents
              screen?
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalButtonSecondary} onPress={completeScanning}>
                <Text style={styles.modalButtonSecondaryText}>View Documents</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalButtonPrimary} onPress={sendDocumentsToAPI}>
                <Text style={styles.modalButtonPrimaryText}>Send All</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Image Preview Modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewModalContainer}>
          <View style={styles.previewModalContent}>
            <View style={styles.previewModalHeader}>
              <TouchableOpacity
                onPress={() => setPreviewVisible(false)}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <X color="#fff" size={24} />
              </TouchableOpacity>
            </View>
            {selectedPreviewImage && (
              <Image source={{ uri: selectedPreviewImage }} style={styles.fullPreviewImage} resizeMode="contain" />
            )}
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 10 : 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    alignItems: "center",
  },
  headerTitleText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
  // Permission styles
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 12,
    color: "#333",
  },
  permissionText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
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
    position: "relative",
    zIndex: 100, // Ensure controls are above overlay
  },
  cameraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
    zIndex: 100, // Ensure header is above overlay
  },
  documentTypeIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 15,
  },
  documentTypeIndicatorText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  cameraFooter: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    zIndex: 100, // Ensure footer is above overlay
    position: "relative",
  },
  cameraControlButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100, // Ensure button is above overlay
  },
  placeholderButton: {
    width: 50,
    height: 50,
    opacity: 0,
  },
  flashActive: {
    backgroundColor: "rgba(255, 235, 59, 0.3)",
    borderWidth: 1,
    borderColor: "#ffeb3b",
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#ffffff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 100, // Ensure button is above overlay
  },
  captureButtonFocused: {
    borderColor: "#00ff00",
    backgroundColor: "rgba(0,255,0,0.2)",
  },
  captureInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#007AFF",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 4,
  },
  // Overlay styles for camera
  overlay: {
    position: "absolute",
    height: "100%",
    width: "100%",
    zIndex: 1,
  },
  overlaySection: {
    flex: 0.1, // Reduced from 0.15 to give more space to the scan area
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  middleSection: {
    flex: 0.6, // Increased from 0.5 to make the scan area larger
    flexDirection: "row",
  },
  bottomSection: {
    flex: 0.3, // Reduced from 0.35 to give more space to the scan area
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-start",
    alignItems: "center",
    paddingTop: 10,
  },
  overlaySide: {
    flex: 0.05, // Reduced from 0.1 to make the scan area wider
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  documentFrame: {
    flex: 0.9, // Increased from 0.8 to make the frame wider
    borderWidth: 3,
    borderColor: "#ffffff",
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
    shadowColor: "#fff",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  scanLine: {
    position: "absolute",
    height: 3,
    width: "100%",
    backgroundColor: "rgba(0, 255, 0, 0.7)",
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
  // Scan effect overlay
  scanEffect: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 200, 0, 0.3)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 5,
  },
  // Preview modal
  previewModalContainer: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewModalContent: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
  },
  previewModalHeader: {
    position: "absolute",
    top: Platform.OS === "ios" ? 50 : 20,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    zIndex: 10,
  },
  fullPreviewImage: {
    width: width,
    height: height * 0.7,
  },
  iconButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100, // Ensure button is above overlay
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "80%",
    alignItems: "center",
  },
  modalHeader: {
    alignItems: "center",
    marginBottom: 15,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginTop: 10,
    textAlign: "center",
  },
  modalText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
  },
  modalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  modalButtonPrimary: {
    backgroundColor: "#007AFF",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flex: 1,
    marginLeft: 5,
    alignItems: "center",
  },
  modalButtonPrimaryText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  modalButtonSecondary: {
    backgroundColor: "#f2f2f2",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    flex: 1,
    marginRight: 5,
    alignItems: "center",
  },
  modalButtonSecondaryText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "600",
  },
})
