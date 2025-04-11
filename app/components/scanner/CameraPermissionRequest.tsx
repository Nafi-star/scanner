import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from "react-native"
import { Camera } from "lucide-react-native"

interface CameraPermissionRequestProps {
  requestPermission: () => void
  animateButtonPress: () => void
  loading?: boolean
}

export default function CameraPermissionRequest({
  requestPermission,
  animateButtonPress,
  loading = false,
}: CameraPermissionRequestProps) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>{loading ? "Loading Camera..." : "Camera Access Required"}</Text>
        {!loading && (
          <TouchableOpacity
            style={styles.coolButton}
            onPress={() => {
              animateButtonPress()
              requestPermission()
            }}
          >
            <Camera color="#fff" width={20} height={20} style={styles.buttonIcon} />
            <Text style={styles.coolButtonText}>Enable Camera</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  coolButton: {
    backgroundColor: "#007AFF",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  coolButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  buttonIcon: {
    marginRight: 8,
  },
})
