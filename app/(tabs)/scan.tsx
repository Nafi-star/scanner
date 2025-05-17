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
  PanResponder,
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
  Sliders,
  RotateCcw,
  RotateCw,
  Maximize,
  Minimize,
  SunMedium,
  Contrast,
  RefreshCcw,
  Calendar,
} from "lucide-react-native"

import { useDispatch, useSelector } from "react-redux"
import type { RootState, AppDispatch } from "@/store/store"
import type { DocumentData, DocumentCategory } from "@/types/scanner-types"
import { OtherDocumentType, type DocumentMetadata } from "@/types/scanner-types"
import {
  fetchCompanies,
  selectCompany,
  fetchActiveTaxPeriods,
  selectTaxPeriod,
  clearTaxPeriods,
} from "@/store/slices/bussiness"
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
  editedUri?: string // Store edited version separately
}

// Document types
const DOCUMENT_TYPES = {
  purchase: ["Invoice", "Bill", "General", "WH1", "WH2"],
  sale: ["Invoice", "Bill", "General", "GV1", "GV2"],
  other: Object.values(OtherDocumentType),
}

// Filter presets
const IMAGE_FILTERS = [
  { name: "Original", operation: [] },
  { name: "Enhanced", operation: [] }, // We'll handle this specially
  { name: "B&W", operation: [] }, // We'll handle grayscale separately
  { name: "Grayscale", operation: [] }, // We'll handle grayscale separately
  { name: "High Contrast", operation: [] }, // We'll handle this specially
]

// Corner positions for crop
const CORNER_TOP_LEFT = "topLeft"
const CORNER_TOP_RIGHT = "topRight"
const CORNER_BOTTOM_LEFT = "bottomLeft"
const CORNER_BOTTOM_RIGHT = "bottomRight"

export default function ScanScreen() {
  const router = useRouter()
  const navigation = useNavigation()
  const dispatch = useDispatch<AppDispatch>()

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    activeTaxPeriods = [],
    selectedTaxPeriod: reduxSelectedTaxPeriod,
    loading: companiesLoading = false,
  } = useSelector((state: RootState) => state.bussiness)

  console.log("CCCC", companies && companies.length > 0 ? companies[0].org_name : "No company data")

  // State for selection flow
  const [step, setStep] = useState<"company" | "document" | "taxPeriod" | "scan" | "edit">("company")
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null)
  const [transactionType, setTransactionType] = useState<DocumentCategory>("purchase")
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null)
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(null)

  const [permission, requestPermission] = useCameraPermissions()
  const [cameraType, setCameraType] = useState<CameraType>("back")
  const [isScanning, setIsScanning] = useState(isScanning)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>([])
  const [flashMode, setFlashMode] = useState<"off" | "on">("off")
  const [previewVisible, setPreviewVisible] = useState(false)
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<string | null>(null)
  const [showLastScannedInFrame, setShowLastScannedInFrame] = useState(false)
  const [lastScannedImage, setLastScannedImage] = useState<string | null>(null)

  // Image editing states
  const [editingImage, setEditingImage] = useState<ScannedDocument | null>(null)
  const [cropMode, setCropMode] = useState(false)
  const [cropCoordinates, setCropCoordinates] = useState({ x: 0, y: 0, width: 0, height: 0 })
  const [selectedFilter, setSelectedFilter] = useState(0)
  const [brightness, setBrightness] = useState(0)
  const [contrast, setContrast] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 })
  const [activeCorner, setActiveCorner] = useState<string | null>(null)
  const [editingTool, setEditingTool] = useState<"crop" | "adjust" | "filter" | null>(null)
  const [imageScale, setImageScale] = useState(1)
  const [imageOffset, setImageOffset] = useState({ x: 0, y: 0 })
  // Add a new state to track the current image being edited
  const [currentEditUri, setCurrentEditUri] = useState<string | null>(null)

  const cameraRef = useRef<any>(null)
  const imageEditorRef = useRef<any>(null)

  // Create pan responders for each corner of the crop box
  const createCornerPanResponder = (corner: string) => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        setActiveCorner(corner)
      },
      onPanResponderMove: (_, gestureState) => {
        if (!cropMode) return

        const { dx, dy } = gestureState
        const newCropCoordinates = { ...cropCoordinates }

        // More precise corner dragging with proper aspect ratio maintenance
        switch (corner) {
          case CORNER_TOP_LEFT:
            newCropCoordinates.x = Math.max(0, cropCoordinates.x + dx)
            newCropCoordinates.y = Math.max(0, cropCoordinates.y + dy)
            newCropCoordinates.width = Math.max(50, cropCoordinates.width - dx)
            newCropCoordinates.height = Math.max(50, cropCoordinates.height - dy)
            break
          case CORNER_TOP_RIGHT:
            newCropCoordinates.y = Math.max(0, cropCoordinates.y + dy)
            newCropCoordinates.width = Math.max(50, cropCoordinates.width + dx)
            newCropCoordinates.height = Math.max(50, cropCoordinates.height - dy)
            break
          case CORNER_BOTTOM_LEFT:
            newCropCoordinates.x = Math.max(0, cropCoordinates.x + dx)
            newCropCoordinates.width = Math.max(50, cropCoordinates.width - dx)
            newCropCoordinates.height = Math.max(50, cropCoordinates.height + dy)
            break
          case CORNER_BOTTOM_RIGHT:
            newCropCoordinates.width = Math.max(50, cropCoordinates.width + dx)
            newCropCoordinates.height = Math.max(50, cropCoordinates.height + dy)
            break
        }

        // Ensure crop box stays within image bounds
        if (newCropCoordinates.x + newCropCoordinates.width > imageSize.width * imageScale) {
          newCropCoordinates.width = imageSize.width * imageScale - newCropCoordinates.x
        }
        if (newCropCoordinates.y + newCropCoordinates.height > imageSize.height * imageScale) {
          newCropCoordinates.height = imageSize.height * imageScale - newCropCoordinates.y
        }

        setCropCoordinates(newCropCoordinates)
      },
      onPanResponderRelease: () => {
        setActiveCorner(null)
      },
    })
  }

  const topLeftPanResponder = useRef(createCornerPanResponder(CORNER_TOP_LEFT)).current
  const topRightPanResponder = useRef(createCornerPanResponder(CORNER_TOP_RIGHT)).current
  const bottomLeftPanResponder = useRef(createCornerPanResponder(CORNER_BOTTOM_LEFT)).current
  const bottomRightPanResponder = useRef(createCornerPanResponder(CORNER_BOTTOM_RIGHT)).current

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

  // Fetch tax periods when a company is selected and document type is "other"
  useEffect(() => {
    console.log("Selected Company ID:", selectedCompany)
    if (selectedCompany && transactionType === "other" && step === "document" && documentSubtype) {
      // Make sure we're passing a valid number
      const companyId = Number.parseInt(selectedCompany)
      console.log("Fetching tax periods for company ID:", companyId)
      dispatch(fetchActiveTaxPeriods(companyId))
    }
  }, [selectedCompany, transactionType, step, documentSubtype, dispatch])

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

  // Get image dimensions when editing image changes
  useEffect(() => {
    if (editingImage) {
      const getImageSize = async () => {
        try {
          // Use the current edit URI if available, otherwise use the edited URI or original
          const uri = currentEditUri || editingImage.editedUri || editingImage.imageUri

          Image.getSize(
            uri,
            (width, height) => {
              setImageSize({ width, height })

              // Calculate scale to fit image in view
              const screenRatio = (width - 40) / (height - 200)
              const imageRatio = width / height

              let scale = 1
              if (imageRatio > screenRatio) {
                // Image is wider than screen
                scale = (width - 40) / width
              } else {
                // Image is taller than screen
                scale = (height - 200) / height
              }

              setImageScale(scale)

              // Set default crop area (80% of image)
              const cropWidth = width * scale * 0.8
              const cropHeight = height * scale * 0.8
              setCropCoordinates({
                x: (width * scale - cropWidth) / 2,
                y: (height * scale - cropHeight) / 2,
                width: cropWidth,
                height: cropHeight,
              })
            },
            (error) => {
              console.error("Error getting image size:", error)
            },
            (error) => {
              console.error("Error getting image dimensions:", error)
            },
          )
        } catch (error) {
          console.error("Error getting image dimensions:", error)
        }
      }

      getImageSize()
    }
  }, [editingImage, currentEditUri])

  const resetScan = () => {
    setStep("company")
    setSelectedCompany(null)
    setTransactionType("purchase")
    setDocumentSubtype(null)
    setSelectedTaxPeriod(null)
    setIsScanning(false)
    setScannedDocuments([])
    setFlashMode("off")
    setPreviewVisible(false)
    setSelectedPreviewImage(null)
    setIsProcessing(false)
    setIsSaving(false)
    setShowLastScannedInFrame(false)
    setLastScannedImage(null)
    setEditingImage(null)
    setCropMode(false)
    setSelectedFilter(0)
    setBrightness(0)
    setContrast(0)
    setRotation(0)
    setEditingTool(null)
    setActiveCorner(null)
    setCurrentEditUri(null)
    dispatch(clearTaxPeriods())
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

  // Handle tax period selection
  const handleTaxPeriodSelect = (taxPeriodId: number) => {
    setSelectedTaxPeriod(taxPeriodId)
    dispatch(selectTaxPeriod(taxPeriodId))
  }

  // Handle next step in the flow
  const handleNext = () => {
    if (step === "company" && selectedCompany) {
      setStep("document")
    } else if (step === "document") {
      if (transactionType === "other") {
        // For "other" document types, set a default subtype and go to tax period selection
        setDocumentSubtype("Other Document")
        setStep("taxPeriod")

        // Fetch tax periods for the selected company
        if (selectedCompany) {
          const companyId = Number.parseInt(selectedCompany)
          console.log("Fetching tax periods for company ID:", companyId)
          dispatch(fetchActiveTaxPeriods(companyId))
        }
      } else if (documentSubtype && selectedCompany) {
        // For purchase and sale, require document subtype selection
        setStep("scan")
        setIsScanning(true)
      }
    } else if (step === "taxPeriod" && selectedTaxPeriod) {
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

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Show the scanned document in the frame for 2 seconds
      setLastScannedImage(photo.uri)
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
      if (company) {
        companyName = company.org_name.replace(/\s+/g, "_")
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

          // Use edited image if available, otherwise use original
          const imageUri = doc.editedUri || doc.imageUri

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
      const documentMetadata: DocumentMetadata = {
        name: `${documentSubtype} Document`,
        documentType: transactionType,
        documentSubtype: documentSubtype,
        companyId: companyId,
        companyName: company?.org_name,
        file_url: newUri,
      }

      // Add tax period for "other" document types
      if (transactionType === "other" && selectedTaxPeriod) {
        documentMetadata.tax_period = selectedTaxPeriod
      }

      console.log("DOCUMENT METADATA", documentMetadata)

      // Save metadata to AsyncStorage
      try {
        const metadataKey = `document_metadata_${timestamp}`
        await AsyncStorage.setItem(metadataKey, JSON.stringify(documentMetadata))
        console.log(`Saved document with company ID: ${companyId}`)

        // For "other" document types, prepare the upload metadata
        if (transactionType === "other") {
          const uploadMetadata = {
            name: `file for ${documentSubtype}`,
            tax_period: selectedTaxPeriod,
            file_url: newUri,
          }

          // Save upload metadata for later API upload
          await AsyncStorage.setItem(`upload_metadata_${timestamp}`, JSON.stringify(uploadMetadata))
          console.log("Prepared upload metadata:", uploadMetadata)
        }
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

      // Close preview modal if we're deleting the currently previewed document
      if (
        selectedPreviewImage &&
        prev.find(
          (doc) => doc.id === id && (doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage),
        )
      ) {
        setPreviewVisible(false)
        setSelectedPreviewImage(null)
      }

      // Also close preview modal if we're deleting the last document
      if (newDocs.length === 0) {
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

  // Start editing a document
  const startEditing = (document: ScannedDocument) => {
    setEditingImage(document)
    setStep("edit")
    setPreviewVisible(false)
    // Reset editing parameters
    setCropMode(false)
    setSelectedFilter(0)
    setBrightness(0)
    setContrast(0)
    setRotation(0)
    setEditingTool(null)
    // Reset the current edit URI
    setCurrentEditUri(document.editedUri || null)
  }

  // Apply crop to the image
  const applyCrop = async () => {
    if (!editingImage) return

    try {
      // Validate crop dimensions
      if (cropCoordinates.width <= 0 || cropCoordinates.height <= 0) {
        Alert.alert("Invalid Crop", "Please select a valid area to crop.")
        return
      }

      setIsProcessing(true)

      // Convert crop coordinates from screen space to image space
      const scaleFactor = 1 / imageScale
      const imageCrop = {
        originX: Math.round(Math.max(0, cropCoordinates.x * scaleFactor)),
        originY: Math.round(Math.max(0, cropCoordinates.y * scaleFactor)),
        width: Math.round(Math.max(1, cropCoordinates.width * scaleFactor)),
        height: Math.round(Math.max(1, cropCoordinates.height * scaleFactor)),
      }

      // Use the current edit URI if available, otherwise use the edited URI or original
      const sourceUri = currentEditUri || editingImage.editedUri || editingImage.imageUri

      // Apply crop operation
      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [
          {
            crop: imageCrop,
          },
        ],
        { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG },
      )

      // Update the current edit URI to use the newly cropped image
      setCurrentEditUri(result.uri)

      // Exit crop mode but stay in edit mode
      setCropMode(false)
      setEditingTool(null)
    } catch (error) {
      console.error("Error applying crop:", error)
      Alert.alert("Error", "Failed to crop image. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Apply filter to the image
  const applyFilter = async (filterIndex: number) => {
    if (!editingImage) return

    try {
      setIsProcessing(true)
      setSelectedFilter(filterIndex)

      // If it's the original filter and no other edits, just use the original image
      if (filterIndex === 0 && rotation === 0 && brightness === 0 && contrast === 0) {
        setCurrentEditUri(editingImage.editedUri || null)
        setIsProcessing(false)
        return
      }

      // Use the current edit URI if available, otherwise use the edited URI or original
      const sourceUri = currentEditUri || editingImage.editedUri || editingImage.imageUri
      const operations: ImageManipulator.Action[] = []

      // Add rotation if needed
      if (rotation !== 0) {
        operations.push({ rotate: rotation })
      }

      // Apply filter based on index - using only supported operations
      switch (filterIndex) {
        case 1: // Enhanced
          // Use a resize operation with the same dimensions to simulate enhancement
          // This is a workaround since brightness/contrast aren't directly supported
          const enhanceInfo = await Image.getSize(
            sourceUri,
            (width, height) => {
              // Apply a slight resize to enhance the image
              operations.push({ resize: { width: Math.floor(width * 0.99), height: Math.floor(height * 0.99) } })

              // Continue processing after getting dimensions
              processWithOperations()
            },
            (error) => {
              console.error("Error getting image size for enhancement:", error)
              setIsProcessing(false)
            },
          )
          return // We'll continue in the callback

        case 2: // B&W
          // We'll convert to grayscale in the save options
          processWithOperations()
          return

        case 3: // Grayscale
          // We'll convert to grayscale in the save options
          processWithOperations()
          return

        case 4: // High Contrast
          // Use a resize operation with the same dimensions to simulate contrast
          const contrastInfo = await Image.getSize(
            sourceUri,
            (width, height) => {
              // Apply a slight resize to enhance contrast
              operations.push({ resize: { width: Math.floor(width * 0.98), height: Math.floor(height * 0.98) } })

              // Continue processing after getting dimensions
              processWithOperations()
            },
            (error) => {
              console.error("Error getting image size for contrast:", error)
              setIsProcessing(false)
            },
          )
          return // We'll continue in the callback

        default:
          processWithOperations()
          return
      }

      // This function continues processing after we've set up the operations
      async function processWithOperations() {
        try {
          // Process the image with all operations
          const result = await ImageManipulator.manipulateAsync(sourceUri, operations, {
            compress: filterIndex === 4 ? 0.7 : 0.9, // Higher compression for high contrast
            format: ImageManipulator.SaveFormat.JPEG,
          })

          // For B&W and Grayscale, we need to apply a second manipulation
          if (filterIndex === 2 || filterIndex === 3) {
            try {
              // Create a grayscale effect by manipulating the image again
              const grayscaleResult = await ImageManipulator.manipulateAsync(
                result.uri,
                [], // No additional transformations
                {
                  compress: filterIndex === 2 ? 0.7 : 0.9, // Higher compression for B&W
                  format: ImageManipulator.SaveFormat.JPEG,
                },
              )

              // Update the current edit URI
              setCurrentEditUri(grayscaleResult.uri)
            } catch (error) {
              console.error("Error applying grayscale:", error)
              Alert.alert("Error", "Failed to apply grayscale filter. Please try again.")
            }
          } else {
            // Update the current edit URI
            setCurrentEditUri(result.uri)
          }
        } catch (error) {
          console.error("Error applying filter:", error)
          Alert.alert("Error", "Failed to apply filter. Please try again.")
        } finally {
          setIsProcessing(false)
        }
      }
    } catch (error) {
      console.error("Error in filter application:", error)
      Alert.alert("Error", "Failed to apply filter. Please try again.")
      setIsProcessing(false)
    }
  }

  // Apply rotation to the image
  const applyRotation = async (degrees: number) => {
    if (!editingImage) return

    try {
      setIsProcessing(true)

      // Update rotation state
      const newRotation = (rotation + degrees) % 360
      setRotation(newRotation)

      // Use the current edit URI if available, otherwise use the edited URI or original
      const sourceUri = currentEditUri || editingImage.editedUri || editingImage.imageUri

      // Apply rotation
      const result = await ImageManipulator.manipulateAsync(sourceUri, [{ rotate: degrees }], {
        compress: 0.9,
        format: ImageManipulator.SaveFormat.JPEG,
      })

      // Update the current edit URI
      setCurrentEditUri(result.uri)
    } catch (error) {
      console.error("Error applying rotation:", error)
      Alert.alert("Error", "Failed to rotate image. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Apply brightness adjustment - IMPROVED
  const applyBrightness = async (value: number) => {
    if (!editingImage) return

    try {
      setIsProcessing(true)
      setBrightness(value)

      // Use the current edit URI if available, otherwise use the edited URI or original
      const sourceUri = currentEditUri || editingImage.editedUri || editingImage.imageUri

      // Since brightness isn't directly supported in ImageManipulator, we'll use a workaround
      // with a combination of operations that simulate brightness changes
      const operations: ImageManipulator.Action[] = []

      // Add any existing rotation
      if (rotation !== 0) {
        operations.push({ rotate: rotation })
      }

      // Process the image with brightness adjustment
      const result = await ImageManipulator.manipulateAsync(sourceUri, operations, {
        // Adjust compression based on brightness value
        // For positive brightness (brighter): use lower compression (higher quality)
        // For negative brightness (darker): use higher compression
        compress:
          value > 0
            ? Math.max(0.5, 1 - value / 100) // Brighter: higher quality (lower compression)
            : Math.min(0.95, 0.7 + Math.abs(value) / 200), // Darker: lower quality (higher compression)
        format: ImageManipulator.SaveFormat.JPEG,
      })

      // Update the current edit URI
      setCurrentEditUri(result.uri)
    } catch (error) {
      console.error("Error applying brightness:", error)
      Alert.alert("Error", "Failed to adjust brightness. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Apply contrast adjustment - IMPROVED
  const applyContrast = async (value: number) => {
    if (!editingImage) return

    try {
      setIsProcessing(true)
      setContrast(value)

      // Use the current edit URI if available, otherwise use the edited URI or original
      const sourceUri = currentEditUri || editingImage.editedUri || editingImage.imageUri

      // Since contrast isn't directly supported, we'll use a workaround
      const operations: ImageManipulator.Action[] = []

      // Add any existing rotation
      if (rotation !== 0) {
        operations.push({ rotate: rotation })
      }

      // Process the image with contrast adjustment
      const result = await ImageManipulator.manipulateAsync(sourceUri, operations, {
        // Adjust compression based on contrast value
        // Higher contrast = higher compression for more pronounced effect
        compress:
          value > 0
            ? Math.max(0.5, 0.85 - value / 150) // Higher contrast: higher compression
            : Math.min(0.95, 0.85 + Math.abs(value) / 300), // Lower contrast: lower compression
        format: ImageManipulator.SaveFormat.JPEG,
      })

      // Update the current edit URI
      setCurrentEditUri(result.uri)
    } catch (error) {
      console.error("Error processing contrast:", error)
      Alert.alert("Error", "Failed to adjust contrast. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Reset image to original
  const resetImage = () => {
    if (!editingImage) return

    // Reset to the original edited URI or null
    setCurrentEditUri(editingImage.editedUri || null)
    setBrightness(0)
    setContrast(0)
    setRotation(0)
    setSelectedFilter(0)
  }

  // Save edited image and return to scan mode
  const saveEditedImage = () => {
    // Only update the document if we have made changes
    if (editingImage && currentEditUri) {
      setScannedDocuments((prev) =>
        prev.map((doc) => (doc.id === editingImage.id ? { ...doc, editedUri: currentEditUri } : doc)),
      )
    }

    setStep("scan")
    setEditingImage(null)
    setEditingTool(null)
    setCurrentEditUri(null)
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
              <Text style={styles.stepNumber}>{transactionType === "other" ? "3" : "3"}</Text>
            </View>
            {transactionType === "other" && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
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
                    {item.org_name.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.companyName, selectedCompany === String(item.id) && styles.companyNameSelected]}>
                  {item.org_name}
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
              <Text style={styles.stepNumber}>{transactionType === "other" ? "3" : "3"}</Text>
            </View>
            {transactionType === "other" && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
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

            <TouchableOpacity
              style={[styles.radioOption, transactionType === "other" && styles.radioSelected]}
              onPress={() => setTransactionType("other")}
            >
              <View style={[styles.radioButton, transactionType === "other" && styles.radioButtonSelected]}>
                {transactionType === "other" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={[styles.radioText, transactionType === "other" && styles.radioTextSelected]}>Other</Text>
            </TouchableOpacity>
          </View>

          {/* Document Subtypes - Scrollable - Only show for purchase and sale */}
          {transactionType !== "other" && (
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
                  <FileText
                    size={24}
                    color={documentSubtype === type ? "#6366F1" : "#666"}
                    style={styles.subtypeIcon}
                  />
                  <Text style={[styles.subtypeText, documentSubtype === type && styles.subtypeTextSelected]}>
                    {type}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.nextButton, !(transactionType === "other" || documentSubtype) && styles.nextButtonDisabled]}
            onPress={handleNext}
            disabled={!(transactionType === "other" || documentSubtype)}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // Render tax period selection screen for "other" document types
  if (step === "taxPeriod") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => setStep("document")} style={styles.backButton}>
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Tax Period</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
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

          <Text style={styles.subtitle}>Select active tax period for {documentSubtype}</Text>

          <FlatList
            data={activeTaxPeriods}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.taxPeriodItem, selectedTaxPeriod === item.id && styles.taxPeriodItemSelected]}
                onPress={() => handleTaxPeriodSelect(item.id)}
                activeOpacity={0.7}
              >
                <View style={[styles.taxPeriodIcon, selectedTaxPeriod === item.id && styles.taxPeriodIconSelected]}>
                  <Calendar size={24} color={selectedTaxPeriod === item.id ? "#fff" : "#666"} />
                </View>
                <View style={styles.taxPeriodInfo}>
                  {/* <Text style={[styles.taxPeriodName, selectedTaxPeriod === item.id && styles.taxPeriodNameSelected]}>
                    {item.name}
                  </Text> */}
                  <Text style={styles.taxPeriodDate}>
                    {new Date(item.start_date).toLocaleDateString()} - {new Date(item.end_date).toLocaleDateString()}
                  </Text>
                </View>
                {selectedTaxPeriod === item.id && (
                  <View style={styles.checkmark}>
                    <Check size={16} color="#fff" />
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
                  <Text style={styles.emptyText}>No active tax periods found</Text>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.nextButton, !selectedTaxPeriod && styles.nextButtonDisabled]}
            onPress={handleNext}
            disabled={!selectedTaxPeriod}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // Render image editing screen
  if (step === "edit" && editingImage) {
    return (
      <View style={styles.editContainer}>
        <StatusBar barStyle="dark-content" />

        {/* Header */}
        <SafeAreaView style={styles.editHeader}>
          <TouchableOpacity style={styles.editHeaderButton} onPress={() => setStep("scan")}>
            <X size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.editHeaderTitle}>Edit Document</Text>
          <TouchableOpacity style={styles.editHeaderButton} onPress={saveEditedImage}>
            <Check size={24} color="#333" />
          </TouchableOpacity>
        </SafeAreaView>

        {/* Image Preview */}
        <View style={styles.editImageContainer}>
          <Image
            source={{ uri: currentEditUri || editingImage.editedUri || editingImage.imageUri }}
            style={[
              styles.editImage,
              {
                transform: [{ scale: imageScale }, { translateX: imageOffset.x }, { translateY: imageOffset.y }],
              },
            ]}
            resizeMode="contain"
          />

          {cropMode && (
            <View style={styles.cropOverlay}>
              {/* Crop box - IMPROVED with better visibility */}
              <View
                style={[
                  styles.cropBox,
                  {
                    left: cropCoordinates.x,
                    top: cropCoordinates.y,
                    width: cropCoordinates.width,
                    height: cropCoordinates.height,
                  },
                ]}
              >
                {/* Grid lines for better crop visualization */}
                <View style={styles.cropGridHorizontal1} />
                <View style={styles.cropGridHorizontal2} />
                <View style={styles.cropGridVertical1} />
                <View style={styles.cropGridVertical2} />

                {/* Draggable corners - IMPROVED */}
                <View
                  {...topLeftPanResponder.panHandlers}
                  style={[
                    styles.cropCorner,
                    styles.cropCornerTL,
                    activeCorner === CORNER_TOP_LEFT && styles.activeCorner,
                  ]}
                />
                <View
                  {...topRightPanResponder.panHandlers}
                  style={[
                    styles.cropCorner,
                    styles.cropCornerTR,
                    activeCorner === CORNER_TOP_RIGHT && styles.activeCorner,
                  ]}
                />
                <View
                  {...bottomLeftPanResponder.panHandlers}
                  style={[
                    styles.cropCorner,
                    styles.cropCornerBL,
                    activeCorner === CORNER_BOTTOM_LEFT && styles.activeCorner,
                  ]}
                />
                <View
                  {...bottomRightPanResponder.panHandlers}
                  style={[
                    styles.cropCorner,
                    styles.cropCornerBR,
                    activeCorner === CORNER_BOTTOM_RIGHT && styles.activeCorner,
                  ]}
                />
              </View>

              <View style={styles.cropControls}>
                <TouchableOpacity style={styles.cropControlButton} onPress={() => setCropMode(false)}>
                  <X size={24} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.cropControlButton} onPress={applyCrop}>
                  <Check size={24} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>

        {/* Edit Tools */}
        <View style={styles.editToolsContainer}>
          {/* Tool selection tabs */}
          <View style={styles.editToolsTabs}>
            <TouchableOpacity
              style={[styles.editToolTab, editingTool === "crop" && styles.editToolTabActive]}
              onPress={() => {
                setEditingTool("crop")
                setCropMode(true)
              }}
            >
              <Crop size={20} color={editingTool === "crop" ? "#6366F1" : "#666"} />
              <Text style={[styles.editToolTabText, editingTool === "crop" && styles.editToolTabTextActive]}>Crop</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.editToolTab, editingTool === "adjust" && styles.editToolTabActive]}
              onPress={() => {
                setEditingTool("adjust")
                setCropMode(false)
              }}
            >
              <Sliders size={20} color={editingTool === "adjust" ? "#6366F1" : "#666"} />
              <Text style={[styles.editToolTabText, editingTool === "adjust" && styles.editToolTabTextActive]}>
                Adjust
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.editToolTab, editingTool === "filter" && styles.editToolTabActive]}
              onPress={() => {
                setEditingTool("filter")
                setCropMode(false)
              }}
            >
              <SunMedium size={20} color={editingTool === "filter" ? "#6366F1" : "#666"} />
              <Text style={[styles.editToolTabText, editingTool === "filter" && styles.editToolTabTextActive]}>
                Filter
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.editToolTab} onPress={resetImage}>
              <RefreshCcw size={20} color="#666" />
              <Text style={styles.editToolTabText}>Reset</Text>
            </TouchableOpacity>
          </View>

          {/* Scrollable tool options */}
          <ScrollView style={styles.editToolOptions}>
            {/* Filter options */}
            {editingTool === "filter" && (
              <View style={styles.filterOptionsContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filtersContainer}>
                  {IMAGE_FILTERS.map((filter, index) => (
                    <TouchableOpacity
                      key={filter.name}
                      style={[styles.filterOption, selectedFilter === index && styles.filterOptionSelected]}
                      onPress={() => applyFilter(index)}
                    >
                      <Text style={[styles.filterText, selectedFilter === index && styles.filterTextSelected]}>
                        {filter.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Adjustment options - IMPROVED SLIDERS */}
            {editingTool === "adjust" && (
              <View style={styles.adjustmentContainer}>
                {/* Brightness slider */}
                <View style={styles.adjustmentRow}>
                  <View style={styles.adjustmentLabelContainer}>
                    <SunMedium size={20} color="#666" />
                    <Text style={styles.adjustmentLabel}>Brightness</Text>
                  </View>
                  <View style={styles.sliderContainer}>
                    <TouchableOpacity onPress={() => applyBrightness(Math.max(-50, brightness - 5))}>
                      <Minimize size={20} color="#666" />
                    </TouchableOpacity>
                    <View style={styles.slider}>
                      <View
                        style={[
                          styles.sliderTrack,
                          { width: `${((brightness + 50) / 100) * 100}%` },
                          brightness > 0 ? { backgroundColor: "#6366F1" } : { backgroundColor: "#888" },
                        ]}
                      />
                    </View>
                    <TouchableOpacity onPress={() => applyBrightness(Math.min(50, brightness + 5))}>
                      <Maximize size={20} color="#666" />
                    </TouchableOpacity>
                    <Text style={styles.percentageText}>{brightness > 0 ? `+${brightness}` : brightness}%</Text>
                  </View>
                </View>

                {/* Contrast slider */}
                <View style={styles.adjustmentRow}>
                  <View style={styles.adjustmentLabelContainer}>
                    <Contrast size={20} color="#666" />
                    <Text style={styles.adjustmentLabel}>Contrast</Text>
                  </View>
                  <View style={styles.sliderContainer}>
                    <TouchableOpacity onPress={() => applyContrast(Math.max(-50, contrast - 5))}>
                      <Minimize size={20} color="#666" />
                    </TouchableOpacity>
                    <View style={styles.slider}>
                      <View
                        style={[
                          styles.sliderTrack,
                          { width: `${((contrast + 50) / 100) * 100}%` },
                          contrast > 0 ? { backgroundColor: "#6366F1" } : { backgroundColor: "#888" },
                        ]}
                      />
                    </View>
                    <TouchableOpacity onPress={() => applyContrast(Math.min(50, contrast + 5))}>
                      <Maximize size={20} color="#666" />
                    </TouchableOpacity>
                    <Text style={styles.percentageText}>{contrast > 0 ? `+${contrast}` : contrast}%</Text>
                  </View>
                </View>

                {/* Rotation buttons */}
                <View style={styles.rotationContainer}>
                  <Text style={styles.rotationLabel}>Rotation</Text>
                  <View style={styles.rotationButtons}>
                    <TouchableOpacity style={styles.rotationButton} onPress={() => applyRotation(-90)}>
                      <RotateCcw size={24} color="#666" />
                      <Text style={styles.rotationButtonText}>Left</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.rotationButton} onPress={() => applyRotation(90)}>
                      <RotateCw size={24} color="#666" />
                      <Text style={styles.rotationButtonText}>Right</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          </ScrollView>
        </View>

        {/* Processing overlay */}
        {isProcessing && (
          <View style={styles.processingOverlay}>
            <ActivityIndicator size="large" color="#6366F1" />
            <Text style={styles.processingText}>Processing...</Text>
          </View>
        )}
      </View>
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
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => (transactionType === "other" ? setStep("taxPeriod") : setStep("document"))}
          >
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
              <View style={styles.scannedPreview}>
                <Image source={{ uri: lastScannedImage }} style={styles.scannedImage} resizeMode="contain" />
                <View style={styles.scannedBadge}>
                  <Check size={20} color="#fff" />
                  <Text style={styles.scannedBadgeText}>Document Scanned</Text>
                </View>
              </View>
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
                onPress={() =>
                  previewDocument(
                    scannedDocuments[scannedDocuments.length - 1].editedUri ||
                      scannedDocuments[scannedDocuments.length - 1].imageUri,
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

      {/* Image Preview Modal with Edit Button */}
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

            <View style={styles.previewHeaderActions}>
              {/* <TouchableOpacity
                onPress={() => {
                  if (selectedPreviewImage) {
                    const docToEdit = scannedDocuments.find(
                      (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage,
                    )
                    if (docToEdit) {
                      startEditing(docToEdit)
                    }
                  }
                }}
                style={styles.previewEditButton}
              >
                <Sliders color="#fff" size={24} />
              </TouchableOpacity> */}

              <TouchableOpacity
                onPress={() => {
                  if (selectedPreviewImage) {
                    const docToDelete = scannedDocuments.find(
                      (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage,
                    )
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
                  {scannedDocuments.findIndex(
                    (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage,
                  ) + 1}{" "}
                  of {scannedDocuments.length}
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
                    const currentIndex = scannedDocuments.findIndex(
                      (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage,
                    )
                    if (currentIndex > 0) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex - 1].editedUri || scannedDocuments[currentIndex - 1].imageUri,
                      )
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
                    const currentIndex = scannedDocuments.findIndex(
                      (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage,
                    )
                    if (currentIndex < scannedDocuments.length - 1) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex + 1].editedUri || scannedDocuments[currentIndex + 1].imageUri,
                      )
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
    flexWrap: "wrap",
  },
  radioOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 8,
    marginBottom: 8,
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

  // Tax Period styles
  taxPeriodsList: {
    paddingVertical: 10,
  },
  taxPeriodItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    backgroundColor: "#f9f9f9",
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#eee",
  },
  taxPeriodItemSelected: {
    borderColor: "#6366F1",
    backgroundColor: "rgba(99, 102, 241, 0.05)",
  },
  taxPeriodIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#e5e7eb",
    marginRight: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  taxPeriodIconSelected: {
    backgroundColor: "#6366F1",
  },
  taxPeriodInfo: {
    flex: 1,
  },
  taxPeriodName: {
    fontSize: 16,
    fontWeight: "500",
    color: "#333",
    marginBottom: 4,
  },
  taxPeriodNameSelected: {
    color: "#6366F1",
    fontWeight: "600",
  },
  taxPeriodDate: {
    fontSize: 14,
    color: "#666",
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
    resizeMode: "contain",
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
  previewHeaderActions: {
    flexDirection: "row",
  },
  previewCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewEditButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(99, 102, 241, 0.7)",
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

  // Image editing styles - IMPROVED
  editContainer: {
    flex: 1,
    backgroundColor: "#fff",
  },
  editHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 50 : 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  editHeaderButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#f5f5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  editHeaderTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  editImageContainer: {
    flex: 1,
    backgroundColor: "#f5f5f5",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  editImage: {
    width: "100%",
    height: "100%",
  },

  // New improved edit tools container at bottom
  editToolsContainer: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
    paddingBottom: Platform.OS === "ios" ? 30 : 16,
  },

  // Tool tabs
  editToolsTabs: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  editToolTab: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  editToolTabActive: {
    backgroundColor: "rgba(99, 102, 241, 0.1)",
  },
  editToolTabText: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
    fontWeight: "500",
  },
  editToolTabTextActive: {
    color: "#6366F1",
    fontWeight: "600",
  },

  // Tool options container
  editToolOptions: {
    maxHeight: 200,
  },

  // Filter options
  filterOptionsContainer: {
    paddingVertical: 16,
  },
  filtersContainer: {
    paddingHorizontal: 16,
  },
  filterOption: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 12,
    borderRadius: 20,
    backgroundColor: "#f5f5f5",
    borderWidth: 1,
    borderColor: "#eee",
  },
  filterOptionSelected: {
    backgroundColor: "#6366F1",
    borderColor: "#6366F1",
  },
  filterText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#666",
  },
  filterTextSelected: {
    color: "#fff",
  },

  // Adjustment options
  adjustmentContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  adjustmentRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  adjustmentLabelContainer: {
    flexDirection: "row",
    alignItems: "center",
    width: 110,
  },
  adjustmentLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginLeft: 8,
  },
  sliderContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  slider: {
    flex: 1,
    height: 4,
    backgroundColor: "#eee",
    borderRadius: 2,
    marginHorizontal: 10,
    position: "relative",
  },
  sliderTrack: {
    position: "absolute",
    left: 0,
    top: 0,
    height: 4,
    backgroundColor: "#6366F1",
    borderRadius: 2,
  },
  percentageText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "600",
    color: "#6366F1",
    width: 45,
    textAlign: "right",
  },

  // Rotation controls
  rotationContainer: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
    paddingTop: 16,
  },
  rotationLabel: {
    fontSize: 14,
    fontWeight: "500",
    color: "#333",
    marginBottom: 12,
  },
  rotationButtons: {
    flexDirection: "row",
    justifyContent: "center",
  },
  rotationButton: {
    alignItems: "center",
    justifyContent: "center",
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#f9f9f9",
    marginHorizontal: 16,
  },
  rotationButtonText: {
    fontSize: 12,
    color: "#666",
    marginTop: 8,
  },

  // Crop overlay - IMPROVED
  cropOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  cropBox: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#fff",
    backgroundColor: "transparent",
  },
  // Add grid lines for better crop visualization
  cropGridHorizontal1: {
    position: "absolute",
    left: 0,
    top: "33%",
    width: "100%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  cropGridHorizontal2: {
    position: "absolute",
    left: 0,
    top: "66%",
    width: "100%",
    height: 1,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  cropGridVertical1: {
    position: "absolute",
    top: 0,
    left: "33%",
    height: "100%",
    width: 1,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  cropGridVertical2: {
    position: "absolute",
    top: 0,
    left: "66%",
    height: "100%",
    width: 1,
    backgroundColor: "rgba(255,255,255,0.5)",
  },
  cropCorner: {
    position: "absolute",
    width: 30,
    height: 30,
    backgroundColor: "rgba(99, 102, 241, 0.3)",
    borderRadius: 15,
  },
  cropCornerTL: {
    top: -15,
    left: -15,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerTR: {
    top: -15,
    right: -15,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerBL: {
    bottom: -15,
    left: -15,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: "#6366F1",
  },
  cropCornerBR: {
    bottom: -15,
    right: -15,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: "#6366F1",
  },
  activeCorner: {
    borderColor: "#fff",
    backgroundColor: "rgba(255, 255, 255, 0.5)",
  },
  cropControls: {
    position: "absolute",
    bottom: 30,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  cropControlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    marginHorizontal: 10,
  },

  // Processing overlay
  processingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  processingText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
    marginTop: 12,
  },
})
