import type React from "react"
import { View, Text, StyleSheet, Image, TouchableOpacity } from "react-native"
import { Send } from "lucide-react-native"

interface DocumentItemProps {
  title: string
  date: string
  thumbnail: string
  isPdf?: boolean
  documentType?: "purchase" | "sale"
  documentSubtype?: string
  isNew?: boolean
  onSend?: () => void
  companyId?: number // Add companyId prop
}

const DocumentItem: React.FC<DocumentItemProps> = ({
  title,
  date,
  thumbnail,
  isPdf = false,
  documentType,
  documentSubtype,
  isNew = false,
  onSend,
  companyId, // Add companyId to props
}) => {
  return (
    <View style={styles.container}>
      <Image source={{ uri: thumbnail }} style={styles.thumbnail} />
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {/* {isNew && (
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>NEW</Text>
            </View>
          )} */}
        </View>
        <Text style={styles.date}>{date}</Text>

        <View style={styles.tagsContainer}>
          {documentType && (
            <View style={[styles.tag, documentType === "purchase" ? styles.purchaseTag : styles.saleTag]}>
              <Text style={styles.tagText}>{documentType}</Text>
            </View>
          )}

          {documentSubtype && (
            <View style={styles.subtypeTag}>
              <Text style={styles.tagText}>{documentSubtype}</Text>
            </View>
          )}

          {/* Display company ID if available */}
          {companyId && (
            <View style={styles.companyIdTag}>
              <Text style={styles.tagText}>ID: {companyId}</Text>
            </View>
          )}
        </View>
      </View>

      {onSend && (
        <TouchableOpacity
          style={styles.sendButton}
          onPress={onSend}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Send size={18} color="#007AFF" />
        </TouchableOpacity>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  thumbnail: {
    width: 60,
    height: 80,
    borderRadius: 8,
    marginRight: 12,
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  date: {
    fontSize: 14,
    color: "#666",
    marginBottom: 8,
  },
  tagsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 6,
    marginBottom: 4,
  },
  purchaseTag: {
    backgroundColor: "rgba(0, 122, 255, 0.1)",
  },
  saleTag: {
    backgroundColor: "rgba(52, 199, 89, 0.1)",
  },
  subtypeTag: {
    backgroundColor: "rgba(142, 142, 147, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 6,
    marginBottom: 4,
  },
  companyIdTag: {
    backgroundColor: "rgba(255, 149, 0, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    marginRight: 6,
    marginBottom: 4,
  },
  tagText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#666",
  },
  newBadge: {
    backgroundColor: "#FF3B30",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  newBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
  },
  sendButton: {
    justifyContent: "center",
    paddingLeft: 10,
  },
})

export default DocumentItem
