"use client"

import { useState, useRef } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Alert,
} from "react-native"
import { CameraView, type CameraType, useCameraPermissions } from "expo-camera"
import { useRouter } from "expo-router"
import * as FileSystem from "expo-file-system"

const { width } = Dimensions.get("window")

// const GOOGLE_CLOUD_API_KEY = "AIzaSyC5W__hlPGI3Kq_zzZDsKwBF2Y_spcNdS8"

const performOCR = async (imageUri: string): Promise<string> => {
  try {
    const apiUrl = "https://api.ocr.space/parse/image";
    const apiKey = "K82500629388957"; // Replace with your actual key

    const formData = new FormData();

    // Append necessary parameters
    formData.append("apikey", apiKey);
    formData.append("language", "eng");
    formData.append("isOverlayRequired", "false");
    formData.append("scale", "true");
    formData.append("OCREngine", "2");

    // Prepare image file for upload
    const imageFile = {
      uri: imageUri,
      type: "image/jpeg", // or image/png depending on your image
      name: "image.jpg",
    } as any;

    formData.append("file", imageFile);

    // Send POST request to OCR.Space API
    const response = await fetch(apiUrl, {
      method: "POST",
      body: formData,
      headers: {
        Accept: "application/json",
      },
    });

    const result = await response.json();

    // Check for errors in response
    if (result.IsErroredOnProcessing) {
      console.error("OCR Error:", result.ErrorMessage);
      return `OCR Error: ${result.ErrorMessage?.join(", ") || "Unknown error"}`;
    }

    const parsedText = result.ParsedResults?.[0]?.ParsedText || "No text detected";
    return parsedText.trim();
  } catch (error: any) {
    console.error("Exception during OCR:", error);
    return `Error: ${error.message || "Unknown error occurred"}`;
  }
};


export default function ScanScreen() {
  const router = useRouter()
  const [permission, requestPermission] = useCameraPermissions()
  const [type, setType] = useState<CameraType>("back")
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [recognizedText, setRecognizedText] = useState<string>("")
  const [isProcessing, setIsProcessing] = useState(false)
  const cameraRef = useRef(null)

  const processImage = async (uri: string) => {
    try {
      setIsProcessing(true)

      // Log the image URI for debugging
      console.log("Processing image:", uri)

      // Perform OCR on the image
      const extractedText = await performOCR(uri)
      setRecognizedText(extractedText)

      setIsProcessing(false)
    } catch (error) {
      console.error("Error processing image:", error)
      setIsProcessing(false)
      setRecognizedText(`Error processing image: ${error.message}`)
      Alert.alert("Error", "Failed to process image. Please try again.")
    }
  }

  const takePicture = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8, // Reduced quality for smaller file size
        })
        setCapturedImage(photo.uri)
        await processImage(photo.uri)
      } catch (error) {
        console.error("Failed to take picture:", error)
        Alert.alert("Error", "Failed to take picture. Please try again.")
      }
    }
  }

  const retake = () => {
    setCapturedImage(null)
    setRecognizedText("")
  }

  if (!permission) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Loading Camera...</Text>
      </View>
    )
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Camera Access Required</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Enable Camera</Text>
        </TouchableOpacity>
      </View>
    )
  }

  if (capturedImage) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: capturedImage }} style={styles.preview} />

        {isProcessing ? (
          <View style={styles.processingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.processingText}>Extracting text from image...</Text>
          </View>
        ) : (
          <View style={styles.resultContainer}>
            <Text style={styles.resultTitle}>Recognized Text:</Text>
            <ScrollView style={styles.textContainer}>
              <Text style={styles.recognizedText}>{recognizedText || "No text detected"}</Text>
            </ScrollView>
            <TouchableOpacity style={styles.button} onPress={retake}>
              <Text style={styles.buttonText}>Take Another Picture</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    )
  }

  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} type={type}>
        <View style={styles.overlay}>
          <View style={styles.scanFrame} />
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            style={styles.flipButton}
            onPress={() => setType((current) => (current === "back" ? "front" : "back"))}
          >
            <Text style={styles.flipText}>Flip</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
            <View style={styles.captureInner} />
          </TouchableOpacity>
        </View>
      </CameraView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: "#000",
  },
  camera: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  scanFrame: {
    width: width * 0.8,
    height: width * 1.1,
    borderWidth: 2,
    borderColor: "#fff",
    borderRadius: 12,
    backgroundColor: "transparent",
  },
  controls: {
    flex: 1,
    backgroundColor: "transparent",
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 20,
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  flipButton: {
    alignSelf: "flex-end",
    padding: 15,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: 8,
  },
  flipText: {
    fontSize: 16,
    color: "#fff",
    fontFamily: "Inter_600SemiBold",
  },
  captureButton: {
    alignSelf: "flex-end",
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "rgba(255,255,255,0.3)",
    justifyContent: "center",
    alignItems: "center",
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#fff",
  },
  preview: {
    flex: 1,
    width: "100%",
    height: "100%",
    resizeMode: "contain",
  },
  processingContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(255,255,255,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  processingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  resultContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(255,255,255,0.95)",
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  resultTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 10,
  },
  textContainer: {
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    padding: 15,
    maxHeight: 300,
    marginBottom: 20,
  },
  recognizedText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_600SemiBold",
    marginTop: 24,
    marginBottom: 12,
    textAlign: "center",
  },
  button: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
})
