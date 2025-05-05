"use client"

import { useState, useEffect } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
  TextInput,
  KeyboardAvoidingView,
} from "react-native"
import { FileText, Copy, Check, Save, Send, Edit2, X } from "lucide-react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"

// Define the document data structure
export interface DocumentData {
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

// Initial empty document data
const emptyDocumentData: DocumentData = {
  vendor: {
    name: "",
    tin: "",
    address: "",
    phoneNumber: "",
  },
  type: "sales",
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
      description: "",
      quantity: 0,
      unit_price: 0,
      total_price: 0,
      tax: 0,
      tt: 0,
      vd: 0,
    },
  ],
  documents: [
    {
      name: "",
      url: "",
      description: "",
      document_type: "",
    },
  ],
}

// Replace the existing extractDocumentData function with this enhanced version to better detect and organize receipt information

const extractDocumentData = (extractedText: string, documentType: string, transactionType: string): DocumentData => {
  // If no text was extracted, return empty data
  if (
    !extractedText ||
    extractedText.startsWith("Error") ||
    extractedText.startsWith("OCR Error") ||
    extractedText.startsWith("No text")
  ) {
    return {
      ...emptyDocumentData,
      type: transactionType.toLowerCase().includes("sale") ? "sales" : "purchase",
      documents: [
        {
          ...emptyDocumentData.documents[0],
          document_type: documentType,
        },
      ],
    }
  }

  // Split text into lines for processing
  const lines = extractedText.split("\n").filter((line) => line.trim() !== "")

  // Create a basic data structure with the document type and transaction type
  const documentData: DocumentData = {
    ...emptyDocumentData,
    type: transactionType.toLowerCase().includes("sale") ? "sales" : "purchase",
    documents: [
      {
        ...emptyDocumentData.documents[0],
        document_type: documentType,
      },
    ],
  }

  try {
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
          if (match && match[1]) documentData.details.reff = match[1].trim()
          break
        }
      }

      // Look for total amounts
      for (const pattern of amountPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) {
            documentData.details.amount = Number.parseFloat(match[1].replace(/,/g, ""))
            // Calculate VAT as 15% of amount
            documentData.details.vat = Math.round(documentData.details.amount * 0.15 * 100) / 100
          }
          break
        }
      }

      // Look for payment methods
      for (const pattern of paymentPatterns) {
        if (line.match(pattern)) {
          const match = line.match(pattern)
          if (match && match[1]) documentData.details.mode = match[1].trim()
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
    const itemsSection = extractedText.match(
      /(?:items|details|description|particulars|products).*?\n([\s\S]*?)(?:total|subtotal|amount|sum|\*{3,}|-{3,}|={3,}|$)/i,
    )
    const textToSearch = itemsSection ? itemsSection[1] : extractedText

    for (const pattern of itemRegexPatterns) {
      // Need to use matchAll or exec in a loop for global regex
      const matches = textToSearch.matchAll(pattern)
      const matchesArray = Array.from(matches)

      if (matchesArray.length > 0) {
        documentData.extra_items = []
        foundItems = true

        matchesArray.forEach((match, index) => {
          if (pattern === itemRegexPatterns[0]) {
            // Pattern: quantity x description price
            const quantity = Number.parseInt(match[1])
            const description = match[2].trim()
            const unitPrice = Number.parseFloat(match[3].replace(/,/g, ""))
            const totalPrice = quantity * unitPrice

            documentData.extra_items.push({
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

            documentData.extra_items.push({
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

            documentData.extra_items.push({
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
    documentData.vendor.name = potentialVendorName || "Unknown Vendor"
    documentData.vendor.tin = vendorTIN || ""
    documentData.vendor.address = addressLines.join(", ") || ""
    documentData.vendor.phoneNumber = phoneNumber || ""

    // Update document info
    documentData.documents[0].name = `${documentType} - ${new Date().toLocaleDateString()}`
    documentData.documents[0].description = `Scanned ${documentType.toLowerCase()} from ${potentialVendorName || "vendor"}`

    // If we couldn't find items but we have an amount, add a default item
    if (!foundItems && documentData.details.amount > 0) {
      documentData.extra_items = [
        {
          description: "Purchase",
          quantity: 1,
          unit_price: documentData.details.amount,
          total_price: documentData.details.amount,
          tax: 15,
          tt: 5,
          vd: 2,
        },
      ]
    }
  } catch (error) {
    console.error("Error parsing document data:", error)
  }

  return documentData
}

// Load document data from AsyncStorage
const loadDocumentData = async (documentId: string): Promise<DocumentData | null> => {
  try {
    // Try with the exact ID first
    const key = `document_data_${documentId}`
    let data = await AsyncStorage.getItem(key)

    if (data) {
      console.log(`Loaded document data for ${documentId}`)
      return JSON.parse(data) as DocumentData
    }

    // If not found and the ID doesn't start with 'pdf-', try with 'pdf-' prefix
    if (!documentId.startsWith("pdf-")) {
      const altKey = `document_data_pdf-${documentId}`
      data = await AsyncStorage.getItem(altKey)

      if (data) {
        console.log(`Loaded document data for ${altKey}`)
        return JSON.parse(data) as DocumentData
      }
    }

    console.log(`No document data found for ${documentId}`)
    return null
  } catch (error) {
    console.error("Error loading document data:", error)
    return null
  }
}

// Save document data to AsyncStorage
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

// Component to display and process document data
export default function DocumentParser({
  extractedText,
  documentType,
  transactionType,
  documentId,
  onSave,
  onSend,
  readOnly = false,
}: {
  extractedText: string
  documentType: string
  transactionType: string
  documentId: string
  onSave?: (data: DocumentData) => void
  onSend?: (data: DocumentData) => void
  readOnly?: boolean
}) {
  const [documentData, setDocumentData] = useState<DocumentData | null>(null)
  const [editableData, setEditableData] = useState<DocumentData | null>(null)
  const [copied, setCopied] = useState(false)
  const [isEditing, setIsEditing] = useState(isEditing)
  const [isSaving, setIsSaving] = useState(false)
  const [isSending, setIsSending] = useState(false)

  // Load saved data or process the text on mount
  useEffect(() => {
    const loadData = async () => {
      console.log("Loading data for document ID:", documentId)

      // Try to load saved data first
      const savedData = await loadDocumentData(documentId)

      if (savedData) {
        console.log("Loaded saved document data:", JSON.stringify(savedData).substring(0, 100) + "...")
        setDocumentData(savedData)
        setEditableData(JSON.parse(JSON.stringify(savedData)))
      } else if (extractedText && extractedText.length > 0 && extractedText !== "No text extracted") {
        // Process the text if no saved data but we have extracted text
        console.log("Processing new document data from extracted text")
        const data = extractDocumentData(extractedText, documentType, transactionType)
        setDocumentData(data)
        setEditableData(JSON.parse(JSON.stringify(data)))

        // Save this newly processed data
        await saveDocumentData(documentId, data)
      } else {
        // Create empty data as fallback
        console.log("Creating default document data")
        const data = extractDocumentData("", documentType, transactionType)
        setDocumentData(data)
        setEditableData(JSON.parse(JSON.stringify(data)))
      }
    }

    loadData()
  }, [documentId, extractedText, documentType, transactionType])

  // Process the text and generate document data
  const processDocument = () => {
    const data = extractDocumentData(extractedText, documentType, transactionType)
    setDocumentData(data)
    setEditableData(JSON.parse(JSON.stringify(data)))
  }

  // Copy JSON to clipboard
  const copyToClipboard = () => {
    if (documentData) {
      // In a real app, you would use Clipboard.setString(JSON.stringify(documentData, null, 2))
      // For this example, we'll just show an alert
      Alert.alert("Copied", "JSON data copied to clipboard")
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  // Save document data
  const handleSave = async () => {
    if (!editableData) return

    setIsSaving(true)
    try {
      // Save to AsyncStorage
      const success = await saveDocumentData(documentId, editableData)

      if (success) {
        // Update the current data
        setDocumentData(JSON.parse(JSON.stringify(editableData)))

        // Call the onSave callback if provided
        if (onSave) {
          onSave(editableData)
        }

        Alert.alert("Success", "Document data saved successfully")
        setIsEditing(false)
      } else {
        Alert.alert("Error", "Failed to save document data")
      }
    } catch (error) {
      console.error("Error in handleSave:", error)
      Alert.alert("Error", "An unexpected error occurred while saving")
    } finally {
      setIsSaving(false)
    }
  }

  // Send document data
  const handleSend = async () => {
    if (!documentData) return

    setIsSending(true)
    try {
      // Call the onSend callback if provided
      if (onSend) {
        onSend(isEditing ? editableData! : documentData)
      }

      Alert.alert("Success", "Document data sent successfully")
      setIsEditing(false)
    } catch (error) {
      console.error("Error in handleSend:", error)
      Alert.alert("Error", "An unexpected error occurred while sending")
    } finally {
      setIsSending(false)
    }
  }

  // Toggle edit mode
  const toggleEditMode = () => {
    if (isEditing) {
      // Discard changes
      setEditableData(JSON.parse(JSON.stringify(documentData!)))
    }
    setIsEditing(!isEditing)
  }

  // Update a field in the editable data
  const updateField = (path: string[], value: any) => {
    if (!editableData) return

    const newData = JSON.parse(JSON.stringify(editableData))
    let current = newData

    // Navigate to the parent object
    for (let i = 0; i < path.length - 1; i++) {
      current = current[path[i]]
    }

    // Update the field
    current[path[path.length - 1]] = value

    setEditableData(newData)
  }

  // Add a new item to extra_items
  const addItem = () => {
    if (!editableData) return

    const newData = JSON.parse(JSON.stringify(editableData))
    newData.extra_items.push({
      description: `Item ${newData.extra_items.length + 1}`,
      quantity: 1,
      unit_price: 0,
      total_price: 0,
      tax: 15,
      tt: 5,
      vd: 2,
    })

    setEditableData(newData)
  }

  // Remove an item from extra_items
  const removeItem = (index: number) => {
    if (!editableData || editableData.extra_items.length <= 1) return

    const newData = JSON.parse(JSON.stringify(editableData))
    newData.extra_items.splice(index, 1)

    setEditableData(newData)
  }

  // Render an editable text field
  const renderEditableField = (label: string, path: string[], value: string | number, isNumeric = false) => {
    return (
      <View style={styles.editableField}>
        <Text style={styles.editableLabel}>{label}:</Text>
        <TextInput
          style={styles.editableInput}
          value={String(value)}
          onChangeText={(text) => {
            if (isNumeric) {
              // Convert to number or use 0 if invalid
              const numValue = text === "" ? 0 : Number(text.replace(/[^0-9.]/g, ""))
              updateField(path, numValue)
            } else {
              updateField(path, text)
            }
          }}
          keyboardType={isNumeric ? "numeric" : "default"}
        />
      </View>
    )
  }

  if (!documentData && !editableData) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <FileText color="#007AFF" width={20} height={20} style={styles.headerIcon} />
          <Text style={styles.headerTitle}>Document Data Extraction</Text>
        </View>

        <View style={styles.processingContainer}>
          <Text style={styles.processingText}>
            Click the button below to process the extracted text and generate structured data.
          </Text>
          <TouchableOpacity style={styles.processButton} onPress={processDocument}>
            <Text style={styles.processButtonText}>Process Document</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // Use the appropriate data source based on edit mode
  const displayData = isEditing ? editableData! : documentData!

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.container}>
      <View style={styles.header}>
        <FileText color="#007AFF" width={20} height={20} style={styles.headerIcon} />
        <Text style={styles.headerTitle}>Document Data</Text>

        {!readOnly && (
          <TouchableOpacity style={styles.editButton} onPress={toggleEditMode}>
            {isEditing ? (
              <X color="#fff" width={16} height={16} style={styles.editIcon} />
            ) : (
              <Edit2 color="#fff" width={16} height={16} style={styles.editIcon} />
            )}
            <Text style={styles.editButtonText}>{isEditing ? "Cancel" : "Edit"}</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.scrollContainer}>
        <View style={styles.resultContainer}>
          {/* Vendor Information Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Business Owner Information</Text>

            {isEditing ? (
              <View style={styles.editableSection}>
                {renderEditableField("Name", ["vendor", "name"], displayData.vendor.name)}
                {renderEditableField("TIN", ["vendor", "tin"], displayData.vendor.tin)}
                {renderEditableField("Address", ["vendor", "address"], displayData.vendor.address)}
                {renderEditableField("Phone", ["vendor", "phoneNumber"], displayData.vendor.phoneNumber)}
              </View>
            ) : (
              <View style={styles.dataSection}>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Name:</Text>
                  <Text style={styles.dataValue}>{displayData.vendor.name}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>TIN:</Text>
                  <Text style={styles.dataValue}>{displayData.vendor.tin}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Address:</Text>
                  <Text style={styles.dataValue}>{displayData.vendor.address}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Phone:</Text>
                  <Text style={styles.dataValue}>{displayData.vendor.phoneNumber}</Text>
                </View>
              </View>
            )}
          </View>

          {/* Transaction Details Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Transaction Details</Text>

            {isEditing ? (
              <View style={styles.editableSection}>
                {renderEditableField("Type", ["type"], displayData.type)}
                {renderEditableField("Amount", ["details", "amount"], displayData.details.amount, true)}
                {renderEditableField("VAT", ["details", "vat"], displayData.details.vat, true)}
                {renderEditableField("Reference", ["details", "reff"], displayData.details.reff)}
                {renderEditableField("MRC", ["details", "mrc"], displayData.details.mrc)}
                {renderEditableField("Status", ["details", "status"], displayData.details.status)}
                {renderEditableField("Payment Mode", ["details", "mode"], displayData.details.mode)}
                {renderEditableField("Ext", ["details", "ext"], displayData.details.ext, true)}
              </View>
            ) : (
              <View style={styles.dataSection}>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Type:</Text>
                  <Text style={styles.dataValue}>{displayData.type}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Amount:</Text>
                  <Text style={styles.dataValue}>{displayData.details.amount.toFixed(2)} ETB</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>VAT:</Text>
                  <Text style={styles.dataValue}>{displayData.details.vat.toFixed(2)} ETB</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Reference:</Text>
                  <Text style={styles.dataValue}>{displayData.details.reff}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>MRC:</Text>
                  <Text style={styles.dataValue}>{displayData.details.mrc}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Status:</Text>
                  <Text style={styles.dataValue}>{displayData.details.status}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Payment Mode:</Text>
                  <Text style={styles.dataValue}>{displayData.details.mode}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Ext:</Text>
                  <Text style={styles.dataValue}>{displayData.details.ext.toFixed(2)} ETB</Text>
                </View>
              </View>
            )}
          </View>

          {/* Items Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Items</Text>
              {isEditing && (
                <TouchableOpacity style={styles.addItemButton} onPress={addItem}>
                  <Text style={styles.addItemButtonText}>+ Add Item</Text>
                </TouchableOpacity>
              )}
            </View>

            {displayData.extra_items.map((item, index) => (
              <View key={index} style={styles.itemCard}>
                {isEditing ? (
                  <View style={styles.editableItem}>
                    <View style={styles.itemHeader}>
                      {renderEditableField("Description", ["extra_items", index, "description"], item.description)}
                      {displayData.extra_items.length > 1 && (
                        <TouchableOpacity style={styles.removeItemButton} onPress={() => removeItem(index)}>
                          <X color="#fff" width={14} height={14} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <View style={styles.itemDetails}>
                      {renderEditableField("Quantity", ["extra_items", index, "quantity"], item.quantity, true)}
                      {renderEditableField("Unit Price", ["extra_items", index, "unit_price"], item.unit_price, true)}
                      {renderEditableField(
                        "Total Price",
                        ["extra_items", index, "total_price"],
                        item.total_price,
                        true,
                      )}
                      {renderEditableField("Tax", ["extra_items", index, "tax"], item.tax, true)}
                      {renderEditableField("TT", ["extra_items", index, "tt"], item.tt, true)}
                      {renderEditableField("VD", ["extra_items", index, "vd"], item.vd, true)}
                    </View>
                  </View>
                ) : (
                  <>
                    <Text style={styles.itemTitle}>{item.description}</Text>
                    <View style={styles.itemDetails}>
                      <Text style={styles.itemDetail}>Qty: {item.quantity}</Text>
                      <Text style={styles.itemDetail}>Unit: {item.unit_price.toFixed(2)} ETB</Text>
                      <Text style={styles.itemDetail}>Total: {item.total_price.toFixed(2)} ETB</Text>
                    </View>
                    <View style={styles.itemDetails}>
                      <Text style={styles.itemDetail}>Tax: {item.tax}%</Text>
                      <Text style={styles.itemDetail}>TT: {item.tt}%</Text>
                      <Text style={styles.itemDetail}>VD: {item.vd}%</Text>
                    </View>
                  </>
                )}
              </View>
            ))}
          </View>

          {/* Document Information Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Document Information</Text>

            {isEditing ? (
              <View style={styles.editableSection}>
                {renderEditableField("Name", ["documents", 0, "name"], displayData.documents[0].name)}
                {renderEditableField(
                  "Description",
                  ["documents", 0, "description"],
                  displayData.documents[0].description,
                )}
                {renderEditableField(
                  "Document Type",
                  ["documents", 0, "document_type"],
                  displayData.documents[0].document_type,
                )}
              </View>
            ) : (
              <View style={styles.dataSection}>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Name:</Text>
                  <Text style={styles.dataValue}>{displayData.documents[0].name}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Description:</Text>
                  <Text style={styles.dataValue}>{displayData.documents[0].description}</Text>
                </View>
                <View style={styles.dataRow}>
                  <Text style={styles.dataLabel}>Document Type:</Text>
                  <Text style={styles.dataValue}>{displayData.documents[0].document_type}</Text>
                </View>
              </View>
            )}
          </View>

          {/* JSON View Section */}
          {/* <View style={styles.section}>
            <View style={styles.jsonHeader}>
              <Text style={styles.jsonTitle}>JSON Data</Text>
              <TouchableOpacity
                style={[styles.copyButton, copied ? styles.copyButtonSuccess : {}]}
                onPress={copyToClipboard}
              >
                {copied ? (
                  <Check color="#fff" width={16} height={16} style={styles.copyIcon} />
                ) : (
                  <Copy color="#fff" width={16} height={16} style={styles.copyIcon} />
                )}
                <Text style={styles.copyButtonText}>{copied ? "Copied!" : "Copy JSON"}</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.jsonContainer}>
              <Text style={styles.jsonText}>{JSON.stringify(displayData, null, 2)}</Text>
            </ScrollView>
          </View> */}
        </View>
      </ScrollView>

      {!readOnly && (
        <View style={styles.footer}>
          {isEditing ? (
            <TouchableOpacity style={[styles.footerButton, styles.saveButton]} onPress={handleSave} disabled={isSaving}>
              <Save color="#fff" width={20} height={20} style={styles.buttonIcon} />
              <Text style={styles.buttonText}>{isSaving ? "Saving..." : "Save Changes"}</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.footerButton, styles.sendButton]}
              onPress={handleSend}
              disabled={isSending}
            >
              <Send color="#fff" width={20} height={20} style={styles.buttonIcon} />
              <Text style={styles.buttonText}>{isSending ? "Sending..." : "Send Document"}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#eee",
    marginVertical: 10,
  },
  scrollContainer: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#f9f9f9",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  headerIcon: {
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007AFF",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  editIcon: {
    marginRight: 6,
  },
  editButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  processingContainer: {
    padding: 20,
    alignItems: "center",
  },
  processingText: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
  },
  processButton: {
    backgroundColor: "#007AFF",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  processButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  resultContainer: {
    padding: 15,
  },
  section: {
    marginBottom: 20,
    backgroundColor: "#fff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#eee",
    overflow: "hidden",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    backgroundColor: "#f5f5f5",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    padding: 12,
    backgroundColor: "#f5f5f5",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  dataSection: {
    padding: 12,
  },
  dataRow: {
    flexDirection: "row",
    marginBottom: 8,
  },
  dataLabel: {
    fontSize: 14,
    color: "#666",
    width: 100,
    fontWeight: "500",
  },
  dataValue: {
    fontSize: 14,
    color: "#333",
    flex: 1,
  },
  itemCard: {
    backgroundColor: "#f9f9f9",
    borderRadius: 6,
    padding: 12,
    marginHorizontal: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
  },
  itemDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    marginBottom: 4,
  },
  itemDetail: {
    fontSize: 13,
    color: "#666",
    marginRight: 8,
  },
  jsonHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 12,
    backgroundColor: "#f5f5f5",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  jsonTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007AFF",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
  },
  copyButtonSuccess: {
    backgroundColor: "#4CAF50",
  },
  copyIcon: {
    marginRight: 6,
  },
  copyButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  jsonContainer: {
    padding: 12,
    maxHeight: 200,
    backgroundColor: "#f9f9f9",
  },
  jsonText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12,
    color: "#333",
  },
  footer: {
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#f9f9f9",
  },
  footerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
  },
  saveButton: {
    backgroundColor: "#4CAF50",
  },
  sendButton: {
    backgroundColor: "#007AFF",
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  // Editable fields styles
  editableSection: {
    padding: 12,
  },
  editableField: {
    marginBottom: 10,
  },
  editableLabel: {
    fontSize: 14,
    color: "#666",
    fontWeight: "500",
    marginBottom: 4,
  },
  editableInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: "#fff",
  },
  editableItem: {},
  itemHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  addItemButton: {
    backgroundColor: "#4CAF50",
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 4,
    marginRight: 12,
  },
  addItemButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "500",
  },
  removeItemButton: {
    backgroundColor: "#FF3B30",
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
})
