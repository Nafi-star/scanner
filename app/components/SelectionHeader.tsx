import { View, TouchableOpacity, Text, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface SelectionHeaderProps {
  selectedCount: number
  onClose: () => void
  onSendSelected: () => void
  isSending: boolean
}

export default function SelectionHeader({ selectedCount, onClose, onSendSelected, isSending }: SelectionHeaderProps) {
  return (
    <View style={styles.selectionHeader}>
      <View style={styles.selectionHeaderLeft}>
        <TouchableOpacity style={styles.selectionCloseButton} onPress={onClose}>
          <Ionicons name="close-outline" size={24} color="#007AFF" />
        </TouchableOpacity>
        <Text style={styles.selectionHeaderTitle}>{selectedCount} selected</Text>
      </View>

      <TouchableOpacity
        style={[styles.sendSelectedButton, (selectedCount === 0 || isSending) && styles.disabledButton]}
        onPress={onSendSelected}
        disabled={selectedCount === 0 || isSending}
      >
        <Ionicons name="paper-plane-outline" size={20} color="#fff" />
        <Text style={styles.sendSelectedButtonText}>{isSending ? "Sending..." : "Send"}</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  selectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fff",
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 3,
  },
  selectionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  selectionCloseButton: {
    marginRight: 15,
  },
  selectionHeaderTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  sendSelectedButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007AFF",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  sendSelectedButtonText: {
    color: "#fff",
    fontWeight: "600",
    marginLeft: 8,
  },
  disabledButton: {
    opacity: 0.5,
  },
})
