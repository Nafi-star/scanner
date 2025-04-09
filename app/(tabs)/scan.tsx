'use client';

import { useEffect, useRef, useState } from 'react';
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
} from 'react-native';
import { CameraView, useCameraPermissions, type CameraType } from 'expo-camera';
import { useRouter } from 'expo-router';

const { width } = Dimensions.get('window');

const performOCR = async (imageUri: string): Promise<string> => {
  try {
    const apiUrl = 'https://api.ocr.space/parse/image';
    const apiKey = 'K82500629388957';

    const formData = new FormData();
    formData.append('apikey', apiKey);
    formData.append('language', 'eng');
    formData.append('isOverlayRequired', 'false');
    formData.append('scale', 'true');
    formData.append('OCREngine', '2');
    formData.append('file', {
      uri: imageUri,
      type: 'image/jpeg',
      name: 'image.jpg',
    } as any);

    const response = await fetch(apiUrl, {
      method: 'POST',
      body: formData,
      headers: {
        Accept: 'application/json',
      },
    });

    const result = await response.json();
    if (result.IsErroredOnProcessing) {
      return `OCR Error: ${result.ErrorMessage?.join(', ') || 'Unknown error'}`;
    }

    return result.ParsedResults?.[0]?.ParsedText?.trim() || 'No text detected';
  } catch (error: any) {
    return `Error: ${error.message || 'Unknown error occurred'}`;
  }
};

export default function ScanScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [recognizedText, setRecognizedText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const cameraRef = useRef(null);

  useEffect(() => {
    // Reset selection when screen opens
    setSelectedType(null);
    setCapturedImage(null);
    setRecognizedText('');
  }, []);

  const takePicture = async () => {
    if (cameraRef.current) {
      try {
        const photo = await cameraRef.current.takePictureAsync({
          quality: 0.8,
        });
        setCapturedImage(photo.uri);
        await processImage(photo.uri);
      } catch (error) {
        Alert.alert('Error', 'Failed to take picture. Please try again.');
      }
    }
  };

  const processImage = async (uri: string) => {
    try {
      setIsProcessing(true);
      const text = await performOCR(uri);
      setRecognizedText(text);
    } catch (error: any) {
      setRecognizedText(`Error processing image: ${error.message}`);
      Alert.alert('Error', 'Failed to process image.');
    } finally {
      setIsProcessing(false);
    }
  };

  const retake = () => {
    setCapturedImage(null);
    setRecognizedText('');
  };

  const handleSelectType = (type: string) => {
    setSelectedType(type);
  };

  // STEP 1: Type Selection UI
  if (!selectedType) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Select Document Type</Text>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Purchase</Text>
          {['Invoice', 'Bill', 'Other'].map((t) => (
            <TouchableOpacity
              key={`purchase-${t}`}
              style={styles.button}
              onPress={() => handleSelectType(`Purchase - ${t}`)}
            >
              <Text style={styles.buttonText}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sale</Text>
          {['Invoice', 'Bill', 'Other'].map((t) => (
            <TouchableOpacity
              key={`sale-${t}`}
              style={styles.button}
              onPress={() => handleSelectType(`Sale - ${t}`)}
            >
              <Text style={styles.buttonText}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  // STEP 2: Handle permission
  if (!permission) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Loading Camera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Camera Access Required</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Enable Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // STEP 3: Show result
  if (capturedImage) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: capturedImage }} style={styles.preview} />

        {isProcessing ? (
          <View style={styles.processingContainer}>
            <ActivityIndicator size="large" color="#007AFF" />
            <Text style={styles.processingText}>Extracting text...</Text>
          </View>
        ) : (
          <View style={styles.resultContainer}>
            <Text style={styles.resultTitle}>Recognized Text:</Text>
            <ScrollView style={styles.textContainer}>
              <Text style={styles.recognizedText}>{recognizedText}</Text>
            </ScrollView>
            <TouchableOpacity style={styles.button} onPress={retake}>
              <Text style={styles.buttonText}>Take Another Picture</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // STEP 4: Camera Screen
  return (
    <View style={styles.cameraContainer}>
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType}>
        <View style={styles.overlay}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setSelectedType(null)}
          >
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <View style={styles.scanFrame} />
        </View>

        <View style={styles.controls}>
          <TouchableOpacity
            style={styles.flipButton}
            onPress={() =>
              setCameraType((prev) => (prev === 'back' ? 'front' : 'back'))
            }
          >
            <Text style={styles.flipText}>Flip</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
            <View style={styles.captureInner} />
          </TouchableOpacity>
        </View>
      </CameraView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '500',
    marginBottom: 10,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    marginVertical: 6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanFrame: {
    width: width * 0.8,
    height: width * 1.1,
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  flipButton: {
    padding: 15,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 8,
  },
  flipText: {
    color: '#fff',
    fontSize: 16,
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  preview: {
    flex: 1,
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  processingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingText: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '500',
  },
  resultContainer: {
    backgroundColor: '#fff',
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 10,
  },
  textContainer: {
    backgroundColor: '#f2f2f2',
    borderRadius: 10,
    padding: 15,
    maxHeight: 250,
    marginBottom: 20,
  },
  recognizedText: {
    fontSize: 14,
  },
  backButton: {
    position: "absolute",
    top: 40,
    left: 20,
    backgroundColor: "rgba(0,0,0,0.6)",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    zIndex: 10,
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
  },
  
});
