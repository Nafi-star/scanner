"use client"

import { useEffect, useRef, useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  Animated,
} from "react-native"
import { useCameraPermissions, CameraView } from "expo-camera"
import type { CameraType } from "expo-camera"
import { useRouter, useNavigation } from "expo-router"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as ImageManipulator from "expo-image-manipulator"
import {
  Camera,
  X,
  Save,
  Trash2,
  ArrowLeft,
  ZapOff,
  Zap,
  Check,
  FileText,
  Scan,
  Crop,
  ImagePlus,
  Sliders,
  RotateCcw,
  RotateCw,
  Contrast,
  Sun,
} from "lucide-react-native"

import { useDispatch, useSelector } from "react-redux"
import type { RootState, AppDispatch } from "@/store/store"
import type { DocumentData } from "@/types/scanner-types"
import { fetchCompanies, selectCompany } from "@/store/slices/bussiness"
import AsyncStorage from "@react-native-async-storage/async-storage"

const { width, height } = Dimensions.get("window")

// Define a type for scanned documents
interface ScannedDocument {
  id: string
  imageUri: string
  extractedText?: string
  showInfo?: boolean
  expandedText?: boolean
  parsedData?: DocumentData
  enhancedUri?: string
  originalUri?: string
  brightness?: number
  contrast?: number
  sharpness?: number
  rotation?: number
}

// Document types
const DOCUMENT_TYPES = {
  purchase: ["Invoice", "Bill", "General", "WH1", "WH2"],
  sale: ["Invoice", "Bill", "General", "GV1", "GV2"],
}

// Filter presets
const FILTER_PRESETS = [
  { name: "Original", icon: "image", filter: "none" },
  { name: "B&W", icon: "contrast", filter: "bw" },
  { name: "Enhanced", icon: "zap", filter: "enhanced" },
  { name: "Color", icon: "sun", filter: "color" },
  { name: "Document", icon: "file-text", filter: "document" },
]

export default function ScanScreen() {
  const router = useRouter()
  const navigation = useNavigation()
  const dispatch = useDispatch<AppDispatch>()

  // Animation values
  const scanAnimation = useRef(new Animated.Value(0)).current
  const processingOpacity = useRef(new Animated.Value(0)).current

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    loading: companiesLoading = false,
  } = useSelector((state: RootState) => state.bussiness)

  // State for selection flow
  const [step, setStep] = useState<"company" | "document" | "scan" | "edit">("company")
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
  const [previewVisible, setPreviewVisible] = useState(false)
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null)
  const [showLastScannedInFrame, setShowLastScannedInFrame] = useState(false)
  const [lastScannedImage, setLastScannedImage] = useState<string | null>(null)

  // New states for enhanced features
  const [editingDocument, setEditingDocument] = useState<ScannedDocument | null>(null)
  const [showEditTools, setShowEditTools] = useState(false)
  const [activeFilter, setActiveFilter] = useState("none")
  const [cropMode, setCropMode] = useState(false)
  const [cropCoordinates, setCropCoordinates] = useState({ x1: 0, y1: 0, x2: 0, y2: 0 })
  const [adjustmentValues, setAdjustmentValues] = useState({
    brightness: 0,
    contrast: 0,
    sharpness: 0,
  })
  const [showAdjustments, setShowAdjustments] = useState(false)
  const [editHistory, setEditHistory] = useState<string[]>([])

  const cameraRef = useRef<any>(null)

  // Reset everything when the component mounts
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      resetScan()
    })
    return unsubscribe
  }, [navigation])

  // Fetch companies when component mounts
  useEffect(() => {
    dispatch(fetchCompanies())
  }, [dispatch])

  // Hide tab bar when this screen is focused
  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: { display: "none" },
    })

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

  // Handle camera reinitialization after scanning
  useEffect(() => {
    if (!showLastScannedInFrame && lastScannedImage === null && scannedDocuments.length > 0) {
      const timer = setTimeout(() => {
        if (cameraRef.current) {
          setCameraType((prev) => prev)
          setTimeout(() => setCameraType((prev) => prev), 50)
        }
      }, 100)

      return () => clearTimeout(timer)
    }
  }, [showLastScannedInFrame, lastScannedImage, scannedDocuments.length])

  // Animation for scan frame
  useEffect(() => {
    if (isScanning && !showLastScannedInFrame) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnimation, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(scanAnimation, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ]),
      ).start()
    } else {
      scanAnimation.setValue(0)
    }

    return () => {
      scanAnimation.setValue(0)
    }
  }, [isScanning, showLastScannedInFrame])

  // Animation for processing overlay
  useEffect(() => {
    if (showLastScannedInFrame) {
      Animated.timing(processingOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start()
    } else {
      Animated.timing(processingOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start()
    }
  }, [showLastScannedInFrame])

  const resetScan = () => {
    setStep("company")
    setSelectedCompany(null)
    setTransactionType("purchase")
    setDocumentSubtype(null)
    setIsScanning(false)
    setScannedDocuments([])
    setFlashMode("off")
    setPreviewVisible(false)
    setSelectedPreviewImage(null)
    setIsProcessing(false)
    setIsSaving(false)
    setShowLastScannedInFrame(false)
    setLastScannedImage(null)
    setEditingDocument(null)
    setShowEditTools(false)
    setActiveFilter("none")
    setCropMode(false)
    setShowAdjustments(false)
    setEditHistory([])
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
    }
  }

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current || showLastScannedInFrame) return

    try {
      setIsProcessing(true)

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
      })

      // Auto-enhance the image
      const enhancedImage = await ImageManipulator.manipulateAsync(
        photo.uri,
        [{ resize: { width: 1200 } }, { crop: { originX: 50, originY: 50, width: 1100, height: 1500 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
      )

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: enhancedImage.uri,
        originalUri: photo.uri,
        brightness: 0,
        contrast: 0,
        sharpness: 0,
        rotation: 0,
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Show the scanned document in the frame for 2 seconds
      setLastScannedImage(enhancedImage.uri)
      setShowLastScannedInFrame(true)

      // Hide the scanned document after 2 seconds
      setTimeout(() => {
        setShowLastScannedInFrame(false)
        setLastScannedImage(null)
      }, 2000)

      // Delay to show processing state
      setTimeout(() => {
        setIsProcessing(false)
      }, 500)
    } catch (error) {
      console.error("Camera error:", error)
      setIsProcessing(false)
    }
  }

  // Apply filter to image
  const applyFilter = async (filter: string, document: ScannedDocument) => {
    if (!document) return

    try {
      setIsProcessing(true)
      let operations: ImageManipulator.Action[] = []

      // Save current state to history
      if (document.enhancedUri) {
        setEditHistory((prev) => [...prev, document.enhancedUri])
      }

      switch (filter) {
        case "bw":
          operations = [{ resize: { width: 1200 } }]
          break
        case "enhanced":
          operations = [{ resize: { width: 1200 } }, { crop: { originX: 50, originY: 50, width: 1100, height: 1500 } }]
          break
        case "document":
          operations = [{ resize: { width: 1200 } }, { crop: { originX: 50, originY: 50, width: 1100, height: 1500 } }]
          break
        default:
          operations = []
      }

      const sourceUri = document.originalUri || document.imageUri
      const result = await ImageManipulator.manipulateAsync(sourceUri, operations, {
        format: ImageManipulator.SaveFormat.JPEG,
        compress: 0.8,
      })

      // Update the document with the filtered image
      setScannedDocuments((prev) =>
        prev.map((doc) => (doc.id === document.id ? { ...doc, enhancedUri: result.uri, imageUri: result.uri } : doc)),
      )

      if (editingDocument && editingDocument.id === document.id) {
        setEditingDocument({
          ...editingDocument,
          enhancedUri: result.uri,
          imageUri: result.uri,
        })
      }

      setActiveFilter(filter)
    } catch (error) {
      console.error("Filter error:", error)
    } finally {
      setIsProcessing(false)
    }
  }

  // Apply image adjustments
  const applyAdjustments = async (document: ScannedDocument, adjustments: any) => {
    if (!document) return

    try {
      setIsProcessing(true)

      // Save current state to history
      if (document.enhancedUri) {
        setEditHistory((prev) => [...prev, document.enhancedUri])
      }

      // In a real app, we would use more sophisticated image processing
      // Here we're just simulating the adjustments
      const sourceUri = document.originalUri || document.imageUri
      const result = await ImageManipulator.manipulateAsync(sourceUri, [{ resize: { width: 1200 } }], {
        format: ImageManipulator.SaveFormat.JPEG,
        compress: 0.8,
      })

      // Update the document with the adjusted image
      setScannedDocuments((prev) =>
        prev.map((doc) =>
          doc.id === document.id
            ? {
                ...doc,
                enhancedUri: result.uri,
                imageUri: result.uri,
                brightness: adjustments.brightness,
                contrast: adjustments.contrast,
                sharpness: adjustments.sharpness,
              }
            : doc,
        ),
      )

      if (editingDocument && editingDocument.id === document.id) {
        setEditingDocument({
          ...editingDocument,
          enhancedUri: result.uri,
          imageUri: result.uri,
          brightness: adjustments.brightness,
          contrast: adjustments.contrast,
          sharpness: adjustments.sharpness,
        })
      }
    } catch (error) {
      console.error("Adjustment error:", error)
    } finally {
      setIsProcessing(false)
    }
  }

  // Rotate image
  const rotateImage = async (document: ScannedDocument, clockwise = true) => {
    if (!document) return

    try {
      setIsProcessing(true)

      // Save current state to history
      if (document.enhancedUri) {
        setEditHistory((prev) => [...prev, document.enhancedUri])
      }

      const sourceUri = document.enhancedUri || document.imageUri
      const result = await ImageManipulator.manipulateAsync(sourceUri, [{ rotate: clockwise ? 90 : -90 }], {
        format: ImageManipulator.SaveFormat.JPEG,
        compress: 0.8,
      })

      // Update the document with the rotated image
      setScannedDocuments((prev) =>
        prev.map((doc) =>
          doc.id === document.id
            ? {
                ...doc,
                enhancedUri: result.uri,
                imageUri: result.uri,
                rotation: ((doc.rotation || 0) + (clockwise ? 90 : -90)) % 360,
              }
            : doc,
        ),
      )

      if (editingDocument && editingDocument.id === document.id) {
        setEditingDocument({
          ...editingDocument,
          enhancedUri: result.uri,
          imageUri: result.uri,
          rotation: ((editingDocument.rotation || 0) + (clockwise ? 90 : -90)) % 360,
        })
      }
    } catch (error) {
      console.error("Rotation error:", error)
    } finally {
      setIsProcessing(false)
    }
  }

  // Crop image
  const cropImage = async (document: ScannedDocument, coords: any) => {
    if (!document) return

    try {
      setIsProcessing(true)

      // Save current state to history
      if (document.enhancedUri) {
        setEditHistory((prev) => [...prev, document.enhancedUri])
      }

      const sourceUri = document.enhancedUri || document.imageUri

      // In a real app, we would calculate the actual crop coordinates
      // Here we're just simulating a crop
      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [
          {
            crop: {
              originX: 50,
              originY: 50,
              width: 1100,
              height: 1500,
            },
          },
        ],
        { format: ImageManipulator.SaveFormat.JPEG, compress: 0.8 },
      )

      // Update the document with the cropped image
      setScannedDocuments((prev) =>
        prev.map((doc) => (doc.id === document.id ? { ...doc, enhancedUri: result.uri, imageUri: result.uri } : doc)),
      )

      if (editingDocument && editingDocument.id === document.id) {
        setEditingDocument({
          ...editingDocument,
          enhancedUri: result.uri,
          imageUri: result.uri,
        })
      }

      setCropMode(false)
    } catch (error) {
      console.error("Crop error:", error)
    } finally {
      setIsProcessing(false)
    }
  }

  // Undo last edit
  const undoLastEdit = () => {
    if (editHistory.length > 0 && editingDocument) {
      const lastUri = editHistory[editHistory.length - 1]

      setScannedDocuments((prev) =>
        prev.map((doc) => (doc.id === editingDocument.id ? { ...doc, enhancedUri: lastUri, imageUri: lastUri } : doc)),
      )

      setEditingDocument({
        ...editingDocument,
        enhancedUri: lastUri,
        imageUri: lastUri,
      })

      setEditHistory((prev) => prev.slice(0, -1))
    }
  }

  // Start editing a document
  const startEditing = (document: ScannedDocument) => {
    setEditingDocument(document)
    setStep("edit")
    setPreviewVisible(false)
    setShowEditTools(true)
    setEditHistory([])
  }

  // Save all documents to a PDF
  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) {
      return
    }

    try {
      setIsSaving(true)

      // Get the company name and ID with proper error handling
      const company = companies.find((c) => String(c.id) === selectedCompany)
      let companyName = "Unknown"
      let companyId = undefined

      // Safely access company properties with null checks
      if (company && company.business_sector) {
        companyName = company.business_sector.replace(/\s+/g, "_")
        companyId = company.id
      } else {
        console.log("Company not found or has no name, using default")
      }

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
      }

      // Format document type for filename
      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = ""

      // Process each image
      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i]
          const imageUri = doc.enhancedUri || doc.imageUri

          // Process the image to maintain orientation
          const processedImage = await ImageManipulator.manipulateAsync(
            imageUri,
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
        id: `pdf-${timestamp}`,
        title: `${companyName} - ${documentSubtype}`,
        date: new Date().toISOString().split("T")[0],
        path: newUri,
        documentType: transactionType,
        documentSubtype,
        companyName: company?.business_sector,
        companyId: companyId,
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
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    )
  }

  if (!permission?.granted && step === "scan") {
    return (
      <View style={styles.permissionContainer}>
        <Camera size={60} color="#6366F1" />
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
            <ArrowLeft size={24} color="#333" />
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
              <Text style={styles.stepNumber}>3</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>Select a company to scan documents for</Text>

          <FlatList
            data={companies}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.companyItem, selectedCompany === String(item.id) && styles.companyItemSelected]}
                onPress={() => handleCompanySelect(item.id)}
                activeOpacity={0.7}
              >
                <View style={[styles.companyLogo, selectedCompany === String(item.id) && styles.companyLogoSelected]}>
                  <Text
                    style={[
                      styles.companyLogoText,
                      selectedCompany === String(item.id) && styles.companyLogoTextSelected,
                    ]}
                  >
                    {item.business_sector.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.companyName, selectedCompany === String(item.id) && styles.companyNameSelected]}>
                  {item.business_sector}
                </Text>
                {selectedCompany === String(item.id) && (
                  <View style={styles.checkmark}>
                    <Check size={16} color="#fff" />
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
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Document Type</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>2</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>3</Text>
            </View>
          </View>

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
              <Text style={[styles.radioText, transactionType === "purchase" && styles.radioTextSelected]}>
                Purchase
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.radioOption, transactionType === "sale" && styles.radioSelected]}
              onPress={() => setTransactionType("sale")}
            >
              <View style={[styles.radioButton, transactionType === "sale" && styles.radioButtonSelected]}>
                {transactionType === "sale" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={[styles.radioText, transactionType === "sale" && styles.radioTextSelected]}>Sale</Text>
            </TouchableOpacity>
          </View>

          {/* Document Subtypes - Scrollable */}
          <ScrollView
            style={styles.subtypeScrollContainer}
            contentContainerStyle={styles.subtypeContainer}
            showsVerticalScrollIndicator={true}
          >
            {DOCUMENT_TYPES[transactionType].map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.subtypeButton, documentSubtype === type && styles.subtypeButtonSelected]}
                onPress={() => handleDocumentTypeSelect(type)}
              >
                <FileText size={24} color={documentSubtype === type ? "#6366F1" : "#666"} style={styles.subtypeIcon} />
                <Text style={[styles.subtypeText, documentSubtype === type && styles.subtypeTextSelected]}>{type}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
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

  // Render edit screen
  if (step === "edit" && editingDocument) {
    return (
      <SafeAreaView style={styles.editContainer}>
        <StatusBar barStyle="dark-content" />

        {/* Header */}
        <View style={styles.editHeader}>
          <TouchableOpacity
            style={styles.editBackButton}
            onPress={() => {
              setStep("scan")
              setEditingDocument(null)
              setShowEditTools(false)
              setCropMode(false)
              setShowAdjustments(false)
            }}
          >
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.editHeaderTitle}>Edit Document</Text>
          <TouchableOpacity
            style={styles.editDoneButton}
            onPress={() => {
              setStep("scan")
              setEditingDocument(null)
              setShowEditTools(false)
              setCropMode(false)
              setShowAdjustments(false)
            }}
          >
            <Text style={styles.editDoneText}>Done</Text>
          </TouchableOpacity>
        </View>

        {/* Image Preview */}
        <View style={styles.editImageContainer}>
          {cropMode ? (
            <View style={styles.cropContainer}>
              <Image source={{ uri: editingDocument.imageUri }} style={styles.cropImage} resizeMode="contain" />
              {/* Crop overlay would go here in a real implementation */}
              <View style={styles.cropOverlay}>
                <View style={styles.cropCornerTL} />
                <View style={styles.cropCornerTR} />
                <View style={styles.cropCornerBL} />
                <View style={styles.cropCornerBR} />
              </View>
            </View>
          ) : (
            <Image source={{ uri: editingDocument.imageUri }} style={styles.editImage} resizeMode="contain" />
          )}
        </View>

        {/* Adjustment sliders */}
        {showAdjustments && (
          <View style={styles.adjustmentsContainer}>
            <View style={styles.sliderContainer}>
              <Text style={styles.sliderLabel}>Brightness</Text>
              <View style={styles.sliderTrack}>
                <View style={[styles.sliderThumb, { left: `${((adjustmentValues.brightness + 100) / 200) * 100}%` }]} />
              </View>
              <View style={styles.sliderValues}>
                <Text style={styles.sliderMinValue}>-100</Text>
                <Text style={styles.sliderMaxValue}>+100</Text>
              </View>
            </View>

            <View style={styles.sliderContainer}>
              <Text style={styles.sliderLabel}>Contrast</Text>
              <View style={styles.sliderTrack}>
                <View style={[styles.sliderThumb, { left: `${((adjustmentValues.contrast + 100) / 200) * 100}%` }]} />
              </View>
              <View style={styles.sliderValues}>
                <Text style={styles.sliderMinValue}>-100</Text>
                <Text style={styles.sliderMaxValue}>+100</Text>
              </View>
            </View>

            <View style={styles.sliderContainer}>
              <Text style={styles.sliderLabel}>Sharpness</Text>
              <View style={styles.sliderTrack}>
                <View style={[styles.sliderThumb, { left: `${((adjustmentValues.sharpness + 100) / 200) * 100}%` }]} />
              </View>
              <View style={styles.sliderValues}>
                <Text style={styles.sliderMinValue}>-100</Text>
                <Text style={styles.sliderMaxValue}>+100</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.applyButton}
              onPress={() => {
                applyAdjustments(editingDocument, adjustmentValues)
                setShowAdjustments(false)
              }}
            >
              <Text style={styles.applyButtonText}>Apply Adjustments</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Filter presets */}
        {!showAdjustments && !cropMode && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterPresetsContainer}
            contentContainerStyle={styles.filterPresetsContent}
          >
            {FILTER_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.filter}
                style={[styles.filterPreset, activeFilter === preset.filter && styles.filterPresetActive]}
                onPress={() => applyFilter(preset.filter, editingDocument)}
              >
                {preset.icon === "image" && (
                  <ImagePlus size={24} color={activeFilter === preset.filter ? "#fff" : "#333"} />
                )}
                {preset.icon === "contrast" && (
                  <Contrast size={24} color={activeFilter === preset.filter ? "#fff" : "#333"} />
                )}
                {preset.icon === "zap" && <Zap size={24} color={activeFilter === preset.filter ? "#fff" : "#333"} />}
                {preset.icon === "sun" && <Sun size={24} color={activeFilter === preset.filter ? "#fff" : "#333"} />}
                {preset.icon === "file-text" && (
                  <FileText size={24} color={activeFilter === preset.filter ? "#fff" : "#333"} />
                )}
                <Text
                  style={[styles.filterPresetText, activeFilter === preset.filter && styles.filterPresetTextActive]}
                >
                  {preset.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Edit tools */}
        <View style={styles.editToolsContainer}>
          {cropMode ? (
            <View style={styles.cropToolsContainer}>
              <TouchableOpacity style={styles.cropToolButton} onPress={() => setCropMode(false)}>
                <X size={24} color="#333" />
                <Text style={styles.cropToolText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cropToolButton}
                onPress={() => cropImage(editingDocument, cropCoordinates)}
              >
                <Check size={24} color="#6366F1" />
                <Text style={[styles.cropToolText, { color: "#6366F1" }]}>Apply</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <TouchableOpacity style={styles.editToolButton} onPress={() => setCropMode(true)}>
                <Crop size={24} color="#333" />
                <Text style={styles.editToolText}>Crop</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.editToolButton} onPress={() => rotateImage(editingDocument, false)}>
                <RotateCcw size={24} color="#333" />
                <Text style={styles.editToolText}>Rotate L</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.editToolButton} onPress={() => rotateImage(editingDocument, true)}>
                <RotateCw size={24} color="#333" />
                <Text style={styles.editToolText}>Rotate R</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.editToolButton} onPress={() => setShowAdjustments(!showAdjustments)}>
                <Sliders size={24} color="#333" />
                <Text style={styles.editToolText}>Adjust</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.editToolButton, editHistory.length === 0 && styles.editToolButtonDisabled]}
                onPress={undoLastEdit}
                disabled={editHistory.length === 0}
              >
                <ArrowLeft size={24} color={editHistory.length === 0 ? "#ccc" : "#333"} />
                <Text style={[styles.editToolText, editHistory.length === 0 && { color: "#ccc" }]}>Undo</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </SafeAreaView>
    )
  }

  // Render camera screen - COMPLETELY REDESIGNED
  return (
    <View style={styles.cameraContainer}>
      <StatusBar barStyle="light-content" />

      {/* Camera View */}
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} flashMode={flashMode} />

      {/* Completely redesigned UI overlay */}
      <View style={styles.uiContainer}>
        {/* Header */}
        <SafeAreaView style={styles.cameraHeader}>
          <TouchableOpacity style={styles.headerButton} onPress={() => setStep("document")}>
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

          <TouchableOpacity
            style={[styles.headerButton, flashMode === "on" && styles.headerButtonActive]}
            onPress={toggleFlash}
          >
            {flashMode === "on" ? <Zap color="#fff" size={24} /> : <ZapOff color="#fff" size={24} />}
          </TouchableOpacity>
        </SafeAreaView>

        {/* Scan Frame */}
        <View style={styles.scanFrameContainer}>
          <View style={styles.scanFrame}>
            {/* Corner markers */}
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />

            {/* Animated scan line */}
            {isScanning && !showLastScannedInFrame && !isProcessing && (
              <Animated.View
                style={[
                  styles.scanLine,
                  {
                    transform: [
                      {
                        translateY: scanAnimation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 300],
                        }),
                      },
                    ],
                  },
                ]}
              />
            )}

            {/* Guide text */}
            {!showLastScannedInFrame && !isProcessing && (
              <View style={styles.guideTextContainer}>
                <Text style={styles.guideText}>
                  {scannedDocuments.length === 0
                    ? "Position document within frame"
                    : "Position next document within frame"}
                </Text>
              </View>
            )}

            {/* Last scanned preview */}
            {showLastScannedInFrame && lastScannedImage && (
              <Animated.View style={[styles.scannedPreview, { opacity: processingOpacity }]}>
                <Image source={{ uri: lastScannedImage }} style={styles.scannedImage} resizeMode="contain" />
                <View style={styles.scannedBadge}>
                  <Check size={20} color="#fff" />
                  <Text style={styles.scannedBadgeText}>Document Scanned</Text>
                </View>
              </Animated.View>
            )}
          </View>
        </View>

        {/* Bottom Controls */}
        <SafeAreaView style={styles.bottomControls}>
          {/* Document count */}
          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 && (
              <TouchableOpacity
                style={styles.docStack}
                onPress={() => previewDocument(scannedDocuments[scannedDocuments.length - 1].imageUri)}
              >
                <Image
                  source={{ uri: scannedDocuments[scannedDocuments.length - 1].imageUri }}
                  style={styles.docStackImage}
                />
                <View style={styles.docCountBadge}>
                  <Text style={styles.docCountText}>{scannedDocuments.length}</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* Capture button */}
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
                  <Scan color="#6366F1" size={30} />
                </View>
              )}
            </TouchableOpacity>
            <Text style={styles.captureText}>{showLastScannedInFrame ? "Processing..." : "Tap to Scan"}</Text>
          </View>

          {/* Save button */}
          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 ? (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={() => {
                  Alert.alert(
                    "Save Documents",
                    `Save ${scannedDocuments.length} document${scannedDocuments.length > 1 ? "s" : ""}?`,
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Save", onPress: saveDocumentsToPDF },
                    ],
                  )
                }}
                disabled={isSaving || showLastScannedInFrame}
              >
                {isSaving ? <ActivityIndicator size="small" color="#fff" /> : <Save color="#fff" size={24} />}
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 50 }} />
            )}
          </View>
        </SafeAreaView>
      </View>

      {/* Image Preview Modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewModal}>
          <View style={styles.previewHeader}>
            <TouchableOpacity onPress={() => setPreviewVisible(false)} style={styles.previewCloseButton}>
              <X color="#fff" size={24} />
            </TouchableOpacity>

            <View style={styles.previewActions}>
              <TouchableOpacity
                onPress={() => {
                  if (selectedPreviewImage) {
                    const docToEdit = scannedDocuments.find((doc) => doc.imageUri === selectedPreviewImage)
                    if (docToEdit) {
                      startEditing(docToEdit)
                    }
                  }
                }}
                style={styles.previewEditButton}
              >
                <Sliders color="#fff" size={24} />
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
                style={styles.previewDeleteButton}
              >
                <Trash2 color="#fff" size={24} />
              </TouchableOpacity>
            </View>
          </View>

          {selectedPreviewImage && (
            <View style={styles.previewContent}>
              <Image source={{ uri: selectedPreviewImage }} style={styles.previewImage} resizeMode="contain" />

              <View style={styles.previewInfo}>
                <Text style={styles.previewInfoText}>
                  {scannedDocuments.findIndex((doc) => doc.imageUri === selectedPreviewImage) + 1} of{" "}
                  {scannedDocuments.length}
                </Text>
              </View>
            </View>
          )}

          {/* Navigation controls */}
          {scannedDocuments.length > 1 && (
            <View style={styles.previewNav}>
              <TouchableOpacity
                style={styles.previewNavButton}
                onPress={() => {
                  if (selectedPreviewImage) {
                    const currentIndex = scannedDocuments.findIndex((doc) => doc.imageUri === selectedPreviewImage)
                    if (currentIndex > 0) {
                      setSelectedPreviewImage(scannedDocuments[currentIndex - 1].imageUri)
                    }
                  }
                }}
              >
                <ArrowLeft color="#fff" size={30} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.previewNavButton}
                onPress={() => {
                  if (selectedPreviewImage) {
                    const currentIndex = scannedDocuments.findIndex((doc) => doc.imageUri === selectedPreviewImage)
                    if (currentIndex < scannedDocuments.length - 1) {
                      setSelectedPreviewImage(scannedDocuments[currentIndex + 1].imageUri)
                    }
                  }
                }}
              >
                <ArrowLeft color="#fff" size={30} style={{ transform: [{ rotate: "180deg" }] }} />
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
  )
}

const styles = StyleSheet.create({
  // Common styles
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
    borderRadius: 8,
    backgroundColor: "#f5f5f5",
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
  stepIndicator: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#f0f0f0",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
  },
  stepActive: {
    backgroundColor: "#6366F1",
    borderColor: "#6366F1",
  },
  stepCompleted: {
    backgroundColor: "#10B981",
    borderColor: "#10B981",
  },
  stepNumber: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
  },
  stepLine: {
    height: 2,
    width: 40,
    backgroundColor: "#f0f0f0",
    marginHorizontal: 8,
  },
  stepLineActive: {
    backgroundColor: "#6366F1",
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
  },
  companyItemSelected: {
    borderColor: "#6366F1",
    backgroundColor: "rgba(99, 102, 241, 0.05)",
  },
  companyLogo: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#e5e7eb",
    marginRight: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  companyLogoSelected: {
    backgroundColor: "#6366F1",
  },
  companyLogoText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#4b5563",
  },
  companyLogoTextSelected: {
    color: "#fff",
  },
  companyName: {
    fontSize: 16,
    fontWeight: "500",
    flex: 1,
    color: "#333",
  },
  companyNameSelected: {
    color: "#6366F1",
    fontWeight: "600",
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#6366F1",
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
    backgroundColor: "#6366F1",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  nextButtonDisabled: {
    backgroundColor: "#d1d5db",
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
    paddingVertical: 12,
    marginHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  radioSelected: {
    borderColor: "#6366F1",
    backgroundColor: "rgba(99, 102, 241, 0.1)",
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
    borderColor: "#6366F1",
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#6366F1",
  },
  radioText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#4b5563",
  },
  radioTextSelected: {
    color: "#6366F1",
    fontWeight: "600",
  },
  subtypeScrollContainer: {
    maxHeight: 300,
    marginBottom: 20,
  },
  subtypeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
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
    marginTop: 20,
  },
  permissionText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: "#6366F1",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },

  // Camera screen styles - completely redesigned
  cameraContainer: {
    flex: 1,
    backgroundColor: "#000",
  },
  camera: {
    flex: 1,
  },
  uiContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "transparent",
  },
  cameraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 50 : 30,
    paddingBottom: 10,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
  headerButtonActive: {
    backgroundColor: "rgba(99, 102, 241, 0.7)",
  },
  headerCenter: {
    alignItems: "center",
  },
  documentTypeTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(99, 102, 241, 0.7)",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  documentTypeText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },

  // Scan frame styles
  scanFrameContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  scanFrame: {
    width: "100%",
    aspectRatio: 0.7,
    borderWidth: 2,
    borderColor: "#fff",
    borderRadius: 12,
    position: "relative",
    overflow: "hidden",
  },
  cornerTL: {
    position: "absolute",
    top: 0,
    left: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#fff",
    borderTopLeftRadius: 8,
  },
  cornerTR: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: "#fff",
    borderTopRightRadius: 8,
  },
  cornerBL: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#fff",
    borderBottomLeftRadius: 8,
  },
  cornerBR: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: "#fff",
    borderBottomRightRadius: 8,
  },
  scanLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: "rgba(99, 102, 241, 0.7)",
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
  },
  guideTextContainer: {
    position: "absolute",
    top: 10,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  guideText: {
    color: "#fff",
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
    fontWeight: "500",
  },
  scannedPreview: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.2)",
  },
  scannedImage: {
    width: "90%",
    height: "90%",
    borderRadius: 8,
  },
  scannedBadge: {
    position: "absolute",
    bottom: 20,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(16, 185, 129, 0.8)",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  scannedBadgeText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    marginLeft: 8,
  },

  // Bottom controls
  bottomControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    backgroundColor: "transparent",
  },
  controlSide: {
    width: 70,
    alignItems: "center",
    backgroundColor: "transparent",
  },
  controlCenter: {
    alignItems: "center",
    backgroundColor: "transparent",
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  captureButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 4,
    borderColor: "#6366F1",
  },
  captureText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
    textAlign: "center",
    backgroundColor: "transparent",
  },
  docStack: {
    width: 50,
    height: 70,
    borderRadius: 8,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "#fff",
    position: "relative",
  },
  docStackImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  docCountBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "#6366F1",
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  docCountText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "bold",
  },
  saveButton: {
    alignItems: "center",
    backgroundColor: "transparent",
  },
  saveText: {
    color: "#fff",
    fontSize: 12,
    marginTop: 4,
    backgroundColor: "transparent",
  },

  // Preview modal
  previewModal: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 20,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
    zIndex: 10,
  },
  previewCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  previewEditButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(99, 102, 241, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },
  previewDeleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(220,20,60,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewContent: {
    width: width,
    height: height * 0.7,
    justifyContent: "center",
    alignItems: "center",
  },
  previewImage: {
    width: "90%",
    height: "90%",
    resizeMode: "contain",
  },
  previewInfo: {
    position: "absolute",
    bottom: 20,
    alignItems: "center",
  },
  previewInfoText: {
    color: "#fff",
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
  },
  previewNav: {
    position: "absolute",
    bottom: 100,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  previewNavButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },

  // Saving overlay
  savingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  savingCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
    width: width * 0.8,
  },
  savingText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },

  // Edit screen styles
  editContainer: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  editHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
    paddingBottom: 10,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  editBackButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#f0f0f0",
  },
  editHeaderTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  editDoneButton: {
    padding: 8,
  },
  editDoneText: {
    color: "#6366F1",
    fontSize: 16,
    fontWeight: "600",
  },
  editImageContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000",
  },
  editImage: {
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
  editToolsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingVertical: 16,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  editToolButton: {
    alignItems: "center",
    justifyContent: "center",
    padding: 8,
  },
  editToolButtonDisabled: {
    opacity: 0.5,
  },
  editToolText: {
    fontSize: 12,
    color: "#333",
    marginTop: 4,
  },

  // Crop mode styles
  cropContainer: {
    flex: 1,
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  cropImage: {
    width: "90%",
    height: "90%",
  },
  cropOverlay: {
    position: "absolute",
    top: "10%",
    left: "10%",
    width: "80%",
    height: "80%",
    borderWidth: 2,
    borderColor: "#6366F1",
    backgroundColor: "transparent",
  },
  cropCornerTL: {
    position: "absolute",
    top: -5,
    left: -5,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerTR: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerBL: {
    position: "absolute",
    bottom: -5,
    left: -5,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerBR: {
    position: "absolute",
    bottom: -5,
    right: -5,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: "#6366F1",
  },
  cropToolsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    paddingHorizontal: 40,
  },
  cropToolButton: {
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  cropToolText: {
    fontSize: 14,
    color: "#333",
    marginTop: 4,
  },

  // Filter presets
  filterPresetsContainer: {
    backgroundColor: "#fff",
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  filterPresetsContent: {
    paddingHorizontal: 16,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  filterPreset: {
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 12,
    width: 70,
    height: 70,
    borderRadius: 12,
    backgroundColor: "#f5f5f5",
    padding: 8,
  },
  filterPresetActive: {
    backgroundColor: "#6366F1",
  },
  filterPresetText: {
    fontSize: 12,
    color: "#333",
    marginTop: 4,
    textAlign: "center",
  },
  filterPresetTextActive: {
    color: "#fff",
  },

  // Adjustment sliders
  adjustmentsContainer: {
    backgroundColor: "#fff",
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  sliderContainer: {
    marginBottom: 16,
  },
  sliderLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginBottom: 8,
  },
  sliderTrack: {
    height: 4,
    backgroundColor: "#e5e7eb",
    borderRadius: 2,
    position: "relative",
  },
  sliderThumb: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#6366F1",
    top: -8,
    marginLeft: -10,
  },
  sliderValues: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  sliderMinValue: {
    fontSize: 12,
    color: "#666",
  },
  sliderMaxValue: {
    fontSize: 12,
    color: "#666",
  },
  applyButton: {
    backgroundColor: "#6366F1",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  applyButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },

  // Other styles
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
    borderColor: "#6366F1",
    backgroundColor: "rgba(99, 102, 241, 0.05)",
  },
  subtypeText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#666",
  },
  subtypeTextSelected: {
    color: "#6366F1",
    fontWeight: "600",
  },
  subtypeIcon: {
    marginBottom: 8,
  },
  emptyContainer: {
    padding: 20,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    color: "#666",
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
})
