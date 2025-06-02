import { View, Text, Modal, TextInput, TouchableOpacity, StyleSheet } from "react-native"

interface CompanyRenameModalProps {
  visible: boolean
  companyName: string
  onNameChange: (name: string) => void
  onSave: () => void
  onCancel: () => void
}

export default function CompanyRenameModal({
  visible,
  companyName,
  onNameChange,
  onSave,
  onCancel,
}: CompanyRenameModalProps) {
  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={onCancel}>
      <View style={styles.modalOverlay}>
        <View style={styles.renameModalContent}>
          <Text style={styles.renameModalTitle}>Rename Company</Text>

          <TextInput
            style={styles.renameInput}
            value={companyName}
            onChangeText={onNameChange}
            placeholder="Enter company name"
            autoFocus
          />

          <View style={styles.renameModalButtons}>
            <TouchableOpacity style={[styles.renameModalButton, styles.cancelButton]} onPress={onCancel}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.renameModalButton, styles.saveButton]} onPress={onSave}>
              <Text style={styles.saveButtonText}>Save</Text>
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
  renameModalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "80%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  renameModalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  renameInput: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  renameModalButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  renameModalButton: {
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
  saveButton: {
    backgroundColor: "#007AFF",
    marginLeft: 8,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
})
