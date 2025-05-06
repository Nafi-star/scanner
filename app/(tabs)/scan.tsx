'use client';

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Animated,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
} from 'react-native';
import { useCameraPermissions, CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { useRouter, useNavigation } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  Camera,
  FlipHorizontal,
  X,
  Save,
  Trash2,
  ArrowLeft,
  ZapOff,
  Zap,
  Check,
  FileText,
  Scan,
} from 'lucide-react-native';

import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '@/store/store';
import type { DocumentData } from '@/types/scanner-types';
import { fetchCompanies, selectCompany } from '@/store/slices/bussiness';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width, height } = Dimensions.get('window');

// Define a type for scanned documents
interface ScannedDocument {
  id: string;
  imageUri: string;
  extractedText?: string;
  showInfo?: boolean;
  expandedText?: boolean;
  parsedData?: DocumentData;
}

// Document types
const DOCUMENT_TYPES = {
  purchase: ['Invoice', 'Bill', 'General', 'WH1', 'WH2'],
  sale: ['Invoice', 'Bill', 'General', 'GV1', 'GV2'],
};

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    loading: companiesLoading = false,
  } = useSelector((state: RootState) => state.bussiness);

  // State for selection flow
  const [step, setStep] = useState<'company' | 'document' | 'scan'>('company');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [transactionType, setTransactionType] = useState<'purchase' | 'sale'>(
    'purchase'
  );
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>(
    []
  );
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');
  const [isFocused, setIsFocused] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<
    string | null
  >(null);
  const [showScanEffect, setShowScanEffect] = useState(false);
  const [showScanFrame, setShowScanFrame] = useState(false);
  const cameraRef = useRef<any>(null);

  // Animation values
  const scanAnimation = useRef(new Animated.Value(0)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;
  const buttonScaleAnimation = useRef(new Animated.Value(1)).current;
  const scanEffectOpacity = useRef(new Animated.Value(0)).current;
  const captureButtonScale = useRef(new Animated.Value(1)).current;

  // Reset everything when the component mounts
  useEffect(() => {
    // Reset everything when the component mounts or when it's focused again
    const unsubscribe = navigation.addListener('focus', () => {
      resetScan();
    });

    // Return the unsubscribe function to clean up the listener
    return unsubscribe;
  }, [navigation]);

  // Fetch companies when component mounts
  useEffect(() => {
    dispatch(fetchCompanies());
  }, [dispatch]);

  // Hide tab bar when this screen is focused
  useEffect(() => {
    // Hide the tab bar when the component mounts
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: { display: 'none' },
    });

    // Return a cleanup function to restore the tab bar when the component unmounts
    return () => {
      navigation.setOptions({
        headerShown: true,
        tabBarStyle: {
          display: 'flex',
          backgroundColor: '#fff',
          borderTopWidth: 1,
          borderTopColor: '#f5f5f5',
        },
      });
    };
  }, [navigation]);

  // Start scan animation when camera is active
  useEffect(() => {
    if (isScanning && showScanFrame) {
      // Scanning line animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnimation, {
            toValue: 1,
            duration: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(scanAnimation, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Pulse animation for the frame
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnimation, {
            toValue: 1.03,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnimation, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      scanAnimation.stopAnimation();
      pulseAnimation.stopAnimation();
    }

    return () => {
      scanAnimation.stopAnimation();
      pulseAnimation.stopAnimation();
    };
  }, [isScanning, showScanFrame, scanAnimation, pulseAnimation]);

  const resetScan = () => {
    setStep('company');
    setSelectedCompany(null);
    setTransactionType('purchase');
    setDocumentSubtype(null);
    setIsScanning(false);
    setScannedDocuments([]);
    setFlashMode('off');
    setIsFocused(false);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
    setShowScanEffect(false);
    setIsProcessing(false);
    setIsSaving(false);
    setShowScanFrame(false);
  };

  // Button press animation
  const animateButtonPress = () => {
    Animated.sequence([
      Animated.timing(buttonScaleAnimation, {
        toValue: 0.9,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(buttonScaleAnimation, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Capture button animation
  const animateCaptureButton = () => {
    Animated.sequence([
      Animated.timing(captureButtonScale, {
        toValue: 0.85,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(captureButtonScale, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Scan effect animation
  const playScanEffect = () => {
    setShowScanEffect(true);
    Animated.sequence([
      Animated.timing(scanEffectOpacity, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scanEffectOpacity, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowScanEffect(false);
    });
  };

  // Handle company selection
  const handleCompanySelect = (companyId: number) => {
    setSelectedCompany(String(companyId));
    dispatch(selectCompany(companyId));
  };

  // Handle document type selection
  const handleDocumentTypeSelect = (type: string) => {
    setDocumentSubtype(type);
  };

  // Handle next step in the flow
  const handleNext = () => {
    animateButtonPress();
    if (step === 'company' && selectedCompany) {
      setStep('document');
    } else if (step === 'document' && documentSubtype && selectedCompany) {
      setStep('scan');
      setIsScanning(true);
      setShowScanFrame(true);
    }
  };

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current) return;

    try {
      // If this is the first scan, show the scan frame for future scans
      if (!showScanFrame) {
        setShowScanFrame(true);
      }

      // Visual feedback - focus animation
      setIsFocused(true);
      setTimeout(() => setIsFocused(false), 300);

      // Play scan effect
      playScanEffect();

      // Animate capture button
      animateCaptureButton();

      // Set processing state
      setIsProcessing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true, // Ensure EXIF data is preserved for orientation
      });

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
      };

      setScannedDocuments((prev) => [...prev, newDocument]);

      // Delay to show processing state
      setTimeout(() => {
        setIsProcessing(false);
      }, 500);
    } catch (error) {
      console.error('Camera error:', error);
      setIsProcessing(false);
    }
  };

  // Save all documents to a PDF
  const saveDocumentsToPDF = async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) {
      return;
    }

    try {
      setIsSaving(true);

      // Get the company name and ID with proper error handling
      const company = companies.find((c) => String(c.id) === selectedCompany);
      let companyName = 'Unknown';
      let companyId = undefined;

      // Safely access company properties with null checks
      if (company && company.business_sector) {
        companyName = company.business_sector.replace(/\s+/g, '_');
        companyId = company.id;
      } else {
        console.log('Company not found or has no name, using default');
      }

      // Create a timestamp for the filename
      const timestamp = Date.now();

      // Get the document directory
      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        throw new Error('Document directory not available');
      }

      // Create the company folder path with "_documents" suffix
      const companyFolderPath = `${documentDir}${companyName}_documents/`;

      // Create company folder if it doesn't exist
      try {
        const folderInfo = await FileSystem.getInfoAsync(companyFolderPath);
        if (!folderInfo.exists) {
          await FileSystem.makeDirectoryAsync(companyFolderPath);
        }
      } catch (error) {
        console.log('Error creating company folder:', error);
        // Continue anyway, as the error might be that the folder already exists
      }

      // Format document type for filename
      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`;

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = '';

      // Process each image
      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i];

          // Process the image to maintain orientation
          const processedImage = await ImageManipulator.manipulateAsync(
            doc.imageUri,
            [], // No transformations to preserve orientation
            { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
          );

          // Convert image to base64
          const base64Image = await FileSystem.readAsStringAsync(
            processedImage.uri,
            {
              encoding: FileSystem.EncodingType.Base64,
            }
          );

          // Add to HTML - each image in its own page with proper sizing
          imagesHtml += `
            <div class="page">
              <div class="image-container">
                <img src="data:image/jpeg;base64,${base64Image}" class="document-image" />
              </div>
            </div>
          `;
        } catch (err) {
          console.error(`Error processing image ${i + 1}:`, err);
        }
      }

      const htmlContent = `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <title>Scanned Documents - ${companyName}</title>
            <style>
              @page {
                size: A4 portrait;
                margin: 0;
              }
              body {
                margin: 0;
                padding: 0;
                font-family: Arial, sans-serif;
              }
              .page {
                page-break-after: always;
                height: 100vh;
                width: 100%;
                position: relative;
                padding: 10px;
                box-sizing: border-box;
                display: flex;
                justify-content: center;
                align-items: center;
              }
              .page:last-child {
                page-break-after: avoid;
              }
              .image-container {
                max-width: 100%;
                max-height: 100%;
                display: flex;
                justify-content: center;
                align-items: center;
              }
              .document-image {
                max-width: 100%;
                max-height: 98vh;
                object-fit: contain;
              }
            </style>
          </head>
          <body>
            ${imagesHtml}
          </body>
        </html>
      `;

      // Generate the PDF
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      // Move the PDF to the company folder
      const newUri = companyFolderPath + filename;
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      });

      // Store document metadata with company ID
      const documentMetadata = {
        id: `pdf-${companyFolderPath}-${filename}`,
        title: `${companyName} - ${documentSubtype}`,
        date: new Date().toISOString().split('T')[0],
        path: companyFolderPath + filename,
        documentType: transactionType,
        documentSubtype,
        companyName: company?.business_sector,
        companyId: companyId, // Store the exact company ID
        timestamp: timestamp,
      };

      // Save metadata to AsyncStorage
      try {
        const metadataKey = `document_metadata_${documentMetadata.id}`;
        await AsyncStorage.setItem(
          metadataKey,
          JSON.stringify(documentMetadata)
        );
        console.log(`Saved document with company ID: ${companyId}`);
      } catch (metadataError) {
        console.log('Error saving document metadata:', metadataError);
      }

      // Navigate back to documents screen
      router.push('/');
    } catch (error) {
      console.error('Error saving PDF:', error);
      Alert.alert(
        'Error',
        'Failed to save document: ' +
          (error instanceof Error ? error.message : String(error))
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle flash mode
  const toggleFlash = () => {
    setFlashMode((prev) => (prev === 'off' ? 'on' : 'off'));
  };

  // Remove a document from the list
  const removeDocument = (id: string) => {
    setScannedDocuments((prev) => {
      const newDocs = prev.filter((doc) => doc.id !== id);
      // If we're removing the currently previewed image, close the preview
      if (
        selectedPreviewImage &&
        prev.find((doc) => doc.id === id)?.imageUri === selectedPreviewImage
      ) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }
      return newDocs;
    });
  };

  // Preview a document
  const previewDocument = (imageUri: string) => {
    setSelectedPreviewImage(imageUri);
    setPreviewVisible(true);
  };

  // Camera Permission Check
  if (!permission && step === 'scan') {
    return (
      <View style={styles.permissionContainer}>
        <ActivityIndicator size="large" color="#6366F1" />
        <Text style={styles.permissionText}>Loading camera...</Text>
      </View>
    );
  }

  if (!permission?.granted && step === 'scan') {
    return (
      <View style={styles.permissionContainer}>
        <Camera size={60} color="#6366F1" />
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionText}>
          We need camera access to scan your documents
        </Text>
        <TouchableOpacity
          style={styles.permissionButton}
          onPress={requestPermission}
        >
          <Text style={styles.permissionButtonText}>Grant Permission</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Render company selection screen
  if (step === 'company') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Company</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>1</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>2</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>3</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>
            Select a company to scan documents for
          </Text>

          <FlatList
            data={companies}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.companyItem,
                  selectedCompany === String(item.id) &&
                    styles.companyItemSelected,
                ]}
                onPress={() => handleCompanySelect(item.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.companyLogo,
                    selectedCompany === String(item.id) &&
                      styles.companyLogoSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.companyLogoText,
                      selectedCompany === String(item.id) &&
                        styles.companyLogoTextSelected,
                    ]}
                  >
                     {item.business_sector.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.companyName,
                    selectedCompany === String(item.id) &&
                      styles.companyNameSelected,
                  ]}
                >
                  {item.business_sector}
                </Text>
                {selectedCompany === String(item.id) && (
                  <View style={styles.checkmark}>
                    <Check size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.companiesList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              companiesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#6366F1" />
                  <Text style={styles.loadingText}>Loading companies...</Text>
                </View>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>No companies found</Text>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <Animated.View
            style={{ transform: [{ scale: buttonScaleAnimation }] }}
          >
            <TouchableOpacity
              style={[
                styles.nextButton,
                !selectedCompany && styles.nextButtonDisabled,
              ]}
              onPress={handleNext}
              disabled={!selectedCompany}
              activeOpacity={0.8}
            >
              <Text style={styles.nextButtonText}>Next</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  // Render document type selection screen
  if (step === 'document') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setStep('company')}
            style={styles.backButton}
          >
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Document Type</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>2</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>3</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>Select document type</Text>

          {/* Transaction Type Selection */}
          <View style={styles.radioContainer}>
            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'purchase' && styles.radioSelected,
              ]}
              onPress={() => setTransactionType('purchase')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'purchase' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'purchase' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'purchase' && styles.radioTextSelected,
                ]}
              >
                Purchase
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'sale' && styles.radioSelected,
              ]}
              onPress={() => setTransactionType('sale')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'sale' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'sale' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'sale' && styles.radioTextSelected,
                ]}
              >
                Sale
              </Text>
            </TouchableOpacity>
          </View>

          {/* Document Subtypes - Scrollable */}
          <Text style={styles.sectionTitle}>Document Type:</Text>
          <ScrollView
            style={styles.subtypeScrollContainer}
            contentContainerStyle={styles.subtypeContainer}
            showsVerticalScrollIndicator={true}
          >
            {DOCUMENT_TYPES[transactionType].map((type) => (
              <TouchableOpacity
                key={type}
                style={[
                  styles.subtypeButton,
                  documentSubtype === type && styles.subtypeButtonSelected,
                ]}
                onPress={() => handleDocumentTypeSelect(type)}
              >
                <FileText
                  size={24}
                  color={documentSubtype === type ? '#6366F1' : '#666'}
                  style={styles.subtypeIcon}
                />
                <Text
                  style={[
                    styles.subtypeText,
                    documentSubtype === type && styles.subtypeTextSelected,
                  ]}
                >
                  {type}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.footer}>
          <Animated.View
            style={{ transform: [{ scale: buttonScaleAnimation }] }}
          >
            <TouchableOpacity
              style={[
                styles.nextButton,
                !documentSubtype && styles.nextButtonDisabled,
              ]}
              onPress={handleNext}
              disabled={!documentSubtype}
            >
              <Text style={styles.nextButtonText}>Next</Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </SafeAreaView>
    );
  }

  // Render camera screen
  return (
    <View style={styles.cameraContainer}>
      <StatusBar barStyle="light-content" />

      {/* Camera View */}
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        type={cameraType}
        flashMode={flashMode}
      >
        {/* Semi-transparent overlay with cutout for document */}
        <View style={styles.overlay}>
          {/* Top overlay with document type indicator */}
          <View style={styles.overlaySection}>
            <View style={styles.documentTypeContainer}>
              <View style={styles.documentTypeIndicator}>
                <FileText size={16} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.documentTypeIndicatorText}>
                  {transactionType} - {documentSubtype}
                </Text>
              </View>
            </View>
          </View>

          {/* Middle section with cutout */}
          <View style={styles.middleSection}>
            <View style={styles.overlaySide} />

            {/* Document frame with animated border */}
            <Animated.View
              style={[
                styles.documentFrame,
                {
                  transform: [{ scale: pulseAnimation }],
                  borderColor: isFocused ? '#10B981' : '#ffffff',
                },
              ]}
            >
              {/* Scanning line animation */}
              <Animated.View
                style={[
                  styles.scanLine,
                  {
                    transform: [
                      {
                        translateY: scanAnimation.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 300],
                        }),
                      },
                    ],
                  },
                ]}
              />

              {/* Corner markers */}
              <View style={styles.topLeftCorner} />
              <View style={styles.topRightCorner} />
              <View style={styles.bottomLeftCorner} />
              <View style={styles.bottomRightCorner} />

              {/* Document detection guides */}
              <View style={styles.documentGuides}>
                {!isProcessing && (
                  <Text style={styles.documentGuideText}>
                    {scannedDocuments.length === 0
                      ? 'Position document within frame'
                      : 'Position next document within frame'}
                  </Text>
                )}
              </View>

              {/* Scan effect overlay */}
              {showScanEffect && (
                <Animated.View
                  style={[styles.scanEffect, { opacity: scanEffectOpacity }]}
                >
                  <Check size={60} color="#fff" />
                </Animated.View>
              )}
            </Animated.View>

            <View style={styles.overlaySide} />
          </View>

          {/* Bottom overlay with scanned documents */}
          <View style={styles.bottomSection}>
            {/* Scanned Documents Preview */}
            {scannedDocuments.length > 0 ? (
              <View style={styles.scannedPreviewContainer}>
                <Text style={styles.previewLabel}>Scanned Documents:</Text>
                <FlatList
                  data={scannedDocuments}
                  keyExtractor={(item) => item.id}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.previewList}
                  renderItem={({ item, index }) => (
                    <View style={styles.previewItem}>
                      <TouchableOpacity
                        onPress={() => previewDocument(item.imageUri)}
                        activeOpacity={0.7}
                        style={styles.previewImageContainer}
                      >
                        <Image
                          source={{ uri: item.imageUri }}
                          style={styles.previewImage}
                          resizeMode="cover"
                        />
                        <View style={styles.previewNumberBadge}>
                          <Text style={styles.previewNumberText}>
                            {index + 1}
                          </Text>
                        </View>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deletePreviewButton}
                        onPress={() => removeDocument(item.id)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      >
                        <Trash2 color="#fff" size={16} />
                      </TouchableOpacity>
                    </View>
                  )}
                />
              </View>
            ) : (
              <View style={styles.noDocumentsContainer}>
                <Text style={styles.noDocumentsText}>
                  No documents scanned yet
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Header */}
        <SafeAreaView style={styles.cameraControls}>
          <View style={styles.cameraHeader}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => setStep('document')}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <ArrowLeft color="#fff" size={24} />
            </TouchableOpacity>

            {scannedDocuments.length > 0 && (
              <View style={styles.documentCountBadge}>
                <Text style={styles.documentCountText}>
                  {scannedDocuments.length}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.iconButton,
                flashMode === 'on' ? styles.flashActive : {},
              ]}
              onPress={toggleFlash}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              {flashMode === 'on' ? (
                <Zap color="#fff" size={24} />
              ) : (
                <ZapOff color="#fff" size={24} />
              )}
            </TouchableOpacity>
          </View>

          {/* Camera controls - Completely redesigned to separate buttons */}
          <View style={styles.controlsContainer}>
            {/* Camera flip button */}
            <View style={styles.controlColumn}>
              <TouchableOpacity
                style={styles.cameraControlButton}
                onPress={() => {
                  setCameraType((prev) => (prev === 'back' ? 'front' : 'back'));
                }}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <FlipHorizontal color="#fff" size={24} />
              </TouchableOpacity>
            </View>

            {/* Capture button - centered */}
            <View style={styles.controlColumn}>
              <Animated.View
                style={{ transform: [{ scale: captureButtonScale }] }}
              >
                <TouchableOpacity
                  style={[
                    styles.captureButton,
                    isFocused && styles.captureButtonFocused,
                  ]}
                  onPress={takePicture}
                  disabled={isProcessing}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="large" color="#6366F1" />
                  ) : (
                    <View style={styles.captureInner}>
                      <Scan color="#6366F1" size={30} />
                    </View>
                  )}
                </TouchableOpacity>
                <Text style={styles.captureButtonLabel}>Tap to Scan</Text>
              </Animated.View>
            </View>

            {/* Save button - right */}
            <View style={styles.controlColumn}>
              {scannedDocuments.length > 0 ? (
                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={() => {
                    // Show saving confirmation
                    Alert.alert(
                      'Save Documents',
                      `Save ${scannedDocuments.length} document${
                        scannedDocuments.length > 1 ? 's' : ''
                      }?`,
                      [
                        {
                          text: 'Cancel',
                          style: 'cancel',
                        },
                        {
                          text: 'Save',
                          onPress: saveDocumentsToPDF,
                        },
                      ]
                    );
                  }}
                  disabled={isSaving}
                  hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                >
                  {isSaving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Save color="#fff" size={24} />
                  )}
                </TouchableOpacity>
              ) : (
                <View style={styles.placeholderButton} />
              )}
              {scannedDocuments.length > 0 && (
                <Text style={styles.saveButtonLabel}>Save</Text>
              )}
            </View>
          </View>
        </SafeAreaView>
      </CameraView>

      {/* Image Preview Modal */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewModalContainer}>
          <TouchableOpacity
            style={styles.previewModalOverlay}
            activeOpacity={1}
            onPress={() => setPreviewVisible(false)}
          >
            <View style={styles.previewModalContent}>
              <View style={styles.previewModalHeader}>
                <TouchableOpacity
                  onPress={() => setPreviewVisible(false)}
                  style={styles.previewModalButton}
                  hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                >
                  <X color="#fff" size={24} />
                </TouchableOpacity>

                <View style={styles.previewModalControls}>
                  <TouchableOpacity
                    style={styles.previewModalButton}
                    hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                  >
                    <FileText color="#fff" size={24} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      if (selectedPreviewImage) {
                        const docToDelete = scannedDocuments.find(
                          (doc) => doc.imageUri === selectedPreviewImage
                        );
                        if (docToDelete) {
                          removeDocument(docToDelete.id);
                        }
                      }
                    }}
                    style={styles.previewModalDeleteButton}
                    hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                  >
                    <Trash2 color="#fff" size={24} />
                  </TouchableOpacity>
                </View>
              </View>

              {selectedPreviewImage && (
                <View style={styles.previewImageWrapper}>
                  <Image
                    source={{ uri: selectedPreviewImage }}
                    style={styles.fullPreviewImage}
                    resizeMode="contain"
                  />

                  <View style={styles.previewImageInfo}>
                    <Text style={styles.previewImageInfoText}>
                      {scannedDocuments.findIndex(
                        (doc) => doc.imageUri === selectedPreviewImage
                      ) + 1}{' '}
                      of {scannedDocuments.length}
                    </Text>
                  </View>
                </View>
              )}

              {/* Preview navigation controls */}
              <View style={styles.previewNavigation}>
                {scannedDocuments.length > 1 && (
                  <>
                    <TouchableOpacity
                      style={styles.previewNavButton}
                      onPress={() => {
                        if (selectedPreviewImage) {
                          const currentIndex = scannedDocuments.findIndex(
                            (doc) => doc.imageUri === selectedPreviewImage
                          );
                          if (currentIndex > 0) {
                            setSelectedPreviewImage(
                              scannedDocuments[currentIndex - 1].imageUri
                            );
                          }
                        }
                      }}
                    >
                      <ArrowLeft color="#fff" size={30} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.previewNavButton}
                      onPress={() => {
                        if (selectedPreviewImage) {
                          const currentIndex = scannedDocuments.findIndex(
                            (doc) => doc.imageUri === selectedPreviewImage
                          );
                          if (currentIndex < scannedDocuments.length - 1) {
                            setSelectedPreviewImage(
                              scannedDocuments[currentIndex + 1].imageUri
                            );
                          }
                        }
                      }}
                    >
                      <ArrowLeft
                        color="#fff"
                        size={30}
                        style={{ transform: [{ rotate: '180deg' }] }}
                      />
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Processing Overlay */}
      {isSaving && (
        <View style={styles.processingOverlay}>
          <View style={styles.processingCard}>
            <ActivityIndicator size="large" color="#6366F1" />
            <Text style={styles.processingText}>Saving documents...</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 10 : 20,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  content: {
    flex: 1,
    padding: 20,
  },
  stepIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  stepActive: {
    backgroundColor: '#6366F1',
    borderColor: '#6366F1',
  },
  stepCompleted: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  stepNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  stepLine: {
    height: 2,
    width: 40,
    backgroundColor: '#f0f0f0',
    marginHorizontal: 8,
  },
  stepLineActive: {
    backgroundColor: '#6366F1',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  companiesList: {
    paddingVertical: 10,
  },
  companyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  companyItemSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  companyLogo: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e5e7eb',
    marginRight: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  companyLogoSelected: {
    backgroundColor: '#6366F1',
  },
  companyLogoText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4b5563',
  },
  companyLogoTextSelected: {
    color: '#fff',
  },
  companyName: {
    fontSize: 16,
    fontWeight: '500',
    flex: 1,
    color: '#333',
  },
  companyNameSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  checkmark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#6366F1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footer: {
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    backgroundColor: '#fff',
  },
  nextButton: {
    backgroundColor: '#6366F1',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    backgroundColor: '#d1d5db',
  },
  nextButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  radioContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginVertical: 20,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  radioSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#999',
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioButtonSelected: {
    borderColor: '#6366F1',
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#6366F1',
  },
  radioText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#4b5563',
  },
  radioTextSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 20,
    marginBottom: 10,
  },
  subtypeScrollContainer: {
    maxHeight: 300,
    marginBottom: 20,
  },
  subtypeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
    marginTop: 20,
  },
  permissionText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
  },
  permissionButton: {
    backgroundColor: '#6366F1',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  permissionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  cameraControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
  },
  // New control container styles
  controlsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
  },
  controlColumn: {
    alignItems: 'center',
    width: 80,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  flashActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.5)',
  },
  cameraControlButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  captureButtonFocused: {
    backgroundColor: '#f0f0f0',
  },
  captureInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 6,
    borderColor: '#6366F1',
  },
  captureButtonLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
  },
  saveButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#6366F1',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  saveButtonLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  placeholderButton: {
    width: 50,
    height: 50,
    marginBottom: 8,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  overlaySection: {
    flex: 0.15,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentTypeContainer: {
    paddingVertical: 10,
  },
  middleSection: {
    flexDirection: 'row',
    flex: 0.7,
  },
  overlaySide: {
    flex: 0.1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  bottomSection: {
    flex: 0.15,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  documentTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.5)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
  },
  documentTypeIndicatorText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  scannedPreviewContainer: {
    width: '100%',
  },
  previewLabel: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  previewList: {
    alignItems: 'center',
  },
  previewItem: {
    marginRight: 12,
    position: 'relative',
  },
  previewImageContainer: {
    width: 60,
    height: 80,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: '#fff',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  previewNumberBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  previewNumberText: {
    color: '#fff',
    fontSize: 12,
  },
  deletePreviewButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: 'rgba(220,20,60,0.8)',
    borderRadius: 12,
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noDocumentsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  noDocumentsText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
  },
  documentFrame: {
    flex: 0.8,
    borderWidth: 3,
    borderColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  scanLine: {
    position: 'absolute',
    height: 3,
    width: '100%',
    backgroundColor: 'rgba(99, 102, 241, 0.7)',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5,
  },
  // Corner marker styles
  topLeftCorner: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#fff',
    borderTopLeftRadius: 8,
  },
  topRightCorner: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 20,
    height: 20,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderColor: '#fff',
    borderTopRightRadius: 8,
  },
  bottomLeftCorner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderColor: '#fff',
    borderBottomLeftRadius: 8,
  },
  bottomRightCorner: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderColor: '#fff',
    borderBottomRightRadius: 8,
  },
  documentGuides: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  documentGuideText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
    fontWeight: '500',
  },
  scanEffect: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(99, 102, 241, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  documentCountBadge: {
    backgroundColor: '#10B981',
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  documentCountText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  previewModalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewModalOverlay: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewModalContent: {
    width: width * 0.95,
    height: height * 0.85,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  previewModalHeader: {
    height: 50,
    backgroundColor: 'rgba(0,0,0,0.3)',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewModalButton: {
    padding: 10,
    borderRadius: 20,
  },
  previewModalDeleteButton: {
    backgroundColor: 'rgba(220,20,60,0.5)',
    borderRadius: 20,
    marginLeft: 10,
  },
  previewModalControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewImageWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullPreviewImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  previewImageInfo: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  previewImageInfoText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
    fontWeight: '500',
  },
  previewNavigation: {
    position: 'absolute',
    bottom: 80,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  previewNavButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  processingCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    width: width * 0.8,
  },
  processingText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  emptyContainer: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  subtypeButton: {
    width: '48%',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#eee',
  },
  subtypeButtonSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  subtypeText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#666',
  },
  subtypeTextSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  subtypeIcon: {
    marginBottom: 8,
  },
});
