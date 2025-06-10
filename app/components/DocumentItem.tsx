import { View, TouchableOpacity, Text, Image, ActivityIndicator, StyleSheet } from "react-native"
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons"

export interface SavedDocument {
  id: string
  title: string
  date: string
  thumbnail: string
  documentType: "purchase" | "sale" | "others" | undefined
  path?: string
  isPdf?: boolean
  isNew?: boolean
  timestamp?: number
  documentSubtype?: string
  companyName?: string
  companyId?: number
  documentSize?: string
  status?: {
    inDatabase: boolean
    recorded: boolean
    reported: boolean
  }
  taxPeriod?: number
  isSent?: boolean
  sentAt?: number
}

interface DocumentItemProps {
  document: SavedDocument
  isSelected: boolean
  selectionMode: boolean
  sendingDocumentId: string | null
  onPress: (document: SavedDocument) => void
  onLongPress: (documentId: string) => void
  onSend: (document: SavedDocument) => void
  onMenuPress: (documentId: string) => void
}

export default function DocumentItem({
  document,
  isSelected,
  selectionMode,
  sendingDocumentId,
  onPress,
  onLongPress,
  onSend,
  onMenuPress,
}: DocumentItemProps) {
  const isOthersType = document.documentType === "others"
  const isSent = document.isSent

  // Format the date and time
  const dateObj = new Date(document.timestamp || Date.now())
  const formattedTime = dateObj.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })

  // Format sent time if available
  const sentTime = document.sentAt
    ? new Date(document.sentAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : null
   
  const sentDate = document.sentAt
    ? new Date(document.sentAt).toLocaleDateString([], {
        year: 'numeric',
        month: 'short', // or 'long' or '2-digit'
        day: '2-digit',
      })
    : null
   

  const documentSize = document.documentSize || "1.2 MB"
  const documentStatus = document.status || {
    inDatabase: true,
    recorded: Math.random() > 0.3,
    reported: Math.random() > 0.6,
  }

  return (
    <TouchableOpacity
      style={styles.documentContainer}
      onPress={() => onPress(document)}
      onLongPress={() => onLongPress(document.id)}
      activeOpacity={0.7}
      delayLongPress={300}
    >
      {selectionMode && (
        <View style={styles.selectionIndicator}>
          {isOthersType || isSent ? (
            <Ionicons name="close-outline" size={24} color="#999" />
          ) : isSelected ? (
            <Ionicons name="checkmark-circle" size={24} color="#007AFF" />
          ) : (
            <Ionicons name="ellipse-outline" size={24} color="#999" />
          )}
        </View>
      )}

      <View
        style={[
          styles.documentWrapper,
          selectionMode && styles.documentWrapperWithSelection,
          selectionMode && (isOthersType || isSent) && styles.documentWrapperDisabled,
        ]}
      >
        <View style={[styles.documentCard, isSent && styles.documentCardSent]}>
          <View style={styles.documentCardContent}>
            <Image source={{ uri: document.thumbnail }} style={styles.documentThumbnail} />

            <View style={styles.documentInfo}>
              <View style={styles.documentTitleRow}>
                <Text style={styles.documentTitle} numberOfLines={1}>
                  {document.title}
                </Text>
              </View>

              <View style={styles.documentDetailsRow}>
                <Text style={styles.documentSize}>{documentSize}</Text>
                <Text style={styles.documentDate}>{document.date}</Text>
                <Text style={styles.documentTime}>{formattedTime}</Text>
              </View>

              {isSent && sentTime && (
                <View style={styles.sentInfoRow}>
                  <Ionicons name="time-outline" size={12} color="#28a745" />
                  <Text style={styles.sentTimeText}>Sent at {sentDate} {sentTime}</Text>
                </View>
              )}

              <View style={styles.statusIndicators}>
                {/* <View style={styles.statusItem}>
                  <MaterialCommunityIcons
                    name="database-outline"
                    size={16}
                    color={documentStatus.inDatabase ? "#ccc" : "#ccc"}
                  />
                </View>
                <View style={styles.statusItem}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={documentStatus.recorded ? "#ccc" : "#ccc"}
                  />
                </View>
                <View style={styles.statusItem}>
                  <MaterialCommunityIcons
                    name="file-document-outline"
                    size={16}
                    color={documentStatus.reported ? "#ccc" : "#ccc"}
                  />
                </View> */}
                <View style={styles.documentTitleRow}>
                <Text style={{fontStyle:"italic"}} numberOfLines={1}>
                {document.documentType}- {document.documentSubtype}
                </Text>
              </View>
              </View>
            </View>
          </View>
        </View>
      </View>

      {!selectionMode && (
        <View style={styles.actionsContainer}>
          {isSent ? (
            <View style={styles.sentIndicator}>
              <Ionicons name="checkmark-circle" size={20} color="#28a745" />
            </View>
          ) : (
            <TouchableOpacity
              style={styles.sendButton}
              onPress={() => onSend(document)}
              disabled={sendingDocumentId !== null}
            >
              {sendingDocumentId === document.id ? (
                <ActivityIndicator size={20} color="#007AFF" />
              ) : (
                <Ionicons
                  name="paper-plane-outline"
                  size={20}
                  color={sendingDocumentId !== null && sendingDocumentId !== document.id ? "#ccc" : "#007AFF"}
                />
              )}
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.menuButton} onPress={() => onMenuPress(document.id)}>
            <Ionicons name="ellipsis-vertical" size={20} color="#666" />
          </TouchableOpacity>
        </View>
      )}
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  documentContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    position: "relative",
  },
  documentWrapper: {
    flex: 1,
  },
  documentWrapperWithSelection: {
    marginLeft: 10,
  },
  documentWrapperDisabled: {
    opacity: 0.6,
  },
  selectionIndicator: {
    width: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  documentCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 4,
    width: "100%",
  },
  documentCardSent: {
    backgroundColor: "#f8fff8",
    borderLeftWidth: 4,
    borderLeftColor: "#28a745",
  },
  documentCardContent: {
    flexDirection: "row",
    padding: 14,
    alignItems: "center",
  },
  documentThumbnail: {
    width: 50,
    height: 70,
    borderRadius: 8,
    marginRight: 14,
  },
  documentInfo: {
    flex: 1,
    justifyContent: "center",
  },
  documentTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  documentTitle: {
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
    color: "#333",
    flex: 1,
    marginRight: 8,
  },
  documentDetailsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  documentSize: {
    fontSize: 12,
    color: "#666",
    marginRight: 12,
  },
  documentDate: {
    fontSize: 12,
    color: "#666",
    marginRight: 8,
  },
  documentTime: {
    fontSize: 12,
    color: "#666",
  },
  sentInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  sentTimeText: {
    fontSize: 12,
    color: "#28a745",
    marginLeft: 4,
    fontWeight: "500",
  },
  statusIndicators: {
    flexDirection: "row",
    alignItems: "center",
  },
  statusItem: {
    marginRight: 12,
  },
  actionsContainer: {
    flexDirection: "row",
    alignItems: "center",
    position: "relative",
  },
  sendButton: {
    padding: 8,
    borderRadius: 20,
  },
  sentIndicator: {
    padding: 8,
    borderRadius: 20,
  },
  menuButton: {
    padding: 8,
    borderRadius: 20,
  },
})
