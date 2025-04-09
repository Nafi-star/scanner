import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, Modal, Animated, Dimensions } from "react-native"
import { Eye, Trash2 } from "lucide-react-native"

type ActionModalProps = {
  visible: boolean
  onClose: () => void
  onPreview: () => void
  onDelete: () => void
  documentTitle: string
}

const { height } = Dimensions.get("window")

export default function ActionModal({ visible, onClose, onPreview, onDelete, documentTitle }: ActionModalProps) {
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
          <View style={styles.handle} />
          <Text style={styles.title}>Document Actions</Text>
          <Text style={styles.subtitle} numberOfLines={1} ellipsizeMode="middle">
            {documentTitle}
          </Text>

          <View style={styles.actionsContainer}>
            <TouchableOpacity style={styles.actionButton} onPress={onPreview}>
              <View style={[styles.iconContainer, { backgroundColor: "#007AFF" }]}>
                <Eye size={24} color="#fff" />
              </View>
              <Text style={styles.actionText}>Preview</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionButton} onPress={onDelete}>
              <View style={[styles.iconContainer, { backgroundColor: "#FF3B30" }]}>
                <Trash2 size={24} color="#fff" />
              </View>
              <Text style={[styles.actionText, { color: "#FF3B30" }]}>Delete</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
  },
  modalContainer: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 30,
    alignItems: "center",
  },
  handle: {
    width: 40,
    height: 5,
    backgroundColor: "#E0E0E0",
    borderRadius: 3,
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 24,
    fontFamily: "Inter_400Regular",
    maxWidth: "80%",
  },
  actionsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginBottom: 30,
  },
  actionButton: {
    alignItems: "center",
    width: 100,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  actionText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  cancelButton: {
    paddingVertical: 15,
    width: "100%",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
  },
  cancelText: {
    fontSize: 18,
    color: "#007AFF",
    fontFamily: "Inter_600SemiBold",
  },
})
