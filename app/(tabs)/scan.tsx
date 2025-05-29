'use client';

import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  StyleSheet,
  Platform,
  PanResponder,
} from 'react-native';
import { useCameraPermissions, CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { useRouter, useNavigation } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  Camera,
  X,
  Save,
  Trash2,
  ArrowLeft,
  Check,
  FileText,
  Scan,
  RotateCcw,
  RotateCw,
  Calendar,
  Crop,
} from 'lucide-react-native';

import { useDispatch, useSelector } from 'react-redux';
import type { RootState, AppDispatch } from '@/store/store';
import type { DocumentData, DocumentCategory } from '@/types/scanner-types';
import {
  OtherDocumentType,
  type DocumentMetadata,
} from '@/types/scanner-types';
import {
  fetchCompanies,
  selectCompany,
  fetchActiveTaxPeriods,
  selectTaxPeriod,
  clearTaxPeriods,
} from '@/store/slices/bussiness';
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
  editedUri?: string; // Store edited version separately
}

// Document types
const DOCUMENT_TYPES = {
  purchase: ['Invoice', 'Bill', 'General', 'WH1', 'WH2'],
  sale: ['Invoice', 'Bill', 'General', 'GV1', 'GV2'],
  other: Object.values(OtherDocumentType),
};

// Filter presets
// Corner positions for crop

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    activeTaxPeriods = [],
    selectedTaxPeriod: reduxSelectedTaxPeriod,
    loading: companiesLoading = false,
  } = useSelector((state: RootState) => state.bussiness);

  console.log(
    'CCCC',
    companies && companies.length > 0
      ? companies[0].org_name
      : 'No company data'
  );

  // State for selection flow
  const [step, setStep] = useState<
    'company' | 'document' | 'taxPeriod' | 'scan'
  >('company');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [transactionType, setTransactionType] =
    useState<DocumentCategory>('purchase');
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null);
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(
    null
  );

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState(isScanning);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cropMode, setCropMode] = useState(false);

  const initialCrop = { x: 100, y: 100, width: 50, height: 50 };
  const [cropBox, setCropBox] = useState({
    x: 50,
    y: 100,
    width: 100,
    height: 100,
  });

  const cropBoxRef = useRef(cropBox);

  useEffect(() => {
    cropBoxRef.current = cropBox;
  }, [cropBox]);

  const createCornerResponder = (corner) =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        cropBoxRef.current = cropBox;
      },
      onPanResponderMove: (_, gesture) => {
        const box = cropBoxRef.current;
        let newBox = { ...box };

        switch (corner) {
          case 'topLeft':
            newBox.x = box.x + gesture.dx;
            newBox.y = box.y + gesture.dy;
            newBox.width = box.width - gesture.dx;
            newBox.height = box.height - gesture.dy;
            break;
          case 'topRight':
            newBox.y = box.y + gesture.dy;
            newBox.width = box.width + gesture.dx;
            newBox.height = box.height - gesture.dy;
            break;
          case 'bottomLeft':
            newBox.x = box.x + gesture.dx;
            newBox.width = box.width - gesture.dx;
            newBox.height = box.height + gesture.dy;
            break;
          case 'bottomRight':
            newBox.width = box.width + gesture.dx;
            newBox.height = box.height + gesture.dy;
            break;
        }
        setCropBox(newBox);
      },
    });

  const responders = {
    topLeft: createCornerResponder('topLeft'),
    topRight: createCornerResponder('topRight'),
    bottomLeft: createCornerResponder('bottomLeft'),
    bottomRight: createCornerResponder('bottomRight'),
  };

  const panResponders = {
    topLeft: PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        cropBoxRef.current = cropBox;
      },
      onPanResponderMove: (_, gesture) => {
        setCropBox((prev) => ({
          x: cropBoxRef.current.x + gesture.dx,
          y: cropBoxRef.current.y + gesture.dy,
          width: cropBoxRef.current.width - gesture.dx,
          height: cropBoxRef.current.height - gesture.dy,
        }));
      },
    }),
    bottomRight: PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        cropBoxRef.current = cropBox;
      },
      onPanResponderMove: (_, gesture) => {
        setCropBox((prev) => ({
          ...prev,
          width: cropBoxRef.current.width + gesture.dx,
          height: cropBoxRef.current.height + gesture.dy,
        }));
      },
    }),
  };

  const applyDraggableCrop = async () => {
    if (!selectedPreviewImage) return
    setIsProcessing(true)
    try {
      const docIndex = scannedDocuments.findIndex(
        (doc) => doc.imageUri === selectedPreviewImage || doc.editedUri === selectedPreviewImage
      )
      const sourceUri = scannedDocuments[docIndex].editedUri || scannedDocuments[docIndex].imageUri
  
      // Get original image size
      const imageInfo = await Image.getSize(sourceUri, (imgWidth, imgHeight) => {
        const viewWidth = Dimensions.get("window").width
        const viewHeight = Dimensions.get("window").height * 0.7 // based on your previewImage height
  
        // scale ratios
        const scaleX = imgWidth / viewWidth
        const scaleY = imgHeight / viewHeight
  
        const originX = Math.max(0, cropBox.x * scaleX)
        const originY = Math.max(0, cropBox.y * scaleY)
        const width = Math.max(1, cropBox.width * scaleX)
        const height = Math.max(1, cropBox.height * scaleY)
  
        ImageManipulator.manipulateAsync(
          sourceUri,
          [{ crop: { originX, originY, width, height } }],
          { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
        ).then((result) => {
          const updated = [...scannedDocuments]
          updated[docIndex].editedUri = result.uri
          setScannedDocuments(updated)
          setSelectedPreviewImage(result.uri)
          setIsProcessing(false)
          setCropMode(false)
        }).catch((err) => {
          console.error("Crop failed:", err)
          setIsProcessing(false)
        })
      }, (err) => {
        console.error("Failed to get image size:", err)
        setIsProcessing(false)
      })
    } catch (err) {
      console.error("Crop error:", err)
      setIsProcessing(false)
    }
  }
  
  const [isSaving, setIsSaving] = useState(isSaving);
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>(
    []
  );
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<
    string | null
  >(null);
  const [showLastScannedInFrame, setShowLastScannedInFrame] = useState(false);
  const [lastScannedImage, setLastScannedImage] = useState<string | null>(null);

  // Image editing states
  const cameraRef = useRef<any>(null);

  // Reset everything when the component mounts
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      resetScan();
    });
    return unsubscribe;
  }, [navigation]);

  // Fetch companies when component mounts
  useEffect(() => {
    dispatch(fetchCompanies());
  }, [dispatch]);

  // Hide tab bar when this screen is focused
  useEffect(() => {
    navigation.setOptions({
      headerShown: false,
      tabBarStyle: { display: 'none' },
    });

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

  // Fetch tax periods when a company is selected and document type is "other"
  useEffect(() => {
    console.log('Selected Company ID:', selectedCompany);
    if (
      selectedCompany &&
      transactionType === 'other' &&
      step === 'document' &&
      documentSubtype
    ) {
      // Make sure we're passing a valid number
      const companyId = Number.parseInt(selectedCompany);
      console.log('Fetching tax periods for company ID:', companyId);
      dispatch(fetchActiveTaxPeriods(companyId));
    }
  }, [selectedCompany, transactionType, step, documentSubtype, dispatch]);

  // Handle camera reinitialization after scanning
  useEffect(() => {
    if (
      !showLastScannedInFrame &&
      lastScannedImage === null &&
      scannedDocuments.length > 0
    ) {
      const timer = setTimeout(() => {
        if (cameraRef.current) {
          setCameraType((prev) => prev);
          setTimeout(() => setCameraType((prev) => prev), 50);
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [showLastScannedInFrame, lastScannedImage, scannedDocuments.length]);

  const resetScan = () => {
    setStep('company');
    setSelectedCompany(null);
    setTransactionType('purchase');
    setDocumentSubtype(null);
    setSelectedTaxPeriod(null);
    setIsScanning(false);
    setScannedDocuments([]);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
    setIsProcessing(false);
    setIsSaving(false);
    setShowLastScannedInFrame(false);
    setLastScannedImage(null);
    dispatch(clearTaxPeriods());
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

  // Handle tax period selection
  const handleTaxPeriodSelect = (taxPeriodId: number) => {
    setSelectedTaxPeriod(taxPeriodId);
    dispatch(selectTaxPeriod(taxPeriodId));
  };

  // Handle next step in the flow
  const handleNext = () => {
    if (step === 'company' && selectedCompany) {
      setStep('document');
    } else if (step === 'document') {
      if (transactionType === 'other') {
        // For "other" document types, set a default subtype and go to tax period selection
        setDocumentSubtype('Other Document');
        setStep('taxPeriod');

        // Fetch tax periods for the selected company
        if (selectedCompany) {
          const companyId = Number.parseInt(selectedCompany);
          console.log('Fetching tax periods for company ID:', companyId);
          dispatch(fetchActiveTaxPeriods(companyId));
        }
      } else if (documentSubtype && selectedCompany) {
        // For purchase and sale, require document subtype selection
        setStep('scan');
        setIsScanning(true);
      }
    } else if (step === 'taxPeriod' && selectedTaxPeriod) {
      setStep('scan');
      setIsScanning(true);
    }
  };

  // Take a picture with the camera
  const takePicture = async () => {
    if (!cameraRef.current || showLastScannedInFrame) return;

    try {
      setIsProcessing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
      });

      // Add to scanned documents
      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
      };

      setScannedDocuments((prev) => [...prev, newDocument]);

      // Show the scanned document in the frame for 2 seconds
      setLastScannedImage(photo.uri);
      setShowLastScannedInFrame(true);

      // Hide the scanned document after 2 seconds
      setTimeout(() => {
        setShowLastScannedInFrame(false);
        setLastScannedImage(null);
      }, 2000);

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
      if (company) {
        companyName = company.org_name.replace(/\s+/g, '_');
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
      }

      // Format document type for filename
      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`;

      // Create HTML for the PDF - ONLY IMAGES, NO TEXT
      let imagesHtml = '';

      // Process each image
      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i];

          // Use edited image if available, otherwise use original
          const imageUri = doc.editedUri || doc.imageUri;

          // Process the image to maintain orientation
          const processedImage = await ImageManipulator.manipulateAsync(
            imageUri,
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
      const documentMetadata: DocumentMetadata = {
        name: `${documentSubtype} Document`,
        documentType: transactionType,
        documentSubtype: documentSubtype,
        companyId: companyId,
        companyName: company?.org_name,
        file_url: newUri,
      };

      // Add tax period for "other" document types
      if (transactionType === 'other' && selectedTaxPeriod) {
        documentMetadata.tax_period = selectedTaxPeriod;
      }

      console.log('DOCUMENT METADATA', documentMetadata);

      // Save metadata to AsyncStorage
      try {
        const metadataKey = `document_metadata_${timestamp}`;
        await AsyncStorage.setItem(
          metadataKey,
          JSON.stringify(documentMetadata)
        );
        console.log(`Saved document with company ID: ${companyId}`);

        // For "other" document types, prepare the upload metadata
        if (transactionType === 'other') {
          const uploadMetadata = {
            name: `file for ${documentSubtype}`,
            tax_period: selectedTaxPeriod,
            file_url: newUri,
          };

          // Save upload metadata for later API upload
          await AsyncStorage.setItem(
            `upload_metadata_${timestamp}`,
            JSON.stringify(uploadMetadata)
          );
          console.log('Prepared upload metadata:', uploadMetadata);
        }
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

  // Remove a document from the list
  const removeDocument = (id: string) => {
    setScannedDocuments((prev) => {
      const newDocs = prev.filter((doc) => doc.id !== id);

      // Close preview modal if we're deleting the currently previewed document
      if (
        selectedPreviewImage &&
        prev.find(
          (doc) =>
            doc.id === id &&
            (doc.imageUri === selectedPreviewImage ||
              doc.editedUri === selectedPreviewImage)
        )
      ) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }

      // Also close preview modal if we're deleting the last document
      if (newDocs.length === 0) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }

      return newDocs;
    });
  };

  // First, let's add a new function to rotate images directly in the preview without closing the modal
  // Add this function after the removeDocument function

  // Rotate image in preview
  const rotateImageInPreview = async (degrees: number) => {
    if (!selectedPreviewImage) return;

    try {
      // Find the document being previewed
      const docIndex = scannedDocuments.findIndex(
        (doc) =>
          doc.imageUri === selectedPreviewImage ||
          doc.editedUri === selectedPreviewImage
      );

      if (docIndex === -1) return;

      const doc = scannedDocuments[docIndex];

      // Use the current image URI
      const sourceUri = doc.editedUri || doc.imageUri;

      // Apply rotation
      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [{ rotate: degrees }],
        {
          compress: 0.9,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      // Update the document with the rotated image
      const updatedDocs = [...scannedDocuments];
      updatedDocs[docIndex] = {
        ...doc,
        editedUri: result.uri,
      };

      setScannedDocuments(updatedDocs);

      // Update the preview image to show the rotated version
      setSelectedPreviewImage(result.uri);
    } catch (error) {
      console.error('Error rotating image:', error);
    }
  };

  const cropImageInPreview = async () => {
    if (!selectedPreviewImage) return;
    setIsProcessing(true);
    try {
      const docIndex = scannedDocuments.findIndex(
        (doc) =>
          doc.imageUri === selectedPreviewImage ||
          doc.editedUri === selectedPreviewImage
      );
      if (docIndex === -1) return;
      const sourceUri =
        scannedDocuments[docIndex].editedUri ||
        scannedDocuments[docIndex].imageUri;
      const result = await ImageManipulator.manipulateAsync(
        sourceUri,
        [
          {
            crop: {
              originX: 0,
              originY: 0,
              width: width * 0.9,
              height: height * 0.5,
            },
          },
        ],
        { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
      );
      const updated = [...scannedDocuments];
      updated[docIndex].editedUri = result.uri;
      setScannedDocuments(updated);
      setSelectedPreviewImage(result.uri);
    } catch (error) {
      console.error('Crop error:', error);
    } finally {
      setIsProcessing(false);
      setCropMode(false);
    }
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
              <Text style={styles.stepNumber}>
                {transactionType === 'other' ? '3' : '3'}
              </Text>
            </View>
            {transactionType === 'other' && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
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
                    {item.org_name.substring(0, 2).toUpperCase()}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.companyName,
                    selectedCompany === String(item.id) &&
                      styles.companyNameSelected,
                  ]}
                >
                  {item.org_name}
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
              <Text style={styles.stepNumber}>
                {transactionType === 'other' ? '3' : '3'}
              </Text>
            </View>
            {transactionType === 'other' && (
              <>
                <View style={styles.stepLine} />
                <View style={styles.stepDot}>
                  <Text style={styles.stepNumber}>4</Text>
                </View>
              </>
            )}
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

            <TouchableOpacity
              style={[
                styles.radioOption,
                transactionType === 'other' && styles.radioSelected,
              ]}
              onPress={() => setTransactionType('other')}
            >
              <View
                style={[
                  styles.radioButton,
                  transactionType === 'other' && styles.radioButtonSelected,
                ]}
              >
                {transactionType === 'other' && (
                  <View style={styles.radioButtonInner} />
                )}
              </View>
              <Text
                style={[
                  styles.radioText,
                  transactionType === 'other' && styles.radioTextSelected,
                ]}
              >
                Other
              </Text>
            </TouchableOpacity>
          </View>

          {/* Document Subtypes - Scrollable - Only show for purchase and sale */}
          {transactionType !== 'other' && (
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
          )}
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              !(transactionType === 'other' || documentSubtype) &&
                styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!(transactionType === 'other' || documentSubtype)}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Render tax period selection screen for "other" document types
  if (step === 'taxPeriod') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => setStep('document')}
            style={styles.backButton}
          >
            <ArrowLeft size={24} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Tax Period</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.content}>
          <View style={styles.stepIndicator}>
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepCompleted]}>
              <Check size={14} color="#fff" />
            </View>
            <View style={[styles.stepLine, styles.stepLineActive]} />
            <View style={[styles.stepDot, styles.stepActive]}>
              <Text style={styles.stepNumber}>3</Text>
            </View>
            <View style={styles.stepLine} />
            <View style={styles.stepDot}>
              <Text style={styles.stepNumber}>4</Text>
            </View>
          </View>

          <Text style={styles.subtitle}>
            Select active tax period for {documentSubtype}
          </Text>

          <FlatList
            data={activeTaxPeriods}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[
                  styles.taxPeriodItem,
                  selectedTaxPeriod === item.id && styles.taxPeriodItemSelected,
                ]}
                onPress={() => handleTaxPeriodSelect(item.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.taxPeriodIcon,
                    selectedTaxPeriod === item.id &&
                      styles.taxPeriodIconSelected,
                  ]}
                >
                  <Calendar
                    size={24}
                    color={selectedTaxPeriod === item.id ? '#fff' : '#666'}
                  />
                </View>
                <View style={styles.taxPeriodInfo}>
                  {/* <Text style={[styles.taxPeriodName, selectedTaxPeriod === item.id && styles.taxPeriodNameSelected]}>
                    {item.name}
                  </Text> */}
                  <Text style={styles.taxPeriodDate}>
                    {new Date(item.start_date).toLocaleDateString()} -{' '}
                    {new Date(item.end_date).toLocaleDateString()}
                  </Text>
                </View>
                {selectedTaxPeriod === item.id && (
                  <View style={styles.checkmark}>
                    <Check size={16} color="#fff" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.taxPeriodsList}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              companiesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#6366F1" />
                  <Text style={styles.loadingText}>Loading tax periods...</Text>
                </View>
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>
                    No active tax periods found
                  </Text>
                </View>
              )
            }
          />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.nextButton,
              !selectedTaxPeriod && styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!selectedTaxPeriod}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Render camera screen - COMPLETELY REDESIGNED
  return (
    <View style={styles.cameraContainer}>
      <StatusBar barStyle="light-content" />

      {/* Camera View */}
      <CameraView ref={cameraRef} style={styles.camera} type={cameraType} />

      {/* Completely redesigned UI overlay */}
      <View style={styles.uiContainer}>
        {/* Header */}
        <SafeAreaView style={styles.cameraHeader}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() =>
              transactionType === 'other'
                ? setStep('taxPeriod')
                : setStep('document')
            }
          >
            <ArrowLeft color="#fff" size={24} />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <View style={styles.documentTypeTag}>
              <FileText size={16} color="#fff" style={{ marginRight: 4 }} />
              <Text style={styles.documentTypeText}>
                {transactionType} - {documentSubtype}
              </Text>
            </View>
          </View>
        </SafeAreaView>

        {/* Scan Frame */}
        <View style={styles.scanFrameContainer}>
          <View style={styles.scanFrame}>
            {/* Corner markers */}
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />

            {/* Guide text */}
            {!showLastScannedInFrame && !isProcessing && (
              <View style={styles.guideTextContainer}>
                <Text style={styles.guideText}>
                  {scannedDocuments.length === 0
                    ? 'Position document within frame'
                    : 'Position next document within frame'}
                </Text>
              </View>
            )}

            {/* Last scanned preview */}
            {showLastScannedInFrame && lastScannedImage && (
              <View style={styles.scannedPreview}>
                <Image
                  source={{ uri: lastScannedImage }}
                  style={styles.scannedImage}
                  resizeMode="contain"
                />
                <View style={styles.scannedBadge}>
                  <Check size={20} color="#fff" />
                  <Text style={styles.scannedBadgeText}>Document Scanned</Text>
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Bottom Controls */}
        <SafeAreaView style={styles.bottomControls}>
          {/* Document count */}
          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 && (
              <TouchableOpacity
                style={styles.docStack}
                onPress={() =>
                  previewDocument(
                    scannedDocuments[scannedDocuments.length - 1].editedUri ||
                      scannedDocuments[scannedDocuments.length - 1].imageUri
                  )
                }
              >
                <Image
                  source={{
                    uri:
                      scannedDocuments[scannedDocuments.length - 1].editedUri ||
                      scannedDocuments[scannedDocuments.length - 1].imageUri,
                  }}
                  style={styles.docStackImage}
                />
                <View style={styles.docCountBadge}>
                  <Text style={styles.docCountText}>
                    {scannedDocuments.length}
                  </Text>
                </View>
              </TouchableOpacity>
            )}
          </View>

          {/* Capture button */}
          <View style={styles.controlCenter}>
            <TouchableOpacity
              style={styles.captureButton}
              onPress={takePicture}
              disabled={isProcessing || showLastScannedInFrame}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#6366F1" />
              ) : (
                <View style={styles.captureButtonInner}>
                  <Scan color="#6366F1" size={30} />
                </View>
              )}
            </TouchableOpacity>
            <Text style={styles.captureText}>
              {showLastScannedInFrame ? 'Processing...' : 'Tap to Scan'}
            </Text>
          </View>

          {/* Save button */}
          <View style={styles.controlSide}>
            {scannedDocuments.length > 0 ? (
              <TouchableOpacity
                style={styles.saveButton}
                onPress={() => {
                  Alert.alert(
                    'Save Documents',
                    `Save ${scannedDocuments.length} document${
                      scannedDocuments.length > 1 ? 's' : ''
                    }?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Save', onPress: saveDocumentsToPDF },
                    ]
                  );
                }}
                disabled={isSaving || showLastScannedInFrame}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Save color="#fff" size={24} />
                )}
                <Text style={styles.saveText}>Save</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 50 }} />
            )}
          </View>
        </SafeAreaView>
      </View>

      {/* Image Preview Modal with Rotation Controls */}
      <Modal
        visible={previewVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewModal}>
          <View style={styles.previewHeader}>
            <TouchableOpacity
              onPress={() => setPreviewVisible(false)}
              style={styles.previewCloseButton}
            >
              <X color="#fff" size={24} />
            </TouchableOpacity>

            <View style={styles.previewHeaderActions}>
              <TouchableOpacity
                onPress={() => {
                  if (selectedPreviewImage) {
                    const docToDelete = scannedDocuments.find(
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (docToDelete) {
                      removeDocument(docToDelete.id);
                    }
                  }
                }}
                style={styles.previewDeleteButton}
              >
                <Trash2 color="#fff" size={24} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.rotationControls}>
            <TouchableOpacity
              style={styles.rotationControlButton}
              onPress={() => rotateImageInPreview(-90)}
            >
              <RotateCcw size={24} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.rotationControlButton}
              onPress={() => rotateImageInPreview(90)}
            >
              <RotateCw size={24} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setCropMode(true)}
              style={styles.rotationControlButton}
            >
              <Crop size={24} color="#fff" />
            </TouchableOpacity>
            {cropMode && (
              <View
                style={{
                  position: 'absolute',
                  top: cropBox.y,
                  left: cropBox.x,
                  width: cropBox.width,
                  height: cropBox.height,
                  borderWidth: 2,
                  borderColor: '#00f',
                }}
              >
                {/* Corner handles */}
                <View
                  style={{
                    width: 20,
                    height: 20,
                    backgroundColor: '#fff',
                    position: 'absolute',
                    top: -10,
                    left: -10,
                  }}
                  {...responders.topLeft.panHandlers}
                />
                <View
                  style={{
                    width: 20,
                    height: 20,
                    backgroundColor: '#fff',
                    position: 'absolute',
                    top: -10,
                    right: -10,
                  }}
                  {...responders.topRight.panHandlers}
                />
                <View
                  style={{
                    width: 20,
                    height: 20,
                    backgroundColor: '#fff',
                    position: 'absolute',
                    bottom: -10,
                    left: -10,
                  }}
                  {...responders.bottomLeft.panHandlers}
                />
                <View
                  style={{
                    width: 20,
                    height: 20,
                    backgroundColor: '#fff',
                    position: 'absolute',
                    bottom: -10,
                    right: -10,
                  }}
                  {...responders.bottomRight.panHandlers}
                />

                {/* Apply button */}
                <TouchableOpacity
                  style={{
                    position: 'absolute',
                    bottom: -50,
                    left: 0,
                    right: 0,
                    alignItems: 'center',
                  }}
                  onPress={applyDraggableCrop}
                >
                  <Text
                    style={{
                      color: '#fff',
                      backgroundColor: '#6366F1',
                      padding: 8,
                      borderRadius: 6,
                    }}
                  >
                    <Check color="#fff" size={24} />
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {selectedPreviewImage && (
            <View style={styles.previewContent}>
              <Image
                source={{ uri: selectedPreviewImage }}
                style={styles.previewImage}
                resizeMode="contain"
              />

              <View style={styles.previewInfo}>
                <Text style={styles.previewInfoText}>
                  {scannedDocuments.findIndex(
                    (doc) =>
                      doc.imageUri === selectedPreviewImage ||
                      doc.editedUri === selectedPreviewImage
                  ) + 1}{' '}
                  of {scannedDocuments.length}
                </Text>
              </View>
            </View>
          )}

          {/* Navigation controls */}
          {scannedDocuments.length > 1 && (
            <View style={styles.previewNav}>
              <TouchableOpacity
                style={styles.previewNavButton}
                onPress={() => {
                  if (selectedPreviewImage) {
                    const currentIndex = scannedDocuments.findIndex(
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (currentIndex > 0) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex - 1].editedUri ||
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
                      (doc) =>
                        doc.imageUri === selectedPreviewImage ||
                        doc.editedUri === selectedPreviewImage
                    );
                    if (currentIndex < scannedDocuments.length - 1) {
                      setSelectedPreviewImage(
                        scannedDocuments[currentIndex + 1].editedUri ||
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
            </View>
          )}
        </View>
      </Modal>

      {/* Processing Overlay */}
      {isSaving && (
        <View style={styles.savingOverlay}>
          <View style={styles.savingCard}>
            <ActivityIndicator size="large" color="#6366F1" />
            <Text style={styles.savingText}>Saving documents...</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Common styles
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
    flexWrap: 'wrap',
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginHorizontal: 8,
    marginBottom: 8,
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

  // Tax Period styles
  taxPeriodsList: {
    paddingVertical: 10,
  },
  taxPeriodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  taxPeriodItemSelected: {
    borderColor: '#6366F1',
    backgroundColor: 'rgba(99, 102, 241, 0.05)',
  },
  taxPeriodIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#e5e7eb',
    marginRight: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  taxPeriodIconSelected: {
    backgroundColor: '#6366F1',
  },
  taxPeriodInfo: {
    flex: 1,
  },
  taxPeriodName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#333',
    marginBottom: 4,
  },
  taxPeriodNameSelected: {
    color: '#6366F1',
    fontWeight: '600',
  },
  taxPeriodDate: {
    fontSize: 14,
    color: '#666',
  },

  // Camera screen styles - completely redesigned
  cameraContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  camera: {
    flex: 1,
  },
  uiContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  cameraHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 50 : 30,
    paddingBottom: 10,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerButtonActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.7)',
  },
  headerCenter: {
    alignItems: 'center',
  },
  documentTypeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.7)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  documentTypeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },

  // Scan frame styles
  scanFrameContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  scanFrame: {
    width: '100%',
    aspectRatio: 0.7,
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  cornerTL: {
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
  cornerTR: {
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
  cornerBL: {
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
  cornerBR: {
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
  guideTextContainer: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  guideText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
    fontWeight: '500',
  },
  scannedPreview: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  scannedImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  scannedBadge: {
    position: 'absolute',
    bottom: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  scannedBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },

  // Bottom controls
  bottomControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    backgroundColor: 'transparent',
  },
  controlSide: {
    width: 70,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  controlCenter: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  captureButtonInner: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: '#6366F1',
  },
  captureText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    backgroundColor: 'transparent',
  },
  docStack: {
    width: 50,
    height: 70,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#fff',
    position: 'relative',
  },
  docStackImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  docCountBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  docCountText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  saveText: {
    color: '#fff',
    fontSize: 12,
    marginTop: 4,
    backgroundColor: 'transparent',
  },

  // Preview modal
  previewModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 20,
    paddingTop: Platform.OS === 'ios' ? 50 : 20,
    zIndex: 10,
  },
  previewHeaderActions: {
    flexDirection: 'row',
  },
  previewCloseButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewEditButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(99, 102, 241, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  previewDeleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(220,20,60,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewContent: {
    width: width,
    height: height * 0.7,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  previewInfo: {
    position: 'absolute',
    bottom: 20,
    alignItems: 'center',
  },
  previewInfoText: {
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    fontSize: 14,
  },
  previewNav: {
    position: 'absolute',
    bottom: 100,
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

  // Saving overlay
  savingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  savingCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    width: width * 0.8,
  },
  savingText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },

  // Other styles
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

  // Image editing styles - IMPROVED
  // Rotation controls in preview
  rotationControls: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 100 : 70,
    right: 20,
    flexDirection: 'row',
    zIndex: 10,
  },
  rotationControlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  // Preview processing overlay
  previewProcessingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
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
  },
  processingText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 12,
  },
});
