"use client"

import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Platform } from "react-native"
import { useState, useCallback, useEffect } from "react"
import * as FileSystem from "expo-file-system"
import * as IntentLauncher from "expo-intent-launcher"
import * as Sharing from "expo-sharing"
import { useFocusEffect, useRouter } from "expo-router"
import { Feather } from "@expo/vector-icons"
import type { SavedDocument } from "@/types/document"
import DeleteConfirmModal from "../components/DeleteConfirmModal"
import DocumentItem from "../components/DocumentItem"
import AsyncStorage from "@react-native-async-storage/async-storage"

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

// Key for storing viewed document IDs
const VIEWED_DOCUMENTS_KEY = "viewed_documents"

export default function DocumentsScreen() {
  const router = useRouter()
  const [documents, setDocuments] = useState<SavedDocument[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [selectedDocument, setSelectedDocument] = useState<SavedDocument | null>(null)
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)
  const [viewedDocuments, setViewedDocuments] = useState<string[]>([])
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null)

  // Load viewed documents from AsyncStorage
  const loadViewedDocuments = async () => {
    try {
      const storedViewedDocs = await AsyncStorage.getItem(VIEWED_DOCUMENTS_KEY)
      if (storedViewedDocs) {
        setViewedDocuments(JSON.parse(storedViewedDocs))
      }
    } catch (error) {
      console.error("Error loading viewed documents:", error)
    }
  }

  // Save viewed document to AsyncStorage
  const saveViewedDocument = async (documentId: string) => {
    try {
      const updatedViewedDocs = [...viewedDocuments, documentId]
      setViewedDocuments(updatedViewedDocs)
      await AsyncStorage.setItem(VIEWED_DOCUMENTS_KEY, JSON.stringify(updatedViewedDocs))
    } catch (error) {
      console.error("Error saving viewed document:", error)
    }
  }

  // Load initial data
  useEffect(() => {
    loadViewedDocuments()
  }, [])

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
          let timestamp: number | null = null

          // Try to extract timestamp from filename
          if (parts.length > 1) {
            const lastPart = parts[parts.length - 1]
            if (!isNaN(Number(lastPart))) {
              timestamp = Number(lastPart)
            }
            // Remove the timestamp part from title
            title = parts.slice(0, -1).join("_")
          }

          // Generate a thumbnail based on document type
          const thumbnail =
            documentType === "purchase"
              ? "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300"
              : "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300"

          // Create a unique ID that includes the file path
          const id = `pdf-${file}`

          // Determine if this is a new document
          const isNew = !viewedDocuments.includes(id)

          return {
            id,
            title,
            date: date.toISOString().split("T")[0],
            thumbnail,
            path: documentDir + file,
            isPdf: true,
            documentType,
            isNew,
            timestamp: timestamp || fileInfo.modificationTime * 1000,
          }
        }),
      )

      // Sort documents by timestamp (newest first)
      const sortedDocs = [...savedDocs].sort((a, b) => {
        return b.timestamp - a.timestamp
      })

      setDocuments(sortedDocs)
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
    }, [viewedDocuments]),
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

      // Mark document as viewed
      if (document.isNew) {
        await saveViewedDocument(document.id)

        // Update the document in the list to remove "NEW" badge
        setDocuments((prevDocs) => prevDocs.map((doc) => (doc.id === document.id ? { ...doc, isNew: false } : doc)))
      }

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

  // Toggle dropdown menu
  const toggleDropdown = (documentId: string) => {
    setActiveDropdownId(activeDropdownId === documentId ? null : documentId)
  }

  // Share document
  const shareDocument = async (document: SavedDocument) => {
    if (!document.path) return

    try {
      setActiveDropdownId(null)
      await Sharing.shareAsync(document.path)
    } catch (error) {
      console.error("Error sharing document:", error)
    }
  }

  // Show delete confirmation
  const showDeleteConfirmation = (document: SavedDocument) => {
    setSelectedDocument(document)
    setActiveDropdownId(null)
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
      <View style={styles.documentContainer}>
        <TouchableOpacity style={styles.documentWrapper} onPress={() => openDocument(item)} activeOpacity={0.7}>
          <DocumentItem
            title={item.title}
            date={item.date}
            thumbnail={item.thumbnail}
            isPdf={item.isPdf}
            documentType={item.documentType}
            isNew={item.isNew}
          />
        </TouchableOpacity>

        <View style={styles.actionsContainer}>
          <TouchableOpacity style={styles.menuButton} onPress={() => toggleDropdown(item.id)}>
            <Feather name="more-vertical" size={20} color="#666" />
          </TouchableOpacity>

          {activeDropdownId === item.id && (
            <View style={styles.dropdown}>
              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={() => {
                  setActiveDropdownId(null)
                  openDocument(item)
                }}
              >
                <Feather name="eye" size={16} color="#007AFF" />
                <Text style={styles.dropdownText}>Open</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.dropdownItem} onPress={() => shareDocument(item)}>
                <Feather name="share" size={16} color="#007AFF" />
                <Text style={styles.dropdownText}>Share</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.dropdownItem} onPress={() => showDeleteConfirmation(item)}>
                <Feather name="trash-2" size={16} color="#FF3B30" />
                <Text style={[styles.dropdownText, { color: "#FF3B30" }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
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
        <DeleteConfirmModal
          visible={deleteModalVisible}
          onClose={() => setDeleteModalVisible(false)}
          onConfirm={deleteDocument}
          documentTitle={selectedDocument.title}
        />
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
  documentContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    position: "relative",
  },
  documentWrapper: {
    flex: 1,
  },
  actionsContainer: {
    position: "relative",
  },
  menuButton: {
    padding: 8,
    borderRadius: 20,
  },
  dropdown: {
    position: "absolute",
    right: 0,
    top: 40,
    backgroundColor: "#fff",
    borderRadius: 8,
    padding: 8,
    width: 120,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  dropdownText: {
    marginLeft: 8,
    fontSize: 14,
    color: "#007AFF",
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
