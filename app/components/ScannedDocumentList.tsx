"use client"

import React from "react"
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image } from "react-native"
import { Trash2 } from "lucide-react-native"
import { ScannedDocument } from "@/types/document"

type ScannedDocumentListProps = {
  documents: ScannedDocument[]
  onRemove: (index: number) => void
}

export default function ScannedDocumentList({ documents, onRemove }: ScannedDocumentListProps) {
  if (documents.length === 0) {
    return null
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Scanned Documents ({documents.length})</Text>
      <FlatList
        data={documents}
        keyExtractor={(_, index) => `scan-${index}`}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        renderItem={({ item, index }) => (
          <View style={styles.documentItem}>
            <Image source={{ uri: item.imageUri }} style={styles.thumbnail} />
            <TouchableOpacity 
              style={styles.removeButton} 
              onPress={() => onRemove(index)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Trash2 size={16} color="#fff" />
            </TouchableOpacity>
            <Text style={styles.documentIndex}>Page {index + 1}</Text>
          </View>
        )}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    padding: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  title: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  listContent: {
    paddingRight: 16,
  },
  documentItem: {
    marginRight: 12,
    position: "relative",
  },
  thumbnail: {
    width: 80,
    height: 100,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#fff",
  },
  removeButton: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "#FF3B30",
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  documentIndex: {
    color: "#fff",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
    textAlign: "center",
  },
})
