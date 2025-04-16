import { View, Text, StyleSheet, TouchableOpacity, Image } from "react-native"
import { Feather } from "@expo/vector-icons"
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
}

const DocumentItem = ({
  title,
  date,
  thumbnail,
  isPdf,
  documentType,
  documentSubtype,
  isNew,
  onSend,
}: DocumentItemProps) => {
  return (
    <View style={styles.container}>
      <View style={styles.thumbnailContainer}>
        <Image source={{ uri: thumbnail }} style={styles.thumbnail} />
        {isPdf && (
          <View style={styles.pdfBadge}>
            <Text style={styles.pdfText}>PDF</Text>
          </View>
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {/* {isNew && (
            <View style={styles.newBadge}>
              <Text style={styles.newText}>NEW</Text>
            </View>
          )} */}
        </View>

        <Text style={styles.date}>{date}</Text>

        <View style={styles.typeContainer}>
          {documentType && (
            <>
              <Feather
                name={documentType === "purchase" ? "arrow-down-left" : "arrow-up-right"}
                size={12}
                color={documentType === "purchase" ? "#5856D6" : "#FF9500"}
              />
              <Text style={[styles.typeText, { color: documentType === "purchase" ? "#5856D6" : "#FF9500" }]}>
                {documentType === "purchase" ? "Purchase" : "Sale"}
              </Text>
            </>
          )}

          {documentSubtype && (
            <View style={styles.subtypeBadge}>
              <Text style={styles.subtypeText}>{documentSubtype}</Text>
            </View>
          )}

          {/* Make the Send button more prominent */}
          {onSend && (
            <TouchableOpacity style={styles.sendButton} onPress={onSend}>
              <Send size={14} color="#fff" />
              <Text style={styles.sendButtonText}>Send to Server</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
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
  thumbnailContainer: {
    position: "relative",
    marginRight: 12,
  },
  thumbnail: {
    width: 60,
    height: 80,
    borderRadius: 6,
  },
  pdfBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pdfText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  content: {
    flex: 1,
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    flex: 1,
    color: "#333",
  },
  date: {
    fontSize: 14,
    color: "#666",
    marginBottom: 6,
  },
  typeContainer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
  },
  typeText: {
    fontSize: 12,
    marginLeft: 4,
    fontWeight: "500",
    marginRight: 8,
  },
  subtypeBadge: {
    backgroundColor: "#f0f0f0",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  subtypeText: {
    fontSize: 11,
    color: "#666",
    fontWeight: "500",
  },
  newBadge: {
    backgroundColor: "#FF3B30",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 8,
  },
  newText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  // Updated styles for the send button
  sendButton: {
    backgroundColor: "#007AFF",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginLeft: "auto", // This pushes the button to the right end
    marginTop: 5,
  },
  sendButtonText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 4,
  },
})

export default DocumentItem
