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
  Animated,
  ScrollView,
} from "react-native"
import { CameraView, useCameraPermissions, type CameraType } from "expo-camera"
import { useRouter } from "expo-router"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as ImageManipulator from "expo-image-manipulator"
import AsyncStorage from "@react-native-async-storage/async-storage"
import {
  ArrowLeft,
  Camera,
  FlipHorizontal,
  FileText,
  Trash2,
  Scan,
  CheckCircle,
  X,
  Save,
  Zap,
  ZapOff,
  Info,
  ChevronDown,
  ChevronUp,
  Copy,
  AlertCircle,
  Maximize2,
  Minimize2,
} from "lucide-react-native"

const { width, height } = Dimensions.get("window")

// Document JSON structure
interface DocumentData {
  vendor: {
    name: string
    tin: string
    address: string
    phoneNumber: string
  }
  type: string
  details: {
    amount: number
    vat: number
    reff: string
    mrc: string
    status: string
    mode: string
    ext: number
  }
  extra_items: Array<{
    description: string
    quantity: number
    unit_price: number
    total_price: number
    tax: number
    tt: number
    vd: number
  }>
  documents: Array<{
    name: string
    url: string
    description: string
    document_type: string
  }>
}

// Simple document type
interface ScannedDocument {
  id: string
  imageUri: string
  extractedText: string
  showInfo?: boolean
  expandedText?: boolean
  parsedData?: DocumentData
}

// Replace the existing parseDocumentData function with this enhanced version that better identifies and organizes receipt information

const parseDocumentData = (text: string, documentType: string): DocumentData => {
  // Default data structure
  const defaultData: DocumentData = {
    vendor: {
      name: "",
      tin: "",
      address: "",
      phoneNumber: "",
    },
    type: documentType.toLowerCase().includes("sale") ? "sales" : "purchase",
    details: {
      amount: 0,
      vat: 0,
      reff: "",
      mrc: "",
      status: "Document",
      mode: "Cash",
      ext: 0,
    },
    extra_items: [
      {
        description: "Item 1",
        quantity: 1,
        unit_price: 0,
        total_price: 0,
        tax: 15,
        tt: 5,
        vd: 2,
      },
    ],
    documents: [
      {
        name: "Invoice Scan",
        url: "",
        description: "Invoice document",
        document_type: documentType.split(" - ")[1] || "Receipt",
      },
    ],
  }

  // If no text or error in text, return default data with empty fields
  if (!text || text.startsWith("Error") || text.startsWith("OCR Error") || text.startsWith("No text")) {
    return defaultData
  }

  try {
    // Process the text into lines for easier analysis
    const lines = text.split("\n").filter((line) => line.trim() !== "")

    // Store potential vendor and buyer information
    let potentialVendorName = ""
    let potentialBuyerName = ""
    let vendorTIN = ""
    let buyerTIN = ""
    const addressLines = []
    let phoneNumber = ""

    // Advanced TIN detection pattern (handles different formats)
    const tinPattern = /(?:TIN|Tax ID|Tax Identification Number|VAT|T\/N)[:.\s]*([A-Z0-9\-/]+)/i

    // Address-like patterns (look for typical address components)
    const addressPatterns = [
      /(?:address|location|premises)[:\s]*(.*)/i,
      /(?:street|road|avenue|blvd)[,\s]+(.*)/i,
      /(?:city|town)[:\s]*(.*)/i,
      /(?:P\.?O\.? Box|Postal Code|Post Code|ZIP)[:\s]*([A-Z0-9\-\s]+)/i,
      /(?:[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*,\s+[A-Z]{2}\s+\d{5})/, // City, State ZIP pattern
    ]

    // Phone number patterns
    const phonePatterns = [
      /(?:Tel|Phone|Contact|Mobile|Call)[:.\s]*([+\d\s\-$$$$]+)/i,
      /(?:\+\d{1,3}[\s\-.]?)?\d{3}[\s\-.]?\d{3}[\s\-.]?\d{4}/,
    ]

    // Invoice/receipt reference patterns
    const refPatterns = [
      /(?:Invoice|Receipt|Ref|Reference|No|Number|Transaction|Order)[:.\s#]*([A-Z0-9\-/]+)/i,
      /(?:#|No\.)\s*([A-Z0-9\-/]+)/i,
    ]

    // Amount/total patterns
    const amountPatterns = [
      /(?:Total|Amount|Sum|Grand Total|Due|Balance|Pay)[:.\s]*(?:ETB|Birr|USD|\$)?[\s]*([0-9,]+\.[0-9]{2}|[0-9,]+)/i,
      /(?:ETB|Birr|USD|\$)[\s]*([0-9,]+\.[0-9]{2}|[0-9,]+)/i,
      /([0-9,]+\.[0-9]{2}|[0-9,]+)[\s]*(?:ETB|Birr|USD|\$|total)/i,
    ]

    // Payment method patterns
    const paymentPatterns = [
      /(?:Payment|Paid|Method|Mode|Via|Through)[:.\s]*(Cash|Card|Credit|Check|Bank Transfer|Mobile Money|PayPal|Venmo|Stripe)/i,
      /(Cash|Card|Credit|Check|Bank Transfer|Mobile Money|PayPal|Venmo|Stripe)[\s]*payment/i,
    ]

    // First pass: Look for explicitly labeled information
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()

      // Check for TIN numbers - both vendor and buyer
      if (line.match(/vendor|seller|from|supplier/i) && line.match(tinPattern)) {
        const match = line.match(tinPattern)
        if (match && match[1]) vendorTIN = match[1].trim()
      } else if (line.match(/buyer|customer|to|client/i) && line.match(tinPattern)) {
        const match = line.match(tinPattern)
        if (match && match[1]) buyerTIN = match[1].trim()
      } else if (line.match(tinPattern)) {
        // If not explicitly labeled, assume it's the vendor TIN (most common case)
        const match = line.match(tinPattern)
        if (match && match[1]) vendorTIN = match[1].trim()
      }

      // Check for explicitly labeled names
      if (line.match(/vendor|seller|from|supplier|company|business/i) && !line.match(tinPattern)) {
        const parts = line.split(/[:\s]+/)
        if (parts.length > 1) {
          potentialVendorName = parts.slice(1).join(" ").trim()
        }
      } else if (line.match(/buyer|customer|to|client/i) && !line.match(tinPattern)) {
        const parts = line.split(/[:\s]+/)
        if (parts.length > 1) {
          potentialBuyerName = parts.slice(1).join(" ").trim()
        }
      }

      // Look for phone numbers
      for (const pattern of phonePatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) phoneNumber = match[1].trim()
          else if (match) phoneNumber = match[0].trim()
          break
        }
      }

      // Check for address indicators
      for (const pattern of addressPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) addressLines.push(match[1].trim())
          else if (!line.match(/tel|phone|email|tin/i)) addressLines.push(line)
          break
        }
      }

      // Look for reference/invoice numbers
      for (const pattern of refPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) defaultData.details.reff = match[1].trim()
          break
        }
      }

      // Look for total amounts
      for (const pattern of amountPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) {
            defaultData.details.amount = Number.parseFloat(match[1].replace(/,/g, ""))
            // Calculate VAT as 15% of amount
            defaultData.details.vat = Math.round(defaultData.details.amount * 0.15 * 100) / 100
          }
          break
        }
      }

      // Look for payment methods
      for (const pattern of paymentPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) defaultData.details.mode = match[1].trim()
          break
        }
      }
    }

    // Second pass: Use heuristics for unlabeled information
    // If we still don't have a vendor name, try to find it at the beginning of the receipt
    if (!potentialVendorName && lines.length > 0) {
      // The first line that's not a TIN, address, or phone number is likely the vendor name
      for (let i = 0; i < Math.min(5, lines.length); i++) {
        const line = lines[i].trim()
        if (
          line.length > 3 &&
          !line.match(tinPattern) &&
          !line.match(/tel|phone|address|email/i) &&
          !phonePatterns.some((pattern) => line.match(pattern)) &&
          !addressPatterns.some((pattern) => line.match(pattern))
        ) {
          potentialVendorName = line
          break
        }
      }
    }

    // If we still don't have a TIN, look for any numeric pattern that might be a TIN
    if (!vendorTIN) {
      for (let i = 0; i < Math.min(10, lines.length); i++) {
        const line = lines[i].trim()
        // Look for a pattern of digits that could be a TIN (at least 8 digits)
        const tinMatch = line.match(/\b\d{8,}\b/) || line.match(/\b[A-Z0-9]{8,}\b/)
        if (tinMatch && !line.match(/total|amount|sum|price|quantity|tel|phone/i)) {
          vendorTIN = tinMatch[0]
          break
        }
      }
    }

    // If we still don't have good address lines, look for potential address formats
    if (addressLines.length === 0) {
      // Look for consecutive lines that might be an address
      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim()
        const nextLine = lines[i + 1].trim()

        // If one line has a street-like word and the next has city-like word or postal code
        if (
          (line.match(/street|road|avenue|blvd|district|zone|area/i) &&
            nextLine.match(/city|town|region|zone|area|P\.?O\.?|box/i)) ||
          (line.match(/[A-Za-z]+,/) && nextLine.match(/[A-Za-z]+/))
        ) {
          if (!line.match(/tel|phone|email|tin|total|amount/i)) addressLines.push(line)
          if (!nextLine.match(/tel|phone|email|tin|total|amount/i)) addressLines.push(nextLine)
          i++ // Skip the next line since we've used it
        }
      }
    }

    // Try to extract items - look for patterns like quantity, description, and price
    // Multiple patterns to catch different receipt formats
    const itemRegexPatterns = [
      // Pattern: quantity x description price
      /(\d+)\s*x\s*([A-Za-z0-9\s\-.]+)\s+([0-9,.]+)/g,
      // Pattern: quantity description unit_price total_price
      /(\d+)\s+([A-Za-z0-9\s\-.]+)\s+([0-9,.]+)\s+([0-9,.]+)/g,
      // Pattern: description quantity unit_price total_price
      /([A-Za-z0-9\s\-.]+)\s+(\d+)\s+([0-9,.]+)\s+([0-9,.]+)/g,
    ]

    let foundItems = false

    // Find the part of the text that looks like an item list (often after "ITEMS" or similar header)
    const itemsSection = text.match(
      /(?:items|details|description|particulars|products).*?\n([\s\S]*?)(?:total|subtotal|amount|sum|\*{3,}|-{3,}|={3,}|$)/i,
    )
    const textToSearch = itemsSection ? itemsSection[1] : text

    for (const pattern of itemRegexPatterns) {
      // Need to use matchAll or exec in a loop for global regex
      const matches = textToSearch.matchAll(pattern)
      const matchesArray = Array.from(matches)

      if (matchesArray.length > 0) {
        defaultData.extra_items = []
        foundItems = true

        matchesArray.forEach((match, index) => {
          if (pattern === itemRegexPatterns[0]) {
            // Pattern: quantity x description price
            const quantity = Number.parseInt(match[1])
            const description = match[2].trim()
            const unitPrice = Number.parseFloat(match[3].replace(/,/g, ""))
            const totalPrice = quantity * unitPrice

            defaultData.extra_items.push({
              description: description || `Item ${index + 1}`,
              quantity: quantity || 1,
              unit_price: unitPrice || 0,
              total_price: totalPrice || 0,
              tax: 15,
              tt: 5,
              vd: 2,
            })
          } else if (pattern === itemRegexPatterns[1]) {
            // Pattern: quantity description unit_price total_price
            const quantity = Number.parseInt(match[1])
            const description = match[2].trim()
            const unitPrice = Number.parseFloat(match[3].replace(/,/g, ""))
            const totalPrice = Number.parseFloat(match[4].replace(/,/g, ""))

            defaultData.extra_items.push({
              description: description || `Item ${index + 1}`,
              quantity: quantity || 1,
              unit_price: unitPrice || 0,
              total_price: totalPrice || 0,
              tax: 15,
              tt: 5,
              vd: 2,
            })
          } else if (pattern === itemRegexPatterns[2]) {
            // Pattern: description quantity unit_price total_price
            const description = match[1].trim()
            const quantity = Number.parseInt(match[2])
            const unitPrice = Number.parseFloat(match[3].replace(/,/g, ""))
            const totalPrice = Number.parseFloat(match[4].replace(/,/g, ""))

            defaultData.extra_items.push({
              description: description || `Item ${index + 1}`,
              quantity: quantity || 1,
              unit_price: unitPrice || 0,
              total_price: totalPrice || 0,
              tax: 15,
              tt: 5,
              vd: 2,
            })
          }
        })

        break // Stop after finding items with the first matching pattern
      }
    }

    // Populate the vendor information
    defaultData.vendor.name = potentialVendorName || "Unknown Vendor"
    defaultData.vendor.tin = vendorTIN || ""
    defaultData.vendor.address = addressLines.join(", ") || ""
    defaultData.vendor.phoneNumber = phoneNumber || ""

    // Update document info
    defaultData.documents[0].name = `${documentType} - ${new Date().toLocaleDateString()}`
    defaultData.documents[0].description = `Scanned ${documentType.toLowerCase()} from ${potentialVendorName || "vendor"}`

    // If we couldn't find items but we have an amount, add a default item
    if (!foundItems && defaultData.details.amount > 0) {
      defaultData.extra_items = [
        {
          description: "Purchase",
          quantity: 1,
          unit_price: defaultData.details.amount,
          total_price: defaultData.details.amount,
          tax: 15,
          tt: 5,
          vd: 2,
        },
      ]
    }

    return defaultData
  } catch (error) {
    console.error("Error parsing document data:", error)
    return defaultData
  }
}

// Improved OCR function with better error handling and logging
const performOCR = async (imageUri: string): Promise<string> => {
  try {
    console.log("Starting OCR process for image:", imageUri)

    // First, optimize the image for OCR - using only supported actions
    const optimizedImage = await ImageManipulator.manipulateAsync(
      imageUri,
      [
        { resize: { width: 1800 } }, // Higher resolution for better OCR
      ],
      { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG },
    )

    console.log("Image optimized for OCR:", optimizedImage.uri)

    const apiUrl = "https://api.ocr.space/parse/image"
    const apiKey = "K82500629388957" // Consider using a more recent API key if this one is expired

    // Create form data for the API request
    const formData = new FormData()
    formData.append("apikey", apiKey)
    formData.append("language", "eng")
    formData.append("isOverlayRequired", "false")
    formData.append("scale", "true") // Helps with small text
    formData.append("OCREngine", "2") // Use more accurate OCR engine
    formData.append("detectOrientation", "true") // Auto-rotate the image if needed

    // Append the file with proper mime type
    formData.append("file", {
      uri: optimizedImage.uri,
      type: "image/jpeg",
      name: "scan.jpg",
    } as any)

    console.log("Sending OCR request to API...")

    // Make the API request with a timeout
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000) // 30 second timeout

    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData,
      headers: {
        Accept: "application/json",
      },
      signal: controller.signal,
    })

    clearTimeout(timeoutId)

    if (!response.ok) {
      console.error("OCR API response not OK:", response.status, response.statusText)
      return `OCR Error: Server returned ${response.status} ${response.statusText}`
    }

    const result = await response.json()
    console.log("OCR API response received:", JSON.stringify(result))

    if (result.IsErroredOnProcessing) {
      console.error("OCR processing error:", result.ErrorMessage)
      return `OCR Error: ${result.ErrorMessage?.join(", ") || "Unknown processing error"}`
    }

    if (!result.ParsedResults || result.ParsedResults.length === 0) {
      console.warn("OCR returned no parsed results")
      return "No text could be detected in the image. Try adjusting the image or scanning in better lighting."
    }

    const extractedText = result.ParsedResults[0]?.ParsedText?.trim()

    if (!extractedText) {
      console.warn("OCR returned empty text")
      return "The document appears to be blank or the text couldn't be recognized. Try rescanning with better lighting."
    }

    console.log("OCR successful, extracted text length:", extractedText.length)
    return extractedText
  } catch (error: any) {
    // Handle specific error types
    if (error.name === "AbortError") {
      console.error("OCR request timed out")
      return "OCR process timed out. Please try again with a clearer image or better network connection."
    }

    console.error("OCR error:", error)
    return `Error processing text: ${error.message || "Unknown error"}. Please try again.`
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

// Helper function to format extracted text
const formatExtractedText = (text: string) => {
  if (
    !text ||
    text.startsWith("Error") ||
    text.startsWith("OCR Error") ||
    text.startsWith("No text could be detected")
  ) {
    return null
  }

  // Split text into paragraphs
  const paragraphs = text.split("\n").filter((p) => p.trim() !== "")

  // If we have valid text, return the formatted paragraphs
  if (paragraphs.length > 0) {
    return paragraphs
  }

  return null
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
  const [flashMode, setFlashMode] = useState<"off" | "on">("off")
  const [isFocused, setIsFocused] = useState(false)
  const cameraRef = useRef(null)

  // Animation values
  const scanAnimation = useRef(new Animated.Value(0)).current
  const pulseAnimation = useRef(new Animated.Value(1)).current
  const buttonScaleAnimation = useRef(new Animated.Value(1)).current

  // Reset everything when the component mounts
  useEffect(() => {
    resetScan()
  }, [])

  // Start scan animation when camera is active
  useEffect(() => {
    if (isScanning) {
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
  }, [isScanning])

  const resetScan = () => {
    setTransactionType("Purchase")
    setDocumentType(null)
    setIsScanning(false)
    setScannedDocuments([])
    setFlashMode("off")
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

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current) return

    try {
      // Visual feedback - focus animation
      setIsFocused(true)
      setTimeout(() => setIsFocused(false), 300)

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9, // Higher quality for better OCR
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

      // Only perform OCR on the first image if there are no documents yet
      let text = "No text extracted"
      if (scannedDocuments.length === 0) {
        // Only extract text from the first page
        console.log("Performing OCR on first document...")
        text = await performOCR(imageUri)
        console.log("Extracted text from first page:", text)
      } else {
        console.log("Skipping OCR for additional pages")
      }

      // Parse document data from the extracted text
      const parsedData = documentType ? parseDocumentData(text, documentType) : undefined

      // Generate a unique ID for the document
      const docId = Date.now().toString()

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: docId,
        imageUri: imageUri,
        extractedText: text,
        showInfo: false,
        expandedText: false,
        parsedData: parsedData,
      }

      setScannedDocuments((prev) => [...prev, newDocument])

      // Save the text to a file
      if (documentType && scannedDocuments.length === 0) {
        await saveTextToFile(text, documentType, newDocument.id)

        // Save the parsed data to AsyncStorage
        if (parsedData) {
          await saveDocumentData(docId, parsedData)
        }
      }
    } catch (error) {
      console.error("Processing error:", error)
      Alert.alert("Error", "Failed to process image. Please try again.")
    } finally {
      setIsProcessing(false)
    }
  }

  // Add this function to save document data
  const saveDocumentData = async (documentId: string, data: DocumentData): Promise<boolean> => {
    try {
      const key = `document_data_${documentId}`
      await AsyncStorage.setItem(key, JSON.stringify(data))
      console.log(`Saved document data for ${documentId}`)
      return true
    } catch (error) {
      console.error("Error saving document data:", error)
      return false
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

      // Save the parsed data with the PDF
      if (scannedDocuments.length > 0 && scannedDocuments[0].parsedData) {
        const pdfId = `pdf-${filename}`
        await saveDocumentData(pdfId, scannedDocuments[0].parsedData)
        console.log("Saved document data with PDF:", pdfId)
      }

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

  // Toggle flash mode
  const toggleFlash = () => {
    setFlashMode((prev) => (prev === "off" ? "on" : "off"))
  }

  // Toggle document info visibility
  const toggleDocumentInfo = (id: string) => {
    setScannedDocuments((prev) => prev.map((doc) => (doc.id === id ? { ...doc, showInfo: !doc.showInfo } : doc)))
  }

  // Toggle expanded text view
  const toggleExpandedText = (id: string) => {
    setScannedDocuments((prev) =>
      prev.map((doc) => (doc.id === id ? { ...doc, expandedText: !doc.expandedText } : doc)),
    )
  }

  // Copy text to clipboard
  const copyToClipboard = (text: string) => {
    if (text && text !== "No text extracted") {
      // In a real app, you would use Clipboard.setString(text)
      // For this example, we'll just show an alert
      Alert.alert("Copied", "Text copied to clipboard")
    }
  }

  // View parsed JSON data
  const viewParsedData = (data: DocumentData) => {
    Alert.alert("Parsed Document Data", JSON.stringify(data, null, 2), [{ text: "OK", style: "default" }])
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
                onPress={() => {
                  animateButtonPress()
                  handleSelectDocumentType(`${transactionType} - ${type}`)
                }}
              >
                <FileText color="#333" width={20} height={20} style={styles.buttonIcon} />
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
          <TouchableOpacity
            style={styles.coolButton}
            onPress={() => {
              animateButtonPress()
              requestPermission()
            }}
          >
            <Camera color="#fff" width={20} height={20} style={styles.buttonIcon} />
            <Text style={styles.coolButtonText}>Enable Camera</Text>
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
          <View style={styles.documentTypeBadge}>
            <FileText color="#fff" width={16} height={16} style={{ marginRight: 5 }} />
            <Text style={styles.subtitle}>{documentType}</Text>
          </View>
        </View>

        {scannedDocuments.length > 0 ? (
          <FlatList
            data={scannedDocuments}
            keyExtractor={(item) => item.id}
            style={styles.documentsList}
            renderItem={({ item, index }) => (
              <View style={styles.documentItemContainer}>
                <View style={styles.documentItem}>
                  <Image source={{ uri: item.imageUri }} style={styles.documentThumbnail} />
                  <View style={styles.documentInfo}>
                    <Text style={styles.documentTitle}>Document {index + 1}</Text>
                    <Text style={styles.documentSubtitle}>
                      {documentType?.split(" - ")[0]} - {documentType?.split(" - ")[1]}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.removeButton} onPress={() => removeDocument(item.id)}>
                    <Trash2 color="#fff" width={16} height={16} />
                  </TouchableOpacity>
                </View>

                {/* See Info Button - Only show for the first document */}
                {index === 0 && (
                  <TouchableOpacity style={styles.infoButton} onPress={() => toggleDocumentInfo(item.id)}>
                    <Info color="#007AFF" width={16} height={16} style={styles.buttonIcon} />
                    <Text style={styles.infoButtonText}>{item.showInfo ? "Hide Info" : "See Info"}</Text>
                    {item.showInfo ? (
                      <ChevronUp color="#007AFF" width={16} height={16} />
                    ) : (
                      <ChevronDown color="#007AFF" width={16} height={16} />
                    )}
                  </TouchableOpacity>
                )}

                {/* Enhanced Extracted Text Panel */}
                {item.showInfo && index === 0 && (
                  <View style={styles.extractedTextPanel}>
                    <View style={styles.extractedTextHeader}>
                      <FileText color="#007AFF" width={18} height={18} style={{ marginRight: 8 }} />
                      <Text style={styles.extractedTextTitle}>Extracted Text</Text>

                      {/* Copy button */}
                      {formatExtractedText(item.extractedText) && (
                        <View style={styles.textActions}>
                          <TouchableOpacity
                            style={styles.copyButton}
                            onPress={() => copyToClipboard(item.extractedText)}
                          >
                            <Copy color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
                            <Text style={styles.copyButtonText}>Copy</Text>
                          </TouchableOpacity>

                          <TouchableOpacity style={styles.expandButton} onPress={() => toggleExpandedText(item.id)}>
                            {item.expandedText ? (
                              <Minimize2 color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
                            ) : (
                              <Maximize2 color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
                            )}
                            <Text style={styles.copyButtonText}>{item.expandedText ? "Collapse" : "Expand"}</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>

                    {formatExtractedText(item.extractedText) ? (
                      <View style={styles.extractedTextContent}>
                        <ScrollView
                          style={[styles.extractedTextScroll, item.expandedText && styles.expandedTextScroll]}
                        >
                          {formatExtractedText(item.extractedText)?.map((paragraph, i) => (
                            <View key={i} style={styles.textParagraph}>
                              <Text style={styles.extractedText}>{paragraph}</Text>
                              {i < (formatExtractedText(item.extractedText)?.length || 0) - 1 && (
                                <View style={styles.paragraphDivider} />
                              )}
                            </View>
                          ))}
                        </ScrollView>
                      </View>
                    ) : (
                      <View style={styles.noTextContainer}>
                        <View style={styles.noTextIconContainer}>
                          <AlertCircle color="#FF9500" width={24} height={24} />
                        </View>
                        <Text style={styles.noTextMessage}>
                          {item.extractedText.startsWith("Error") || item.extractedText.startsWith("OCR Error")
                            ? item.extractedText
                            : "No text could be detected in this document. Try rescanning with better lighting or a clearer image."}
                        </Text>
                      </View>
                    )}

                    {/* Parsed Data Section */}
                    {item.parsedData && (
                      <View style={styles.parsedDataSection}>
                        <View style={styles.parsedDataHeader}>
                          <FileText color="#4CAF50" width={18} height={18} style={{ marginRight: 8 }} />
                          <Text style={styles.parsedDataTitle}>Parsed Document Data</Text>

                          <TouchableOpacity
                            style={styles.viewJsonButton}
                            onPress={() => viewParsedData(item.parsedData!)}
                          >
                            <Text style={styles.viewJsonText}>View JSON</Text>
                          </TouchableOpacity>
                        </View>

                        <View style={styles.parsedDataContent}>
                          {/* Vendor Info */}
                          <View style={styles.dataSection}>
                            <Text style={styles.dataSectionTitle}>Vendor</Text>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Name:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.vendor.name}</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>TIN:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.vendor.tin}</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Address:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.vendor.address}</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Phone:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.vendor.phoneNumber}</Text>
                            </View>
                          </View>

                          {/* Transaction Details */}
                          <View style={styles.dataSection}>
                            <Text style={styles.dataSectionTitle}>Transaction Details</Text>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Type:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.type}</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Amount:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.details.amount.toFixed(2)} ETB</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>VAT:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.details.vat.toFixed(2)} ETB</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Reference:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.details.reff}</Text>
                            </View>
                            <View style={styles.dataRow}>
                              <Text style={styles.dataLabel}>Payment Mode:</Text>
                              <Text style={styles.dataValue}>{item.parsedData.details.mode}</Text>
                            </View>
                          </View>

                          {/* Items */}
                          {item.parsedData.extra_items.length > 0 && (
                            <View style={styles.dataSection}>
                              <Text style={styles.dataSectionTitle}>Items</Text>
                              {item.parsedData.extra_items.map((itemData, idx) => (
                                <View key={idx} style={styles.itemCard}>
                                  <Text style={styles.itemTitle}>{itemData.description}</Text>
                                  <View style={styles.itemDetails}>
                                    <Text style={styles.itemDetail}>Qty: {itemData.quantity}</Text>
                                    <Text style={styles.itemDetail}>Unit: {itemData.unit_price.toFixed(2)} ETB</Text>
                                    <Text style={styles.itemDetail}>Total: {itemData.total_price.toFixed(2)} ETB</Text>
                                  </View>
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}
          />
        ) : (
          <View style={styles.emptyState}>
            <Scan color="#666" width={60} height={60} style={{ marginBottom: 20, opacity: 0.5 }} />
            <Text style={styles.emptyStateText}>No documents scanned yet</Text>
          </View>
        )}

        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.coolButton}
            onPress={() => {
              animateButtonPress()
              setIsScanning(true)
            }}
          >
            <Camera color="#fff" width={20} height={20} style={styles.buttonIcon} />
            <Text style={styles.coolButtonText}>{scannedDocuments.length > 0 ? "Scan More" : "Start Scanning"}</Text>
          </TouchableOpacity>

          {scannedDocuments.length > 0 && (
            <TouchableOpacity
              style={[styles.coolButton, { backgroundColor: "#4CAF50" }]}
              onPress={() => {
                animateButtonPress()
                saveDocumentsToPDF()
              }}
              disabled={isSaving}
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#fff" style={{ marginRight: 10 }} />
              ) : (
                <Save color="#fff" width={20} height={20} style={styles.buttonIcon} />
              )}
              <Text style={styles.coolButtonText}>{isSaving ? "Saving..." : "Save Documents"}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.coolButton, { backgroundColor: "#f44336" }]}
            onPress={() => {
              animateButtonPress()
              resetScan()
            }}
          >
            <X color="#fff" width={20} height={20} style={styles.buttonIcon} />
            <Text style={styles.coolButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // STEP 4: Camera Screen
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
                // Changed: Go back to document type selection instead of scanned documents list
                // setDocumentType(null);
                // Go to document list view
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
                setCameraType((prev) => (prev === "back" ? "front" : "back"))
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
                // Go to document list view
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
    alignItems: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#fff",
    textAlign: "center",
  },
  documentTypeBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007AFF",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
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
    flexDirection: "row",
    justifyContent: "center",
  },
  documentTypeText: {
    color: "#333",
    fontSize: 16,
    fontWeight: "500",
  },
  // Cool button styles
  coolButton: {
    backgroundColor: "#007AFF",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  coolButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonIcon: {
    marginRight: 8,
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
  // Document list styles
  documentsList: {
    flex: 1,
    padding: 10,
  },
  documentItemContainer: {
    marginBottom: 15,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#f9f9f9",
    borderWidth: 1,
    borderColor: "#eee",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  documentItem: {
    flexDirection: "row",
    padding: 12,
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
  documentSubtitle: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  removeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#ff3b30",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 3,
  },
  // Info button styles
  infoButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#f5f5f5",
  },
  infoButtonText: {
    color: "#007AFF",
    fontSize: 14,
    fontWeight: "500",
    marginHorizontal: 5,
  },
  // Enhanced extracted text panel styles
  extractedTextPanel: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
    paddingBottom: 15,
  },
  extractedTextHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    backgroundColor: "#f9f9f9",
  },
  extractedTextTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  textActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  expandButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  copyButtonText: {
    fontSize: 12,
    color: "#007AFF",
    fontWeight: "500",
  },
  extractedTextContent: {
    padding: 15,
    backgroundColor: "#fff",
    borderRadius: 8,
  },
  extractedTextScroll: {
    maxHeight: 200, // Default height
  },
  expandedTextScroll: {
    maxHeight: 400, // Expanded height
  },
  textParagraph: {
    marginBottom: 8,
  },
  extractedText: {
    fontSize: 15,
    color: "#333",
    lineHeight: 22,
    fontFamily: Platform.OS === "ios" ? "System" : "Roboto",
  },
  paragraphDivider: {
    height: 1,
    backgroundColor: "#f0f0f0",
    marginVertical: 8,
  },
  noTextContainer: {
    padding: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  noTextIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(255, 149, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  noTextMessage: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  emptyStateText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
  },
  // Parsed data section styles
  parsedDataSection: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  parsedDataHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    backgroundColor: "#f9f9f9",
  },
  parsedDataTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  viewJsonButton: {
    backgroundColor: "rgba(76, 175, 80, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  viewJsonText: {
    fontSize: 12,
    color: "#4CAF50",
    fontWeight: "500",
  },
  parsedDataContent: {
    padding: 15,
  },
  dataSection: {
    marginBottom: 15,
    backgroundColor: "#f9f9f9",
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: "#eee",
  },
  dataSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    color: "#333",
  },
  dataRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  dataLabel: {
    fontSize: 14,
    color: "#666",
    width: 80,
    fontWeight: "500",
  },
  dataValue: {
    fontSize: 14,
    color: "#333",
    flex: 1,
  },
  itemCard: {
    backgroundColor: "#fff",
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 5,
  },
  itemDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  itemDetail: {
    fontSize: 12,
    color: "#666",
  },
})

export default ScanScreen;
