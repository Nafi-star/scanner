import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, Image } from "react-native"
import { Trash2, Info, ChevronDown, ChevronUp } from "lucide-react-native"
import type { ScannedDocument } from "@/types/scanner-types"

interface DocumentItemProps {
  item: ScannedDocument
  index: number
  documentType: string | null
  removeDocument: (id: string) => void
  toggleDocumentInfo: (id: string) => void
}

export default function DocumentItem({
  item,
  index,
  documentType,
  removeDocument,
  toggleDocumentInfo,
}: DocumentItemProps) {
  return (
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
    </View>
  )
}

const styles = StyleSheet.create({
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
  buttonIcon: {
    marginRight: 8,
  },
})
