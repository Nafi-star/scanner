import { View, Text, Modal, TouchableOpacity, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface CompanyDeleteModalProps {
  visible: boolean
  companyName: string
  documentCount: number
  onConfirm: () => void
  onCancel: () => void
}

export default function CompanyDeleteModal({
  visible,
  companyName,
  documentCount,
  onConfirm,
  onCancel,
}: CompanyDeleteModalProps) {
  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.deleteModalContent}>
          <View style={styles.iconContainer}>
            <Ionicons name="warning-outline" size={48} color="#FF3B30" />
          </View>

          <Text style={styles.deleteModalTitle}>Delete Company</Text>

          <Text style={styles.deleteModalMessage}>
            Are you sure you want to delete "{companyName}" and all its document(s)?
          </Text>

          <Text style={styles.deleteModalWarning}>
            This action cannot be undone. All documents will be permanently deleted from your device.
          </Text>

          <View style={styles.deleteModalButtons}>
            <TouchableOpacity style={[styles.deleteModalButton, styles.cancelButton]} onPress={onCancel}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.deleteModalButton, styles.deleteButton]} onPress={onConfirm}>
              <Text style={styles.deleteButtonText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  deleteModalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "85%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  iconContainer: {
    marginBottom: 16,
  },
  deleteModalTitle: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 12,
    textAlign: "center",
    color: "#333",
  },
  deleteModalMessage: {
    fontSize: 16,
    marginBottom: 12,
    textAlign: "center",
    color: "#333",
    lineHeight: 22,
  },
  deleteModalWarning: {
    fontSize: 14,
    marginBottom: 24,
    textAlign: "center",
    color: "#666",
    lineHeight: 20,
  },
  deleteModalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  deleteModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  cancelButton: {
    backgroundColor: "#f2f2f2",
    marginRight: 8,
  },
  cancelButtonText: {
    color: "#666",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButton: {
    backgroundColor: "#FF3B30",
    marginLeft: 8,
  },
  deleteButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
})
