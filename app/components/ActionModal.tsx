import { View, Text, Modal, StyleSheet, TouchableOpacity, TouchableWithoutFeedback } from "react-native"
import { Feather } from "@expo/vector-icons"

interface ActionModalProps {
  visible: boolean
  onClose: () => void
  onPreview: () => void
  onShare?: () => void
  onDelete: () => void
  documentTitle: string
}

const ActionModal = ({ visible, onClose, onPreview, onShare, onDelete, documentTitle }: ActionModalProps) => {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <View style={styles.modalContent}>
              <Text style={styles.title}>{documentTitle}</Text>

              <TouchableOpacity style={styles.actionButton} onPress={onPreview}>
                <Feather name="eye" size={22} color="#007AFF" />
                <Text style={styles.actionText}>Open</Text>
              </TouchableOpacity>

              {onShare && (
                <TouchableOpacity style={styles.actionButton} onPress={onShare}>
                  <Feather name="share" size={22} color="#007AFF" />
                  <Text style={styles.actionText}>Share</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.actionButton} onPress={onDelete}>
                <Feather name="trash-2" size={22} color="#FF3B30" />
                <Text style={[styles.actionText, { color: "#FF3B30" }]}>Delete</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "80%",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 20,
    alignItems: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    width: "100%",
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  actionText: {
    fontSize: 16,
    marginLeft: 12,
    color: "#007AFF",
  },
  cancelButton: {
    marginTop: 16,
    paddingVertical: 12,
    width: "100%",
    alignItems: "center",
  },
  cancelText: {
    fontSize: 16,
    color: "#999",
    fontWeight: "500",
  },
})

export default ActionModal
