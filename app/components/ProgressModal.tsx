import { View, Text, Modal, ActivityIndicator, StyleSheet } from "react-native"

interface ProgressModalProps {
  visible: boolean
  status: string
  currentFile: number
  totalFiles: number
}

export default function ProgressModal({ visible, status, currentFile, totalFiles }: ProgressModalProps) {
  return (
    <Modal visible={visible} transparent={true} animationType="fade" onRequestClose={() => {}}>
      <View style={styles.modalOverlay}>
        <View style={styles.progressModalContent}>
          <Text style={styles.progressModalTitle}>Sending Documents</Text>

          <ActivityIndicator size="large" color="#007AFF" style={styles.progressIndicator} />

          <Text style={styles.progressText}>{status}</Text>

          <Text style={styles.progressCounter}>
            {currentFile} of {totalFiles}
          </Text>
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
  progressModalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    width: "80%",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  progressModalTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: 20,
    textAlign: "center",
  },
  progressIndicator: {
    marginVertical: 20,
  },
  progressText: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginBottom: 10,
  },
  progressCounter: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
})
