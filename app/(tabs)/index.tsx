"use client"

import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl, Platform, Modal } from "react-native"
import { useState, useCallback, useEffect } from "react"
import * as FileSystem from "expo-file-system"
import * as IntentLauncher from "expo-intent-launcher"
import * as Sharing from "expo-sharing"
import { useFocusEffect, useRouter } from "expo-router"
import { Feather } from "@expo/vector-icons"
import AsyncStorage from "@react-native-async-storage/async-storage"
import DocumentParser,{DocumentData} from "../components/document-parser"
import { Send, Edit, ArrowLeft } from "lucide-react-native"
import DeleteConfirmModal from "../components/DeleteConfirmModal"
import DocumentItem from "../components/DocumentItem"

// Extended SavedDocument type to include parsed data
interface SavedDocument {
  id: string
  title: string
  date: string
  thumbnail: string
  documentType: "purchase" | "sale" | undefined
  path?: string
  isPdf?: boolean
  isNew?: boolean
  timestamp?: number
  parsedData?: DocumentData
}

// Key for storing viewed document IDs
const VIEWED_DOCUMENTS_KEY = "viewed_documents"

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
  const [deleteModalVisible, setDeleteModalVisible] = useState(false)
  const [viewedDocuments, setViewedDocuments] = useState<string[]>([])
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null)
  const [documentDetailsVisible, setDocumentDetailsVisible] = useState(false)
  const [isSending, setIsSending] = useState(false)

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

  // Load document data from AsyncStorage
  const loadDocumentData = async (documentId: string): Promise<DocumentData | null> => {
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

          // Load parsed data if available - try both with and without the pdf- prefix
          let parsedData = await loadDocumentData(id)

          // If no data found, try with just the filename
          if (!parsedData) {
            parsedData = await loadDocumentData(file)
          }

          // If still no data, try with just the timestamp
          if (!parsedData && timestamp) {
            parsedData = await loadDocumentData(timestamp.toString())
          }

          console.log(`Document ${file} has parsed data: ${parsedData ? "Yes" : "No"}`)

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
            parsedData,
          }
        }),
      )

      // Sort documents by timestamp (newest first)
      const sortedDocs = [...savedDocs].sort((a, b) => {
        return b.timestamp! - a.timestamp!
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

      // Delete associated data if it exists
      try {
        const key = `document_data_${selectedDocument.id}`
        await AsyncStorage.removeItem(key)
      } catch (err) {
        console.error("Error removing document data:", err)
      }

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

  // View document details
  const viewDocumentDetails = async (document: SavedDocument) => {
    try {
      // Try to load the latest data before showing the modal
      const latestData = await loadDocumentData(document.id)

      if (latestData) {
        // Update the document with the latest data
        document.parsedData = latestData
      }

      setSelectedDocument(document)
      setActiveDropdownId(null)
      setDocumentDetailsVisible(true)
    } catch (error) {
      console.error("Error loading document details:", error)
      setSelectedDocument(document)
      setActiveDropdownId(null)
      setDocumentDetailsVisible(true)
    }
  }

  // Handle document data save
  const handleDocumentDataSave = (data: DocumentData) => {
    if (!selectedDocument) return

    // Update the document in the list with the new data
    setDocuments((prevDocs) =>
      prevDocs.map((doc) => (doc.id === selectedDocument.id ? { ...doc, parsedData: data } : doc)),
    )
  }

  // Handle document send
  const handleDocumentSend = async (data: DocumentData) => {
    setIsSending(true)
    try {
      // In a real app, you would send the data to your server here
      console.log("Sending document data:", data)

      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000))

      // Close the details modal
      setDocumentDetailsVisible(false)
      setSelectedDocument(null)
    } catch (error) {
      console.error("Error sending document:", error)
    } finally {
      setIsSending(false)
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
          {/* Send button */}
          {/* {item.parsedData && (
            <TouchableOpacity style={styles.sendButton} onPress={() => viewDocumentDetails(item)}>
              <Send color="#fff" width={16} height={16} />
            </TouchableOpacity>
          )} */}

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

              <TouchableOpacity
                style={styles.dropdownItem}
                onPress={() => {
                  setActiveDropdownId(null)
                  viewDocumentDetails(item)
                }}
              >
                <Edit color="#007AFF" width={16} height={16} style={{ marginRight: 8 }} />
                <Text style={styles.dropdownText}>Edit Data</Text>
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

      {/* Document Details Modal */}
      {selectedDocument && (
        <Modal
          visible={documentDetailsVisible}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setDocumentDetailsVisible(false)}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity style={styles.closeButton} onPress={() => setDocumentDetailsVisible(false)}>
                <ArrowLeft color="#007AFF" width={24} height={24} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{selectedDocument.title}</Text>
              <View style={styles.placeholder} />
            </View>

            <View style={styles.modalContent}>
              <DocumentParser
                extractedText=""
                documentType={selectedDocument.documentType === "purchase" ? "Purchase - Invoice" : "Sale - Invoice"}
                transactionType={selectedDocument.documentType === "purchase" ? "Purchase" : "Sale"}
                documentId={selectedDocument.id}
                onSave={handleDocumentDataSave}
                onSend={handleDocumentSend}
              />
            </View>
          </View>
        </Modal>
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
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  menuButton: {
    padding: 8,
    borderRadius: 20,
  },
  sendButton: {
    backgroundColor: "#4CAF50",
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 1.5,
    elevation: 2,
  },
  dropdown: {
    position: "absolute",
    right: 0,
    top: 40,
    backgroundColor: "#fff",
    borderRadius: 8,
    padding: 8,
    width: 140,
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
    fontWeight: "600",
    marginBottom: 8,
  },
  emptyStateSubtext: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 32,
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
    fontWeight: "600",
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: "#f5f5f7",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  closeButton: {
    padding: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  placeholder: {
    width: 40,
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
})
