"use client"

import { useEffect, useRef, useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  FlatList,
  Dimensions,
  Alert,
  SafeAreaView,
  Platform,
} from "react-native"
import { CameraView, useCameraPermissions, type CameraType } from "expo-camera"
import { useRouter } from "expo-router"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as ImageManipulator from "expo-image-manipulator"

const { width } = Dimensions.get("window")

// Simple document type
interface ScannedDocument {
  id: string
  imageUri: string
  extractedText: string
}

// Simple OCR function
const performOCR = async (imageUri: string): Promise<string> => {
  try {
    const apiUrl = "https://api.ocr.space/parse/image"
    const apiKey = "K82500629388957"

    const formData = new FormData()
    formData.append("apikey", apiKey)
    formData.append("language", "eng")
    formData.append("isOverlayRequired", "false")
    formData.append("file", {
      uri: imageUri,
      type: "image/jpeg",
      name: "image.jpg",
    } as any)

    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData,
      headers: {
        Accept: "application/json",
      },
    })

    const result = await response.json()
    if (result.IsErroredOnProcessing) {
      return `OCR Error: ${result.ErrorMessage?.join(", ") || "Unknown error"}`
    }

    return result.ParsedResults?.[0]?.ParsedText?.trim() || "No text detected"
  } catch (error: any) {
    console.error("OCR error:", error)
    return "Error processing text. Please try again."
  }
}

// Compress and convert image to base64
const prepareImageForPdf = async (uri: string): Promise<string> => {
  try {
    // First compress the image to reduce size and make it fit better on a page
    const manipResult = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1200 } }], // Slightly larger width for better quality
      { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
    )

    // Convert to base64
    const base64 = await FileSystem.readAsStringAsync(manipResult.uri, {
      encoding: FileSystem.EncodingType.Base64,
    })

    return base64
  } catch (error) {
    console.error("Error preparing image:", error)
    throw error
  }
}

export default function ScanScreen() {
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [cameraType, setCameraType] = useState<CameraType>("back")
  const [transactionType, setTransactionType] = useState<"Purchase" | "Sale">("Purchase")
  const [documentType, setDocumentType] = useState<string | null>(null)
  const [isScanning, setIsScanning] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>([])
  const cameraRef = useRef(null)

  // Reset everything when the component mounts
  useEffect(() => {
    resetScan()
  }, [])

  const resetScan = () => {
    setTransactionType("Purchase")
    setDocumentType(null)
    setIsScanning(false)
    setScannedDocuments([])
  }

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current) return

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
      })

      // Process the image
      await processImage(photo.uri)
    } catch (error) {
      console.error("Camera error:", error)
      Alert.alert("Error", "Failed to take picture. Please try again.")
    }
  }

  // Process the captured image with OCR
  const processImage = async (imageUri: string) => {
    try {
      setIsProcessing(true)

      // Perform OCR on the image
      const text = await performOCR(imageUri)

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: imageUri,
        extractedText: text,
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Save the text to a file
      if (documentType) {
        await saveTextToFile(text, documentType, newDocument.id)
      }
    } catch (error) {
      console.error("Processing error:", error)
      Alert.alert("Error", "Failed to process image. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Save text to a file
  const saveTextToFile = async (text: string, docType: string, id: string): Promise<void> => {
    try {
      // Create a filename
      const docTypeParts = docType.split(" - ")
      const docTypeFormatted = docTypeParts.join("_")
      const filename = `${docTypeFormatted}_${id}.txt`

      // Get the document directory
      const documentDir = FileSystem.documentDirectory
      if (!documentDir) {
        throw new Error("Document directory not available")
      }

      // Create the texts directory if it doesn't exist
      const textsDir = documentDir + "texts/"
      const dirInfo = await FileSystem.getInfoAsync(textsDir)

      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(textsDir)
      }

      // Write the text file
      const fileUri = textsDir + filename
      await FileSystem.writeAsStringAsync(fileUri, text)

      console.log("Text saved to:", fileUri)
    } catch (error) {
      console.error("Error saving text:", error)
    }
  }

  // Save all documents to a PDF
  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentType) {
      Alert.alert("Error", "No documents to save.")
      return
    }

    try {
      setIsSaving(true)

      // Create a timestamp for the filename
      const timestamp = Date.now()

      // Format document type for filename
      const docTypeParts = documentType.split(" - ")
      const docTypeFormatted = docTypeParts.join("_")

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = ""

      // Process each image
      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i]
          console.log(`Processing image ${i + 1}/${scannedDocuments.length}`)

          // Convert image to base64
          const base64Image = await prepareImageForPdf(doc.imageUri)
          console.log(`Image ${i + 1} converted to base64`)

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
            <title>Scanned Documents</title>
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

      console.log("Generating PDF...")

      // Generate the PDF
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      })

      console.log("PDF generated at:", uri)

      // Create the final filename
      const filename = `${docTypeFormatted}_${timestamp}.pdf`

      // Get the document directory
      const documentDir = FileSystem.documentDirectory
      if (!documentDir) {
        throw new Error("Document directory not available")
      }

      // Move the PDF to the document directory
      const newUri = documentDir + filename
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      })

      console.log("PDF saved to:", newUri)

      // Show success message
      Alert.alert("Success", `${scannedDocuments.length} document(s) saved successfully.`, [
        {
          text: "View Documents",
          onPress: () => router.push("/"),
        },
        {
          text: "Scan More",
          onPress: resetScan,
        },
      ])
    } catch (error) {
      console.error("Error saving PDF:", error)
      Alert.alert("Error", "Failed to save documents. Please try again.")
    } finally {
      setIsSaving(false)
    }
  }

  // Handle document type selection
  const handleSelectDocumentType = (type: string) => {
    setDocumentType(type)
    setIsScanning(true)
  }

  // Remove a document from the list
  const removeDocument = (id: string) => {
    setScannedDocuments((prev) => prev.filter((doc) => doc.id !== id))
  }

  // STEP 1: Document Type Selection Screen
  if (!documentType) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.title}>Select Document Type</Text>

          {/* Transaction Type Selection */}
          <View style={styles.radioContainer}>
            <TouchableOpacity
              style={[styles.radioOption, transactionType === "Purchase" && styles.radioSelected]}
              onPress={() => setTransactionType("Purchase")}
            >
              <View style={[styles.radioButton, transactionType === "Purchase" && styles.radioButtonSelected]}>
                {transactionType === "Purchase" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={styles.radioText}>Purchase</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.radioOption, transactionType === "Sale" && styles.radioSelected]}
              onPress={() => setTransactionType("Sale")}
            >
              <View style={[styles.radioButton, transactionType === "Sale" && styles.radioButtonSelected]}>
                {transactionType === "Sale" && <View style={styles.radioButtonInner} />}
              </View>
              <Text style={styles.radioText}>Sale</Text>
            </TouchableOpacity>
          </View>

          {/* Document Type Selection */}
          <View style={styles.documentTypesContainer}>
            {["Invoice", "Bill", "Other"].map((type) => (
              <TouchableOpacity
                key={`${transactionType}-${type}`}
                style={styles.documentTypeButton}
                onPress={() => handleSelectDocumentType(`${transactionType} - ${type}`)}
              >
                <Text style={styles.documentTypeText}>{type}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </SafeAreaView>
    )
  }

  // STEP 2: Camera Permission Check
  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.title}>Loading Camera...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.content}>
          <Text style={styles.title}>Camera Access Required</Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>Enable Camera</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // STEP 3: Document List Screen (if not scanning)
  if (!isScanning) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Scanned Documents</Text>
          <Text style={styles.subtitle}>{documentType}</Text>
        </View>

        {scannedDocuments.length > 0 ? (
          <FlatList
            data={scannedDocuments}
            keyExtractor={(item) => item.id}
            style={styles.documentsList}
            renderItem={({ item, index }) => (
              <View style={styles.documentItem}>
                <Image source={{ uri: item.imageUri }} style={styles.documentThumbnail} />
                <View style={styles.documentInfo}>
                  <Text style={styles.documentTitle}>Document {index + 1}</Text>
                </View>
                <TouchableOpacity style={styles.removeButton} onPress={() => removeDocument(item.id)}>
                  <Text style={styles.removeButtonText}>✕</Text>
                </TouchableOpacity>
              </View>
            )}
          />
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyStateText}>No documents scanned yet</Text>
          </View>
        )}

        <View style={styles.footer}>
          <TouchableOpacity style={styles.button} onPress={() => setIsScanning(true)}>
            <Text style={styles.buttonText}>{scannedDocuments.length > 0 ? "Scan More" : "Start Scanning"}</Text>
          </TouchableOpacity>

          {scannedDocuments.length > 0 && (
            <TouchableOpacity
              style={[styles.button, { backgroundColor: "#4CAF50" }]}
              onPress={saveDocumentsToPDF}
              disabled={isSaving}
            >
              <Text style={styles.buttonText}>{isSaving ? "Saving..." : "Save Documents"}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={[styles.button, { backgroundColor: "#f0f0f0" }]} onPress={resetScan}>
            <Text style={[styles.buttonText, { color: "#333" }]}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // STEP 4: Camera Screen
  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType}>
        <SafeAreaView style={styles.cameraControls}>
          <View style={styles.cameraHeader}>
            <TouchableOpacity style={styles.backButton} onPress={() => setIsScanning(false)}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>

            {scannedDocuments.length > 0 && (
              <View style={styles.documentCountBadge}>
                <Text style={styles.documentCountText}>{scannedDocuments.length}</Text>
              </View>
            )}
          </View>

          <View style={styles.scanFrame} />

          {/* Moved camera controls higher to avoid bottom navigation */}
          <View style={styles.cameraFooterAdjusted}>
            <TouchableOpacity
              style={styles.flipButton}
              onPress={() => setCameraType((prev) => (prev === "back" ? "front" : "back"))}
            >
              <Text style={styles.flipText}>Flip</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.captureButton} onPress={takePicture} disabled={isProcessing}>
              {isProcessing ? <ActivityIndicator size="large" color="#fff" /> : <View style={styles.captureInner} />}
            </TouchableOpacity>

            <TouchableOpacity style={styles.doneButton} onPress={() => setIsScanning(false)}>
              <Text style={styles.doneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </CameraView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
  },
  footer: {
    padding: 20,
    gap: 10,
    // Add extra padding at the bottom to avoid navigation bar
    paddingBottom: Platform.OS === "ios" ? 40 : 80,
  },
  // Radio button styles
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
  // Document type selection styles
  documentTypesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 10,
  },
  documentTypeButton: {
    backgroundColor: "#f0f0f0",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    margin: 6,
    minWidth: 100,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
  },
  documentTypeText: {
    color: "#333",
    fontSize: 16,
    fontWeight: "500",
  },
  button: {
    backgroundColor: "#007AFF",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "500",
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
  },
  cameraHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
   
  },
  cameraFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
   
  },
  // Adjusted camera footer to be higher up from the bottom
  cameraFooterAdjusted: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  scanFrame: {
    alignSelf: "center",
    width: width * 0.8,
    height: width * 1.1,
    borderWidth: 2,
    borderColor: "#fff",
    borderRadius: 12,
    backgroundColor: "transparent",
  },
  backButton: {
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
  },
  documentCountBadge: {
    backgroundColor: "#4CAF50",
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: "center",
    alignItems: "center",
  },
  documentCountText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  flipButton: {
    padding: 15,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
  },
  flipText: {
    color: "#fff",
    fontSize: 16,
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#fff",
  },
  doneButton: {
    padding: 15,
    backgroundColor: "rgba(76, 175, 80, 0.8)",
    borderRadius: 8,
  },
  doneText: {
    color: "#fff",
    fontSize: 16,
  },
  // Document list styles
  documentsList: {
    flex: 1,
    padding: 10,
  },
  documentItem: {
    flexDirection: "row",
    backgroundColor: "#f9f9f9",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#eee",
    alignItems: "center",
  },
  documentThumbnail: {
    width: 60,
    height: 80,
    borderRadius: 6,
    marginRight: 12,
  },
  documentInfo: {
    flex: 1,
  },
  documentTitle: {
    fontSize: 16,
    fontWeight: "500",
  },
  removeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#ff3b30",
    justifyContent: "center",
    alignItems: "center",
  },
  removeButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyStateText: {
    fontSize: 16,
    color: "#666",
  },
})
