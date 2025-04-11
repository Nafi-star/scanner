import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, SafeAreaView } from "react-native"
import { Camera, X, Save, Scan } from "lucide-react-native"
import DocumentItem from "./DocumentItem"
import ExtractedTextPanel from "./ExtractedTextPanel"
import type { ScannedDocument } from "@/types/scanner-types"

interface DocumentListScreenProps {
  documentType: string | null
  scannedDocuments: ScannedDocument[]
  isSaving: boolean
  animateButtonPress: () => void
  setIsScanning: (isScanning: boolean) => void
  saveDocumentsToPDF: () => void
  resetScan: () => void
  removeDocument: (id: string) => void
  toggleDocumentInfo: (id: string) => void
  toggleExpandedText: (id: string) => void
  copyToClipboard: (text: string) => void
  viewParsedData: (data: any) => void
  formatExtractedText: (text: string) => string[] | null
}

 function DocumentListScreen({
  documentType,
  scannedDocuments,
  isSaving,
  animateButtonPress,
  setIsScanning,
  saveDocumentsToPDF,
  resetScan,
  removeDocument,
  toggleDocumentInfo,
  toggleExpandedText,
  copyToClipboard,
  viewParsedData,
  formatExtractedText,
}: DocumentListScreenProps) {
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
            <>
              <DocumentItem
                item={item}
                index={index}
                documentType={documentType}
                removeDocument={removeDocument}
                toggleDocumentInfo={toggleDocumentInfo}
              />

              {/* Enhanced Extracted Text Panel */}
              {item.showInfo && index === 0 && (
                <ExtractedTextPanel
                  item={item}
                  formatExtractedText={formatExtractedText}
                  copyToClipboard={copyToClipboard}
                  toggleExpandedText={toggleExpandedText}
                  viewParsedData={viewParsedData}
                />
              )}
            </>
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

import { FileText } from "lucide-react-native"
import { Platform } from "react-native"

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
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
  documentsList: {
    flex: 1,
    padding: 10,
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
  footer: {
    padding: 20,
    gap: 10,
    // Add extra padding at the bottom to avoid navigation bar
    paddingBottom: Platform.OS === "ios" ? 40 : 80,
  },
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
})
export default DocumentListScreen
