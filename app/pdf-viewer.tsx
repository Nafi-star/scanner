"use client"

import { useState, useRef } from "react"
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Animated, Dimensions } from "react-native"
import { Stack, useLocalSearchParams, useRouter } from "expo-router"
import { ArrowLeft, Share2 } from "lucide-react-native"
import * as Sharing from "expo-sharing"
import { WebView } from "react-native-webview"

const { width } = Dimensions.get("window")

export default function PDFViewerScreen() {
  const router = useRouter()
  const { uri, title } = useLocalSearchParams<{ uri: string; title: string }>()
  const [isLoading, setIsLoading] = useState(true)
  const [headerVisible, setHeaderVisible] = useState(true)
  const headerAnimation = useRef(new Animated.Value(1)).current

  const toggleHeader = () => {
    setHeaderVisible(!headerVisible)
    Animated.timing(headerAnimation, {
      toValue: headerVisible ? 0 : 1,
      duration: 300,
      useNativeDriver: true,
    }).start()
  }

  const shareDocument = async () => {
    if (uri) {
      try {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(uri)
        }
      } catch (error) {
        console.error("Error sharing document:", error)
      }
    }
  }

  const headerTranslateY = headerAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 0],
  })

  if (!uri) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>No PDF file specified</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.back()}>
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    )
  }

  // Create a WebView-compatible source for the PDF
  const htmlContent = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
      <style>
        body, html {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background-color: #f5f5f5;
        }
        iframe {
          width: 100%;
          height: 100%;
          border: none;
        }
      </style>
    </head>
    <body>
      <iframe src="file://${uri}" type="application/pdf" width="100%" height="100%"></iframe>
    </body>
    </html>
  `

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.header,
            {
              transform: [{ translateY: headerTranslateY }],
            },
          ]}
        >
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="middle">
            {title || "PDF Viewer"}
          </Text>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.headerButton} onPress={shareDocument}>
              <Share2 size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.loadingText}>Loading PDF...</Text>
          </View>
        )}

        <TouchableOpacity activeOpacity={1} onPress={toggleHeader} style={styles.webviewContainer}>
          <WebView
            source={{ html: htmlContent }}
            style={styles.webview}
            onLoadStart={() => setIsLoading(true)}
            onLoadEnd={() => setIsLoading(false)}
            originWhitelist={["*"]}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            startInLoadingState={true}
            renderError={(errorName) => (
              <View style={styles.errorContainer}>
                <Text style={styles.errorText}>Error loading PDF</Text>
                <Text style={styles.errorSubtext}>{errorName}</Text>
                <TouchableOpacity style={styles.button} onPress={() => router.back()}>
                  <Text style={styles.buttonText}>Go Back</Text>
                </TouchableOpacity>
              </View>
            )}
          />
        </TouchableOpacity>
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000",
  },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 100,
    paddingTop: 50,
    paddingHorizontal: 16,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 10,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
    textAlign: "center",
    marginHorizontal: 10,
  },
  headerActions: {
    flexDirection: "row",
  },
  headerButton: {
    padding: 8,
    marginLeft: 8,
  },
  backButton: {
    padding: 8,
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: "#fff",
  },
  webview: {
    flex: 1,
  },
  loadingContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    zIndex: 5,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#fff",
  },
  errorText: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
  },
  errorSubtext: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
    fontFamily: "Inter_400Regular",
  },
  button: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
})
