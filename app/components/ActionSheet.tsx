import { View, TouchableOpacity, Text, Animated, Platform, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import type { SavedDocument } from "./DocumentItem"

interface ActionSheetProps {
  visible: boolean
  document: SavedDocument | null
  animation: Animated.Value
  onClose: () => void
  onRename: (document: SavedDocument) => void
  onShare: (document: SavedDocument) => void
  onDelete: (document: SavedDocument) => void
}

export default function ActionSheet({
  visible,
  document,
  animation,
  onClose,
  onRename,
  onShare,
  onDelete,
}: ActionSheetProps) {
  if (!visible) return null

  return (
    <Animated.View
      style={[
        styles.actionSheet,
        {
          transform: [{ translateY: animation }],
        },
      ]}
    >
      <TouchableOpacity style={styles.actionSheetOverlay} activeOpacity={1} onPress={onClose} />
      <View style={styles.actionSheetContent}>
        <View style={styles.actionSheetHeader}>
          <View style={styles.actionSheetHandle} />
          {document && <Text style={styles.actionSheetTitle}>{document.title}</Text>}
        </View>

        {/* <TouchableOpacity
          style={styles.actionSheetItem}
          onPress={() => {
            if (document) onRename(document)
          }}
        >
          <Ionicons name="create-outline" size={22} color="#007AFF" />
          <Text style={styles.actionSheetItemText}>Rename</Text>
        </TouchableOpacity> */}

        <TouchableOpacity
          style={styles.actionSheetItem}
          onPress={() => {
            if (document) onShare(document)
            onClose()
          }}
        >
          <Ionicons name="share-outline" size={22} color="#007AFF" />
          <Text style={styles.actionSheetItemText}>Share</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionSheetItem, styles.actionSheetItemDanger]}
          onPress={() => {
            if (document) onDelete(document)
            onClose()
          }}
        >
          <Ionicons name="trash-outline" size={22} color="#FF3B30" />
          <Text style={[styles.actionSheetItemText, styles.actionSheetItemTextDanger]}>Delete</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionSheetCancelButton} onPress={onClose}>
          <Text style={styles.actionSheetCancelText}>Cancel</Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  actionSheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "100%",
    zIndex: 1000,
  },
  actionSheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  actionSheetContent: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: Platform.OS === "ios" ? 40 : 20,
    paddingTop: 10,
  },
  actionSheetHeader: {
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    marginBottom: 10,
  },
  actionSheetHandle: {
    width: 40,
    height: 5,
    backgroundColor: "#e0e0e0",
    borderRadius: 3,
    marginBottom: 10,
  },
  actionSheetTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
    marginBottom: 5,
  },
  actionSheetItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  actionSheetItemText: {
    fontSize: 17,
    color: "#007AFF",
    marginLeft: 15,
  },
  actionSheetItemDanger: {
    borderBottomWidth: 0,
  },
  actionSheetItemTextDanger: {
    color: "#FF3B30",
  },
  actionSheetCancelButton: {
    marginTop: 10,
    paddingVertical: 16,
    alignItems: "center",
    backgroundColor: "#f9f9f9",
  },
  actionSheetCancelText: {
    fontSize: 17,
    fontWeight: "600",
    color: "#007AFF",
  },
})
