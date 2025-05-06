"use client"
import { View, Text, StyleSheet, Image, TouchableOpacity, SafeAreaView, StatusBar, Dimensions } from "react-native"
import { useRouter } from "expo-router"
import { ArrowRight } from "lucide-react-native"

const { width, height } = Dimensions.get("window")

export default function GetStartedScreen() {
  const router = useRouter()

  const handleGetStarted = () => {
    router.push("/auth")
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.content}>
        <Image
          source={{ uri: "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=500" }}
          style={styles.logo}
        />

        <Text style={styles.title}>Document Scanner</Text>
        <Text style={styles.subtitle}>Scan, organize, and manage all your documents in one place</Text>

        <View style={styles.features}>
          <View style={styles.featureItem}>
            <View style={styles.featureIcon}>
              <Text style={styles.featureIconText}>📷</Text>
            </View>
            <View style={styles.featureContent}>
              <Text style={styles.featureTitle}>Quick Scanning</Text>
              <Text style={styles.featureDescription}>Scan documents with a single tap</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <View style={styles.featureIcon}>
              <Text style={styles.featureIconText}>🔍</Text>
            </View>
            <View style={styles.featureContent}>
              <Text style={styles.featureTitle}>Smart Organization</Text>
              <Text style={styles.featureDescription}>Automatically categorize your documents</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <View style={styles.featureIcon}>
              <Text style={styles.featureIconText}>🔒</Text>
            </View>
            <View style={styles.featureContent}>
              <Text style={styles.featureTitle}>Secure Storage</Text>
              <Text style={styles.featureDescription}>Keep your documents safe and accessible</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.getStartedButton} onPress={handleGetStarted}>
          <Text style={styles.getStartedText}>Get Started</Text>
          <ArrowRight color="#fff" size={20} />
        </TouchableOpacity>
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
    alignItems: "center",
    paddingHorizontal: width * 0.06,
    paddingTop: height * 0.08,
    justifyContent: "center",
  },
  logo: {
    width: width * 0.3,
    height: width * 0.3,
    borderRadius: width * 0.15,
    marginBottom: height * 0.04,
  },
  title: {
    fontSize: width * 0.07,
    fontFamily: "Inter_700Bold",
    marginBottom: height * 0.01,
    color: "#333",
    textAlign: "center",
  },
  subtitle: {
    fontSize: width * 0.04,
    fontFamily: "Inter_400Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: height * 0.05,
    lineHeight: width * 0.055,
    paddingHorizontal: width * 0.05,
  },
  features: {
    width: "100%",
    marginTop: height * 0.02,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: height * 0.03,
    paddingHorizontal: width * 0.02,
  },
  featureIcon: {
    width: width * 0.12,
    height: width * 0.12,
    borderRadius: width * 0.06,
    backgroundColor: "#f0f8ff",
    justifyContent: "center",
    alignItems: "center",
    marginRight: width * 0.04,
  },
  featureIconText: {
    fontSize: width * 0.06,
  },
  featureContent: {
    flex: 1,
  },
  featureTitle: {
    fontSize: width * 0.045,
    fontFamily: "Inter_600SemiBold",
    marginBottom: height * 0.005,
    color: "#333",
  },
  featureDescription: {
    fontSize: width * 0.035,
    fontFamily: "Inter_400Regular",
    color: "#666",
    lineHeight: width * 0.05,
  },
  footer: {
    padding: width * 0.06,
    paddingBottom: height * 0.05,
  },
  getStartedButton: {
    backgroundColor: "#007AFF",
    paddingVertical: height * 0.02,
    borderRadius: width * 0.03,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  getStartedText: {
    color: "#fff",
    fontSize: width * 0.045,
    fontFamily: "Inter_600SemiBold",
    marginRight: width * 0.02,
  },
})