import { useEffect, useRef, useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Animated,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
} from "react-native"
import { useCameraPermissions, type CameraType } from "expo-camera"
import { useRouter, useNavigation } from "expo-router"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as ImageManipulator from "expo-image-manipulator"
import { CameraView } from "expo-camera"
import { Camera, FlipHorizontal, X, Save, Trash2, ArrowLeft, ZapOff, Zap, Check, FileText } from "lucide-react-native"

import { useDispatch, useSelector } from "react-redux"
import type { RootState, AppDispatch } from "@/store/store"

const { width, height } = Dimensions.get("window")

// Define a type for scanned documents
interface ScannedDocument {
  id: string
  imageUri: string
  extractedText?: string
  showInfo?: boolean
  expandedText?: boolean
  parsedData?: DocumentData
}

import type { DocumentData } from "@/types/scanner-types"
import { fetchCompanies, selectCompany } from "@/store/slices/bussiness"
import AsyncStorage from "@react-native-async-storage/async-storage"

// Document types
const DOCUMENT_TYPES = {
  purchase: ["Invoice", "Bill", "General", "WH1", "WH2"],
  sale: ["Invoice", "Bill", "General", "GV1", "GV2"],
}

export default function ScanScreen() {
  const router = useRouter()
  const navigation = useNavigation()
  const dispatch = useDispatch<AppDispatch>()

  // Get companies from Redux store
  const {
    companies,
    selectedCompany: reduxSelectedCompany,
    loading: companiesLoading,
  } = useSelector((state: RootState) => state.bussiness)

  // State for selection flow
  const [step, setStep] = useState<"company" | "document" | "scan">("company")
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null)
  const [transactionType, setTransactionType] = useState<"purchase" | "sale">("purchase")
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null)

  const [permission, requestPermission] = useCameraPermissions()
  const [cameraType, setCameraType] = useState<CameraType>("back")
  const [isScanning, setIsScanning] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>([])
  const [flashMode, setFlashMode] = useState<"off" | "on">("off")
  const [isFocused, setIsFocused] = useState(false)
  const [previewVisible, setPreviewVisible] = useState(false)
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null)
  const [showScanEffect, setShowScanEffect] = useState(false)
  const [showScanFrame, setShowScanFrame] = useState(false)
  const [showDocumentList, setShowDocumentList] = useState(false)
  const cameraRef = useRef(null)

  // Animation values
  const scanAnimation = useRef(new Animated.Value(0)).current
  const pulseAnimation = useRef(new Animated.Value(1)).current
  const buttonScaleAnimation = useRef(new Animated.Value(1)).current
  const scanEffectOpacity = useRef(new Animated.Value(0)).current
  const documentListSlide = useRef(new Animated.Value(height)).current

  // Reset everything when the component mounts
  useEffect(() => {
    // Reset everything when the component mounts or when it's focused again
    const unsubscribe = navigation.addListener("focus", () => {
      resetScan()
    })

    // Return the unsubscribe function to clean up the listener
    return unsubscribe
  }, [navigation])

  // Fetch companies when component mounts
  useEffect(() => {
    dispatch(fetchCompanies())
  }, [dispatch])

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

  // Handle document list animation
  useEffect(() => {
    if (showDocumentList) {
      Animated.spring(documentListSlide, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }).start()
    } else {
      Animated.timing(documentListSlide, {
        toValue: height,
        duration: 300,
        useNativeDriver: true,
      }).start()
    }
  }, [showDocumentList])

  const resetScan = () => {
    setStep("company")
    setSelectedCompany(null)
    setTransactionType("purchase")
    setDocumentSubtype(null)
    setIsScanning(false)
    setScannedDocuments([])
    setFlashMode("off")
    setIsFocused(false)
    setPreviewVisible(false)
    setSelectedPreviewImage(null)
    setShowScanEffect(false)
    setIsProcessing(false)
    setIsSaving(false)
    setShowScanFrame(false)
    setShowDocumentList(false)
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

  // Handle company selection
  const handleCompanySelect = (companyId: number) => {
    setSelectedCompany(String(companyId))
    dispatch(selectCompany(companyId))
  }

  // Handle document type selection
  const handleDocumentTypeSelect = (type: string) => {
    setDocumentSubtype(type)
  }

  // Handle next step in the flow
  const handleNext = () => {
    if (step === "company" && selectedCompany) {
      setStep("document")
    } else if (step === "document" && documentSubtype && selectedCompany) {
      setStep("scan")
      setIsScanning(true)
      setShowScanFrame(true)
    }
  }

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current) return

    try {
      // If this is the first scan, show the scan frame for future scans
      if (!showScanFrame) {
        setShowScanFrame(true)
      }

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
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Delay to show processing state
      setTimeout(() => {
        setIsProcessing(false)
      }, 500)
    } catch (error) {
      console.error("Camera error:", error)
      setIsProcessing(false)
    }
  }

  // Save all documents to a PDF
  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) {
      return
    }

    try {
      setIsSaving(true)

      // Get the company name and ID
      const company = companies.find((c) => String(c.id) === selectedCompany)
      const companyName = company ? company.name.replace(/\s+/g, "_") : "Unknown"
      const companyId = company ? company.id : undefined

      // Create a timestamp for the filename
      const timestamp = Date.now()

      // Get the document directory
      const documentDir = FileSystem.documentDirectory
      if (!documentDir) {
        throw new Error("Document directory not available")
      }

      // Create the company folder path with "_documents" suffix
      const companyFolderPath = `${documentDir}${companyName}_documents/`

      // Create company folder if it doesn't exist
      try {
        const folderInfo = await FileSystem.getInfoAsync(companyFolderPath)
        if (!folderInfo.exists) {
          await FileSystem.makeDirectoryAsync(companyFolderPath)
        }
      } catch (error) {
        console.log("Error creating company folder:", error)
        // Continue anyway, as the error might be that the folder already exists
      }

      // Format document type for filename
      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = ""

      // Process each image
      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i]

          // Process the image to maintain orientation
          const processedImage = await ImageManipulator.manipulateAsync(
            doc.imageUri,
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
          console.error(`Error processing image ${i + 1}:`, err)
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
      `

      // Generate the PDF
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      })

      // Move the PDF to the company folder
      const newUri = companyFolderPath + filename
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      })

      // Store document metadata with company ID
      const documentMetadata = {
        id: `pdf-${companyFolderPath}-${filename}`,
        title: `${companyName} - ${documentSubtype}`,
        date: new Date().toISOString().split("T")[0],
        path: companyFolderPath + filename,
        documentType: transactionType,
        documentSubtype,
        companyName: company?.name,
        companyId: companyId, // Store the exact company ID
        timestamp: timestamp,
      }

      // Save metadata to AsyncStorage
      try {
        const metadataKey = `document_metadata_${documentMetadata.id}`
        await AsyncStorage.setItem(metadataKey, JSON.stringify(documentMetadata))
        console.log(`Saved document with company ID: ${companyId}`)
      } catch (metadataError) {
        console.log("Error saving document metadata:", metadataError)
      }

      // Navigate back to documents screen
      router.push("/")
    } catch (error) {
      console.error("Error saving PDF:", error)
      Alert.alert("Error", "Failed to save document: " + (error instanceof Error ? error.message : String(error)))
    } finally {
      setIsSaving(false)
    }
  }

  // Toggle flash mode
  const toggleFlash = () => {
    setFlashMode((prev) => (prev === "off" ? "on" : "off"))
  }

  // Remove a document from the list
  const removeDocument = (id: string) => {
    setScannedDocuments((prev) => {
      const newDocs = prev.filter((doc) => doc.id !== id)
      // If we're removing the currently previewed image, close the preview
      if (selectedPreviewImage && prev.find((doc) => doc.id === id)?.imageUri === selectedPreviewImage) {
        setPreviewVisible(false)
        setSelectedPreviewImage(null)
      }
      return newDocs
    })
  }

  // Preview a document
  const previewDocument = (imageUri: string) => {
    setSelectedPreviewImage(imageUri)
    setPreviewVisible(true)
  }

  // Camera Permission Check
  if (!permission && step === "scan") {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    )
  }

  if (!permission?.granted && step === "scan") {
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

  // Render company selection screen
  if (step === "company") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={width * 0.06} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Company</Text>
          <View style={{ width: width * 0.06 }} />
        </View>

        <View style={styles.content}>
          <Text style={styles.subtitle}>Select a company to scan documents for</Text>

          <FlatList
            data={companies}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.companyItem, selectedCompany === String(item.id) && styles.companyItemSelected]}
                onPress={() => handleCompanySelect(item.id)}
                activeOpacity={0.7}
              >
                <View style={styles.companyLogo}>
                  <Text style={styles.companyLogoText}>{item.name.substring(0, 2).toUpperCase()}</Text>
                </View>
                <Text style={styles.companyName}>{item.name}</Text>
                {selectedCompany === String(item.id) && (
                  <View style={styles.checkmark}>
                    <Check size={width * 0.04} color="#fff" />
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
                  <ActivityIndicator size="large" color="#007AFF" />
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
            style={[styles.nextButton, !selectedCompany && styles.nextButtonDisabled]}
            onPress={handleNext}
            disabled={!selectedCompany}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // Render document type selection screen
  if (step === "document") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep("company")} style={styles.backButton}>
            <ArrowLeft size={width * 0.06} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Document Type</Text>
          <View style={{ width: width * 0.06 }} />
        </View>

        <View style={styles.content}>
          <Text style={styles.subtitle}>Select document type</Text>

          {/* Transaction Type Selection */}
          <View style={styles.radioContainer}>
            <TouchableOpacity
              style={[styles.radioOption, transactionType === "purchase" && styles.radioSelected]}
              onPress={() => setTransactionType("purchase")}
            >
              <View style={[styles.radioButton, transactionType === "purchase" && styles.radioButtonSelected]}>
                {transactionType === "purchase" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={styles.radioText}>Purchase</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.radioOption, transactionType === "sale" && styles.radioSelected]}
              onPress={() => setTransactionType("sale")}
            >
              <View style={[styles.radioButton, transactionType === "sale" && styles.radioButtonSelected]}>
                {transactionType === "sale" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={styles.radioText}>Sale</Text>
            </TouchableOpacity>
          </View>

          {/* Document Subtypes */}
          <View style={styles.subtypeContainer}>
            {DOCUMENT_TYPES[transactionType].map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.subtypeButton, documentSubtype === type && styles.subtypeButtonSelected]}
                onPress={() => handleDocumentTypeSelect(type)}
              >
                <FileText size={24} color={documentSubtype === type ? "#007AFF" : "#666"} style={styles.subtypeIcon} />
                <Text style={[styles.subtypeText, documentSubtype === type && styles.subtypeTextSelected]}>{type}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.nextButton, !documentSubtype && styles.nextButtonDisabled]}
            onPress={handleNext}
            disabled={!documentSubtype}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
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

            {/* Bottom overlay with scanned documents */}
            <View style={styles.bottomSection}>
              {/* Document type indicator */}
              <View style={styles.documentTypeIndicator}>
                <FileText size={16} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.documentTypeIndicatorText}>
                  {transactionType} - {documentSubtype}
                </Text>
              </View>

              {/* Scanned Documents Preview */}
              {scannedDocuments.length > 0 && (
                <View style={styles.scannedPreviewContainer}>
                  <FlatList
                    data={scannedDocuments}
                    keyExtractor={(item) => item.id}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.previewList}
                    renderItem={({ item }) => (
                      <View style={styles.previewItem}>
                        <TouchableOpacity
                          onPress={() => previewDocument(item.imageUri)}
                          activeOpacity={0.7}
                          style={styles.previewImageContainer}
                        >
                          <Image source={{ uri: item.imageUri }} style={styles.previewImage} resizeMode="cover" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.deletePreviewButton}
                          onPress={() => removeDocument(item.id)}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        >
                          <Trash2 color="#fff" size={16} />
                        </TouchableOpacity>
                      </View>
                    )}
                  />
                </View>
              )}
            </View>
          </View>
        )}

        {/* Header */}
        <SafeAreaView style={styles.cameraControls}>
          <View style={styles.cameraHeader}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => setStep("document")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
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

            {scannedDocuments.length > 0 ? (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={saveDocumentsToPDF}
                disabled={isSaving}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Save color="#fff" width={24} height={24} />
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.placeholderButton} />
            )}
          </View>
        </SafeAreaView>
      </CameraView>

      {/* Image Preview Modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewModalContainer}>
          <TouchableOpacity
            style={styles.previewModalOverlay}
            activeOpacity={1}
            onPress={() => setPreviewVisible(false)}
          >
            <View style={styles.previewModalContent}>
              <View style={styles.previewModalHeader}>
                <TouchableOpacity
                  onPress={() => setPreviewVisible(false)}
                  style={styles.previewModalButton}
                  hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                >
                  <X color="#fff" size={24} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    if (selectedPreviewImage) {
                      const docToDelete = scannedDocuments.find((doc) => doc.imageUri === selectedPreviewImage)
                      if (docToDelete) {
                        removeDocument(docToDelete.id)
                      }
                    }
                  }}
                  style={[styles.previewModalButton, styles.previewModalDeleteButton]}
                  hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                >
                  <Trash2 color="#fff" size={24} />
                </TouchableOpacity>
              </View>
              {selectedPreviewImage && (
                <Image source={{ uri: selectedPreviewImage }} style={styles.fullPreviewImage} resize
Mode="contain" />
              )}
            </View>
          </TouchableOpacity>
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
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  content: {
    flex: 1,
    padding: 20,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 20,
    textAlign: "center",
  },
  companiesList: {
    paddingVertical: 10,
  },
  companyItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: "#f9f9f9",
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#eee",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  companyItemSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.05)",
  },
  companyLogo: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#007AFF",
    marginRight: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  companyName: {
    fontSize: 16,
    fontWeight: "500",
    flex: 1,
    color: "#333",
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#007AFF",
    justifyContent: "center",
    alignItems: "center",
  },
  footer: {
    padding: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#fff",
  },
  nextButton: {
    backgroundColor: "#007AFF",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  nextButtonDisabled: {
    backgroundColor: "#ccc",
  },
  nextButtonText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "600",
  },
  radioContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginVertical: 20,
  },
  radioOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginHorizontal: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  radioSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#999",
    marginRight: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  radioButtonSelected: {
    borderColor: "#007AFF",
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#007AFF",
  },
  radioText: {
    fontSize: 16,
    fontWeight: "500",
  },
  subtypeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 20,
  },
  subtypeButton: {
    width: "48%",
    backgroundColor: "#f9f9f9",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eee",
  },
  subtypeButtonSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.05)",
  },
  subtypeIcon: {
    marginBottom: 8,
  },
  subtypeText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#666",
  },
  subtypeTextSelected: {
    color: "#007AFF",
  },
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
    zIndex: 100,
  },
  cameraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
    zIndex: 100,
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
  documentCountBadge: {
    backgroundColor: "#4CAF50",
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#fff",
    zIndex: 100,
  },
  documentCountText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  cameraFooter: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    zIndex: 100,
    position: "relative",
  },
  cameraControlButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  saveButton: {
    backgroundColor: "#4CAF50",
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 10,
    zIndex: 999,
    position: "relative",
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
    zIndex: 100,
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
  overlay: {
    position: "absolute",
    height: "100%",
    width: "100%",
    zIndex: 1,
  },
  overlaySection: {
    flex: 0.1,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  middleSection: {
    flex: 0.6,
    flexDirection: "row",
  },
  bottomSection: {
    flex: 0.3,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-start",
    alignItems: "center",
    paddingTop: 10,
  },
  overlaySide: {
    flex: 0.05,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  documentFrame: {
    flex: 0.9,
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
  scannedPreviewContainer: {
    width: "100%",
    paddingVertical: 10,
  },
  previewList: {
    paddingHorizontal: 15,
  },
  previewItem: {
    marginRight: 10,
    position: "relative",
  },
  previewImageContainer: {
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#fff",
  },
  previewImage: {
    width: 70,
    height: 90,
  },
  deletePreviewButton: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "#ff4d4f",
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#fff",
    zIndex: 10,
  },
  previewModalContainer: {
    flex: 1,
    backgroundColor: "transparent",
  },
  previewModalOverlay: {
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
  previewModalButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  previewModalDeleteButton: {
    backgroundColor: "rgba(255,77,79,0.8)",
  },
  fullPreviewImage: {
    width: width * 0.9,
    height: height * 0.7,
    borderRadius: 12,
  },
  iconButton: {
    backgroundColor: "rgba(0,0,0,0.5)",
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  companyLogoText: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "bold",
  },
  loadingContainer: {
    padding: 20,
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#666",
  },
  emptyContainer: {
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    color: "#666",
  },
})