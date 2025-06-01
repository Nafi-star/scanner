import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, Modal, Animated, Dimensions } from "react-native"
import { Ionicons } from "@expo/vector-icons"

type DeleteConfirmModalProps = {
  visible: boolean
  onClose: () => void
  onConfirm: () => void
  documentTitle: string
}

const { height } = Dimensions.get("window")

export default function DeleteConfirmModal({
  visible,
  onClose,
  onConfirm,
  documentTitle,
}: DeleteConfirmModalProps) {
  const [animation] = React.useState(new Animated.Value(0))

  React.useEffect(() => {
    if (visible) {
      Animated.spring(animation, {
        toValue: 1,
        useNativeDriver: true,
        tension: 65,
        friction: 8,
      }).start()
    } else {
      Animated.timing(animation, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start()
    }
  }, [visible])

  const translateY = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [height, 0],
  })

  return (
    <Modal visible={visible} transparent animationType="none">
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1} />
        <Animated.View
          style={[
            styles.modalContainer,
            {
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.warningIcon}>
          <Ionicons name="warning-outline" size={32} color="#FF3B30" />
          </View>
          <Text style={styles.title}>Delete Document?</Text>
          <Text style={styles.subtitle}>
            Are you sure you want to delete "{documentTitle}"? This action cannot be undone.
          </Text>

          <View style={styles.buttonsContainer}>
            <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteButton} onPress={onConfirm}>
              <Text style={styles.deleteText}>Delete</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalContainer: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    width: "85%",
    alignItems: "center",
  },
  warningIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(255, 59, 48, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 24,
    fontFamily: "Inter_400Regular",
  },
  buttonsContainer: {
    flexDirection: "row",
    width: "100%",
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 15,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    marginRight: 8,
  },
  cancelText: {
    fontSize: 16,
    color: "#007AFF",
    fontFamily: "Inter_600SemiBold",
  },
  deleteButton: {
    flex: 1,
    paddingVertical: 15,
    alignItems: "center",
    backgroundColor: "#FF3B30",
    borderRadius: 12,
    marginLeft: 8,
  },
  deleteText: {
    fontSize: 16,
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
  },
})
