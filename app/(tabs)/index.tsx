"use client"

import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Platform } from "react-native"
import { useState, useCallback } from "react"
import * as FileSystem from "expo-file-system"
import * as IntentLauncher from "expo-intent-launcher"
import * as Sharing from "expo-sharing"
import { useFocusEffect, useRouter } from "expo-router"
import type { SavedDocument } from "@/types/document"
import ActionModal from "../components/ActionModal"
import DeleteConfirmModal from "../components/DeleteConfirmModal"
import DocumentItem from "../components/DocumentItem"

// Mock documents for demonstration
const MOCK_DOCUMENTS: SavedDocument[] = [
  {
    id: "1",
    title: "Invoice #123",
    date: "2024-02-20",
    thumbnail: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300",
    documentType: "purchase",
  },
  {
    id: "2",
    title: "Contract",
    date: "2024-02-19",
    thumbnail: "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300",
    documentType: "sale",
  },
]

export default function DocumentsScreen() {
  const router = useRouter()
  const [documents, setDocuments] = useState<SavedDocument[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [selectedDocument, setSelectedDocument] = useState<SavedDocument | null>(null)
  const [actionModalVisible, setActionModalVisible] = useState(false)
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)

  const loadSavedDocuments = async () => {
    try {
      setRefreshing(true)

      const documentDir = FileSystem.documentDirectory
      if (!documentDir) {
        setDocuments(MOCK_DOCUMENTS)
        setRefreshing(false)
        return
      }

      const files = await FileSystem.readDirectoryAsync(documentDir)
      const pdfFiles = files.filter((file) => file.endsWith(".pdf"))

      if (pdfFiles.length === 0) {
        setDocuments(MOCK_DOCUMENTS)
        setRefreshing(false)
        return
      }

      const savedDocs = await Promise.all(
        pdfFiles.map(async (file, index) => {
          const fileInfo = await FileSystem.getInfoAsync(documentDir + file)
          const date = new Date(fileInfo.modificationTime ? fileInfo.modificationTime * 1000 : Date.now())

          // Extract title from filename (remove timestamp and .pdf)
          let title = file.replace(".pdf", "")

          // Determine document type from filename
          let documentType: "purchase" | "sale" | undefined
          if (title.startsWith("Purchase_")) {
            documentType = "purchase"
            title = title.replace("Purchase_", "")
          } else if (title.startsWith("Sale_")) {
            documentType = "sale"
            title = title.replace("Sale_", "")
          } else if (title.includes("Purchase")) {
            documentType = "purchase"
          } else if (title.includes("Sale")) {
            documentType = "sale"
          }

          const parts = title.split("_")
          if (parts.length > 1) {
            // Remove the timestamp part
            title = parts.slice(0, -1).join("_")
          }

          // Generate a thumbnail from the first page of the PDF
          // This is a placeholder - in a real app, you'd generate actual thumbnails
          const thumbnail =
            documentType === "purchase"
              ? "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300"
              : "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300"

          return {
            id: `pdf-${index}-${Date.now()}`,
            title: title,
            date: date.toISOString().split("T")[0],
            thumbnail: thumbnail,
            path: documentDir + file,
            isPdf: true,
            documentType,
          }
        }),
      )

      // Sort documents by date (newest first)
      const sortedDocs = [...savedDocs].sort((a, b) => {
        return new Date(b.date).getTime() - new Date(a.date).getTime()
      })

      setDocuments([...sortedDocs, ...MOCK_DOCUMENTS])
      setRefreshing(false)
    } catch (error) {
      console.error("Error loading documents:", error)
      setDocuments(MOCK_DOCUMENTS)
      setRefreshing(false)
    }
  }

  // Load documents when the screen comes into focus
  useFocusEffect(
    useCallback(() => {
      loadSavedDocuments()
    }, []),
  )

  const onRefresh = useCallback(() => {
    loadSavedDocuments()
  }, [])

  // Open document with external PDF viewer
  const openDocument = async (document: SavedDocument) => {
    try {
      if (!document.path) {
        console.log("No document path available")
        return
      }

      console.log("Opening document:", document.path)

      if (Platform.OS === "ios") {
        // On iOS, use Sharing.shareAsync to open the PDF
        await Sharing.shareAsync(document.path, {
          UTI: "com.adobe.pdf",
          dialogTitle: `Open ${document.title}`,
        })
      } else {
        // On Android, use IntentLauncher to open the PDF
        const cUri = await FileSystem.getContentUriAsync(document.path)
        await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
          data: cUri,
          flags: 1,
          type: "application/pdf",
        })
      }
    } catch (error) {
      console.error("Error opening document:", error)
    }
  }

  // Handle long press to show actions
  const handleLongPress = (document: SavedDocument) => {
    setSelectedDocument(document)
    setActionModalVisible(true)
  }

  // Share document
  const shareDocument = async () => {
    if (!selectedDocument?.path) return

    try {
      setActionModalVisible(false)
      await Sharing.shareAsync(selectedDocument.path)
    } catch (error) {
      console.error("Error sharing document:", error)
    }
  }

  // Show delete confirmation
  const showDeleteConfirmation = () => {
    setActionModalVisible(false)
    setDeleteModalVisible(true)
  }

  // Delete document
  const deleteDocument = async () => {
    if (!selectedDocument?.path) return

    try {
      // Delete the file from the file system
      await FileSystem.deleteAsync(selectedDocument.path)

      // Remove the document from the state
      setDocuments((currentDocs) => currentDocs.filter((doc) => doc.id !== selectedDocument.id))

      // Close the modal
      setDeleteModalVisible(false)
      setSelectedDocument(null)
    } catch (error) {
      console.error("Error deleting document:", error)
      setDeleteModalVisible(false)
    }
  }

  const renderItem = ({ item }: { item: SavedDocument }) => {
    return (
      <TouchableOpacity
        onPress={() => openDocument(item)}
        onLongPress={() => handleLongPress(item)}
        delayLongPress={500} // 500ms long press to trigger
        activeOpacity={0.7}
      >
        <DocumentItem
          title={item.title}
          date={item.date}
          thumbnail={item.thumbnail}
          isPdf={item.isPdf}
          documentType={item.documentType}
        />
      </TouchableOpacity>
    )
  }

  const handleScanPress = () => {
    router.push("/scan")
  }

  return (
    <View style={styles.container}>
      {documents.length > 0 ? (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        />
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>No documents yet</Text>
          <Text style={styles.emptyStateSubtext}>Start scanning documents to see them here</Text>
          <TouchableOpacity style={styles.scanButton} onPress={handleScanPress}>
            <Text style={styles.scanButtonText}>Scan Document</Text>
          </TouchableOpacity>
        </View>
      )}

      {selectedDocument && (
        <>
          <ActionModal
            visible={actionModalVisible}
            onClose={() => setActionModalVisible(false)}
            onPreview={() => {
              setActionModalVisible(false)
              openDocument(selectedDocument)
            }}
            onShare={shareDocument}
            onDelete={showDeleteConfirmation}
            documentTitle={selectedDocument.title}
          />

          <DeleteConfirmModal
            visible={deleteModalVisible}
            onClose={() => setDeleteModalVisible(false)}
            onConfirm={deleteDocument}
            documentTitle={selectedDocument.title}
          />
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  list: {
    padding: 16,
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  emptyStateText: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 32,
    fontFamily: "Inter_400Regular",
  },
  scanButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  scanButtonText: {
    color: "#fff",
    fontSize: 18,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
  },
})
