"use client"

import { useState, useEffect } from "react"
import { View, Text, StyleSheet, TouchableOpacity, Alert } from "react-native"
import * as FileSystem from "expo-file-system"
import AsyncStorage from "@react-native-async-storage/async-storage"
import type { DocumentData } from "./document-parser"

// Function to save document data to AsyncStorage
export const saveDocumentData = async (documentId: string, data: DocumentData): Promise<boolean> => {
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

// Function to save document data when a document is saved
export const saveDocumentWithData = async (
  pdfPath: string,
  documentData: DocumentData,
  documentType: string,
  transactionType: string,
): Promise<boolean> => {
  try {
    // Extract the filename from the path
    const pathParts = pdfPath.split("/")
    const filename = pathParts[pathParts.length - 1]

    // Create a unique ID for the document
    const documentId = `pdf-${filename}`

    // Save the document data
    const success = await saveDocumentData(documentId, documentData)

    if (success) {
      console.log(`Document data saved for ${documentId}`)
      return true
    } else {
      console.error(`Failed to save document data for ${documentId}`)
      return false
    }
  } catch (error) {
    console.error("Error in saveDocumentWithData:", error)
    return false
  }
}

// Function to load document data from AsyncStorage
export const loadDocumentData = async (documentId: string): Promise<DocumentData | null> => {
  try {
    const key = `document_data_${documentId}`
    const data = await AsyncStorage.getItem(key)
    if (data) {
      return JSON.parse(data) as DocumentData
    }
    return null
  } catch (error) {
    console.error("Error loading document data:", error)
    return null
  }
}

// Integration component to demonstrate usage
export default function ScanDocumentIntegration() {
  const [hasDocuments, setHasDocuments] = useState(false)

  useEffect(() => {
    // Check if there are any documents
    const checkDocuments = async () => {
      try {
        const documentDir = FileSystem.documentDirectory
        if (!documentDir) return

        const files = await FileSystem.readDirectoryAsync(documentDir)
        const pdfFiles = files.filter((file) => file.endsWith(".pdf"))

        setHasDocuments(pdfFiles.length > 0)
      } catch (error) {
        console.error("Error checking documents:", error)
      }
    }

    checkDocuments()
  }, [])

  const handleIntegrationDemo = () => {
    Alert.alert(
      "Integration Guide",
      "To integrate document data with your scanned documents:\n\n" +
        "1. Use saveDocumentWithData() when saving a PDF\n" +
        "2. Use loadDocumentData() to retrieve data for a document\n" +
        "3. The DocumentParser component can be used to view and edit data",
    )
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Document Data Integration</Text>
      <Text style={styles.description}>
        This module allows you to save and retrieve structured data alongside your scanned documents.
      </Text>

      <TouchableOpacity style={styles.button} onPress={handleIntegrationDemo}>
        <Text style={styles.buttonText}>View Integration Guide</Text>
      </TouchableOpacity>

      <Text style={styles.status}>
        {hasDocuments
          ? "You have documents with saved data. View them in the Documents screen."
          : "No documents found. Scan a document to get started."}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: "#f9f9f9",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#eee",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 10,
  },
  description: {
    fontSize: 14,
    color: "#666",
    marginBottom: 20,
  },
  button: {
    backgroundColor: "#007AFF",
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 15,
  },
  buttonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "500",
  },
  status: {
    fontSize: 14,
    fontStyle: "italic",
    color: "#666",
  },
})
