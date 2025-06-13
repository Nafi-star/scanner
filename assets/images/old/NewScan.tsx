'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
  FlatList,
  Image,
  SafeAreaView,
  ActivityIndicator,
  Modal,
  Alert,
  ScrollView,
  StyleSheet,
  Platform,
  PanResponder,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useCameraPermissions, CameraView } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import { useRouter, useNavigation } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import * as Print from 'expo-print';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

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
  fetchActiveTaxPeriods, // KEEP THIS ONE!
  fetchTaxYears, // NEW IMPORT for fetching tax years
  selectTaxYear, // NEW IMPORT for selecting a tax year
  fetchTaxPeriodsByTaxYear, // NEW IMPORT for year-specific tax periods
  selectTaxPeriod,
  clearTaxPeriods,
  clearTaxYears, // NEW IMPORT to clear tax years state if needed
  getBusinessIdFromOrganization, // NEW IMPORT if you use this helper
} from '@/store/slices/bussiness';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Import the new components
import CompanySelectionScreen from '@/components/scanner/CompanySelectionScreen';
import DocumentTypeSelectionScreen from '@/components/scanner/DocumentTypeSelectionScreen';
import TaxPeriodSelectionScreen from '@/components/scanner/TaxPeriodSelectionScreen';
import CameraScreen from '@/components/scanner/CameraScreen';
import ImagePreviewModal from '@/components/scanner/ImagePreviewModal';
import CropModal from '@/components/scanner/CropModal'; // Assuming this is also a new component

// Get device dimensions
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Device-independent constants for cropping that scale based on base units rather than pixels
// This ensures consistent behavior across different screen sizes and densities
const CROP_CONSTANTS = {
  // Use percentage-based values for sizes that should scale with the screen
  MIN_CROP_SIZE_PERCENTAGE: 0.1, // 10% of the crop container
  HANDLE_SIZE_PERCENTAGE: 0.06, // 6% of the smaller dimension for handles
  BORDER_WIDTH_PERCENTAGE: 0.005, // 0.5% of the smaller dimension for borders

  // Some fixed dimensions in dp (density-independent pixels) for elements that should be fixed size
  HANDLE_TOUCH_AREA: 44, // iOS minimum touch target size (in dp)
  GRID_LINE_WIDTH: 1,
};

// Define a type for scanned documents
interface ScannedDocument {
  id: string;
  imageUri: string;
  extractedText?: string;
  showInfo?: boolean;
  expandedText?: boolean;
  parsedData?: DocumentData;
  editedUri?: string;
  hasCheckmark?: boolean;
}

// Document types with Invoice as default
const DOCUMENT_TYPES = {
  purchase: ['Invoice', 'General', 'WH1', 'WH2'],
  sale: ['Invoice', 'General', 'GV1', 'GV2'],
  other: Object.values(OtherDocumentType),
};

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const dispatch = useDispatch<AppDispatch>();
  const [localSelectedTaxYearId, setLocalSelectedTaxYearId] =
    useState<number | null>(null);

  // Get companies from Redux store
  const {
    companies = [],
    selectedCompany: reduxSelectedCompany,
    taxYears = [], // NEW: State for fetched tax years
    selectedTaxYear: reduxSelectedTaxYear, // NEW: State for currently selected tax year
    activeTaxPeriods = [],
    selectedTaxPeriod: reduxSelectedTaxPeriod,
    loading: companiesLoading = false,
    taxYearsLoading = false, // NEW: Loading state for tax years
    taxPeriodsLoading = false, // NEW: Loading state for tax periods for any method
  } = useSelector((state: RootState) => state.bussiness);

  useEffect(() => {
    const fetchAndLogTaxYears = async () => {
      console.log(
        'DEBUG_API: Attempting to fetch tax years directly from API...'
      );
      try {
        const data = await dispatch(fetchTaxYears()).unwrap();
        console.log('DEBUG_API: Raw Tax Years API Data:', data);
      } catch (error) {
        console.error('DEBUG_API: Error fetching tax years:', error);
      }
    };

    fetchAndLogTaxYears();
  }, [dispatch]);

  // State for selection flow - Set Invoice as default for purchase and sale
  const [step, setStep] = useState<
    'company' | 'document' | 'taxPeriod' | 'scan'
  >('company');
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null);
  const [transactionType, setTransactionType] =
    useState<DocumentCategory>('purchase');
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(
    'Invoice'
  ); // Default to Invoice
  const [selectedTaxPeriod, setSelectedTaxPeriod] = useState<number | null>(
    null
  );

  useEffect(() => {
    if (taxYears.length > 0 && !reduxSelectedTaxYear && selectedCompany) {
      const activeYear = taxYears.find((y) => y.is_active);
      if (activeYear) {
        dispatch(selectTaxYear(activeYear.id));
        dispatch(
          fetchTaxPeriodsByTaxYear({
            businessId: parseInt(selectedCompany),
            taxYear: activeYear.year,
          })
        );
      }
    }
  }, [taxYears, selectedCompany, reduxSelectedTaxYear, dispatch]);

  const [permission, requestPermission] = useCameraPermissions();
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cropMode, setCropMode] = useState(false);
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');

  // Enhanced cropping state with device-independent calculations
  const [cropModalVisible, setCropModalVisible] = useState(false);
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [showCropConfirmation, setShowCropConfirmation] = useState(false);

  // Function to add checkmark overlay to image
  const addCheckmarkToImage = useCallback(
    async (imageUri: string): Promise<string> => {
      try {
        // Get image dimensions
        const { width: imgWidth, height: imgHeight } = await new Promise<{
          width: number;
          height: number;
        }>((resolve, reject) => {
          Image.getSize(
            imageUri,
            (width, height) => resolve({ width, height }),
            reject
          );
        });

        // Create a subtle processing effect that works consistently across devices
        const result = await ImageManipulator.manipulateAsync(
          imageUri,
          [
            // Just resize to the same dimensions to preserve the image quality
            { resize: { width: imgWidth, height: imgHeight } },
          ],
          {
            compress: 0.95, // Keep high quality
            format: ImageManipulator.SaveFormat.JPEG,
          }
        );

        return result.uri;
      } catch (error) {
        console.error('Error adding checkmark:', error);
        return imageUri; // Return original if failed
      }
    },
    []
  );

  // Function to open device-independent crop interface
  const openCropInterface = useCallback(() => {
    if (!selectedPreviewImage) return;
    setCropModalVisible(true);
  }, [selectedPreviewImage]);

  const handleCropApply = useCallback(
    async (croppedUri: string) => {
      const docIndex = scannedDocuments.findIndex(
        (doc) =>
          doc.imageUri === selectedPreviewImage ||
          doc.editedUri === selectedPreviewImage
      );

      if (docIndex !== -1) {
        const updated = [...scannedDocuments];
        updated[docIndex].editedUri = croppedUri;
        updated[docIndex].hasCheckmark = true; // Mark as processed
        setScannedDocuments(updated);
        setSelectedPreviewImage(croppedUri);
      }

      setCropModalVisible(false);
      setImageDimensions(null); // Reset to recalculate

      // Show confirmation button after cropping
      setShowCropConfirmation(true);
    },
    [scannedDocuments, selectedPreviewImage]
  );

  const handleConfirmCrop = useCallback(() => {
    // Hide confirmation and close preview
    setShowCropConfirmation(false);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
  }, []);

  const handleCropCancel = useCallback(() => {
    setCropModalVisible(false);
  }, []);

  const [isSaving, setIsSaving] = useState(false);
  const [scannedDocuments, setScannedDocuments] = useState<ScannedDocument[]>(
    []
  );
  const [previewVisible, setPreviewVisible] = useState(false);
  const [selectedPreviewImage, setSelectedPreviewImage] = useState<
    string | null
  >(null);
  const [showLastScannedInFrame, setShowLastScannedInFrame] = useState(false);
  const [lastScannedImage, setLastScannedImage] = useState<string | null>(
    null
  );
  const [refreshingCompanies, setRefreshingCompanies] = useState(false);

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
    if (
      selectedCompany &&
      transactionType === 'other' &&
      step === 'document' &&
      documentSubtype
    ) {
      const companyId = Number.parseInt(selectedCompany);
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

  // Get image dimensions when preview image changes
  useEffect(() => {
    if (selectedPreviewImage) {
      Image.getSize(
        selectedPreviewImage,
        (width, height) => {
          setImageDimensions({ width, height });
        },
        (error) => {
          console.error('Error getting image size:', error);
          setImageDimensions(null);
        }
      );
    }
  }, [selectedPreviewImage]);

  const resetScan = useCallback(() => {
    setStep('company');
    setSelectedCompany(null);
    setTransactionType('purchase');
    setDocumentSubtype('Invoice'); // Reset to Invoice default
    setSelectedTaxPeriod(null);
    setIsScanning(false);
    setScannedDocuments([]);
    setPreviewVisible(false);
    setSelectedPreviewImage(null);
    setIsProcessing(false);
    setIsSaving(false);
    setShowLastScannedInFrame(false);
    setLastScannedImage(null);
    setCropMode(false);
    setImageDimensions(null);
    setCropModalVisible(false);
    dispatch(clearTaxPeriods());
  }, [dispatch]);

  // Handle company selection
  const handleCompanySelect = useCallback((companyId: number) => {
    setSelectedCompany(String(companyId));
    dispatch(selectCompany(companyId));
  }, [dispatch]);

  // Handle document type selection with Invoice default
  const handleDocumentTypeSelect = useCallback((type: string) => {
    setDocumentSubtype(type);
  }, []);

  // Handle transaction type change with Invoice default
  const handleTransactionTypeChange = useCallback(
    (type: DocumentCategory) => {
      setTransactionType(type);
      // Set Invoice as default for purchase and sale, keep current for other
      if (type === 'purchase' || type === 'sale') {
        setDocumentSubtype('Invoice');
      } else {
        setDocumentSubtype(null);
      }
    },
    []
  );

  // Handle tax period selection
  const handleTaxPeriodSelect = useCallback((taxPeriodId: number) => {
    setSelectedTaxPeriod(taxPeriodId);
    dispatch(selectTaxPeriod(taxPeriodId));
  }, [dispatch]);

  // Handle next step in the flow
  const handleNext = useCallback(() => {
    if (step === 'company' && selectedCompany) {
      setStep('document');
    } else if (step === 'document') {
      if (transactionType === 'other') {
        setDocumentSubtype('Other Document');
        setStep('taxPeriod');
        if (selectedCompany) {
          const companyId = Number.parseInt(selectedCompany);
          dispatch(fetchActiveTaxPeriods(companyId));
        }
      } else if (documentSubtype && selectedCompany) {
        setStep('scan');
        setIsScanning(true);
      }
    } else if (step === 'taxPeriod' && selectedTaxPeriod) {
      setStep('scan');
      setIsScanning(true);
    }
  }, [step, selectedCompany, transactionType, documentSubtype, selectedTaxPeriod, dispatch]);

  const toggleFlash = useCallback(() => {
    setFlashMode((prev) => (prev === 'off' ? 'on' : 'off'));
  }, []);

  // Take a picture with the camera
  const takePicture = useCallback(async () => {
    if (!cameraRef.current || showLastScannedInFrame) return;
    try {
      setIsProcessing(true);

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        exif: true,
        flash: flashMode,
      });

      const newDocument: ScannedDocument = {
        id: Date.now().toString(),
        imageUri: photo.uri,
        hasCheckmark: false,
      };

      setScannedDocuments((prev) => [...prev, newDocument]);
      setLastScannedImage(photo.uri);
      setShowLastScannedInFrame(true);

      setTimeout(() => {
        setShowLastScannedInFrame(false);
        setLastScannedImage(null);
      }, 2000);

      setTimeout(() => {
        setIsProcessing(false);
      }, 500);
    } catch (error) {
      console.error('Camera error:', error);
      setIsProcessing(false);
    }
  }, [flashMode, showLastScannedInFrame]);

  // Save all documents to a PDF
  const saveDocumentsToPDF = useCallback(async () => {
    if (scannedDocuments.length === 0 || !documentSubtype || !selectedCompany) {
      return;
    }

    try {
      setIsSaving(true);

      const company = companies.find(
        (c) => String(c.businesses[0].id) === selectedCompany
      );
      console.log('Companyyyyyyy ....s', company);
      let companyName = 'Unknown';
      let companyId = undefined;

      if (company) {
        companyName = company.org_name.replace(/\s+/g, '_');
        companyId = company.businesses[0].id;
      }

      const timestamp = Date.now();
      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        throw new Error('Document directory not available');
      }

      const companyFolderPath = `${documentDir}${companyName}_documents/`;

      try {
        const folderInfo = await FileSystem.getInfoAsync(companyFolderPath);
        if (!folderInfo.exists) {
          await FileSystem.makeDirectoryAsync(companyFolderPath);
        }
      } catch (error) {
        console.log('Error creating company folder:', error);
      }

      const filename = `${transactionType}_${documentSubtype}_${timestamp}.pdf`;

      let imagesHtml = '';

      for (let i = 0; i < scannedDocuments.length; i++) {
        try {
          const doc = scannedDocuments[i];
          const imageUri = doc.editedUri || doc.imageUri;

          const processedImage = await ImageManipulator.manipulateAsync(
            imageUri,
            [],
            {
              compress: 0.8,
              format: ImageManipulator.SaveFormat.JPEG,
            }
          );

          const base64Image = await FileSystem.readAsStringAsync(
            processedImage.uri,
            {
              encoding: FileSystem.EncodingType.Base64,
            }
          );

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
                position: relative;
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

      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      const newUri = companyFolderPath + filename;
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      });

      const documentMetadata: DocumentMetadata = {
        name: `${documentSubtype} Document`,
        documentType: transactionType,
        documentSubtype: documentSubtype,
        companyId: companyId,
        companyName: company?.org_name,
        file_url: newUri,
      };

      if (transactionType === 'other' && selectedTaxPeriod) {
        documentMetadata.tax_period = selectedTaxPeriod;
      }

      try {
        const metadataKey = `document_metadata_${timestamp}`;
        await AsyncStorage.setItem(
          metadataKey,
          JSON.stringify(documentMetadata)
        );

        if (transactionType === 'other') {
          const uploadMetadata = {
            name: `file for ${documentSubtype}`,
            tax_period: selectedTaxPeriod,
            file_url: newUri,
          };

          await AsyncStorage.setItem(
            `upload_metadata_${timestamp}`,
            JSON.stringify(uploadMetadata)
          );
        }
      } catch (metadataError) {
        console.log('Error saving document metadata:', metadataError);
      }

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
  }, [
    scannedDocuments,
    documentSubtype,
    selectedCompany,
    companies,
    transactionType,
    selectedTaxPeriod,
    router,
  ]);

  // Remove a document from the list
  const removeDocument = useCallback((id: string) => {
    setScannedDocuments((prev) => {
      const newDocs = prev.filter((doc) => doc.id !== id);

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

      if (newDocs.length === 0) {
        setPreviewVisible(false);
        setSelectedPreviewImage(null);
      }

      return newDocs;
    });
  }, [selectedPreviewImage]);

  // Rotate image in preview - device independent
  const rotateImageInPreview = useCallback(
    async (degrees: number) => {
      if (!selectedPreviewImage) return;

      try {
        const docIndex = scannedDocuments.findIndex(
          (doc) =>
            doc.imageUri === selectedPreviewImage ||
            doc.editedUri === selectedPreviewImage
        );

        if (docIndex === -1) return;

        const doc = scannedDocuments[docIndex];
        const sourceUri = doc.editedUri || doc.imageUri;

        const result = await ImageManipulator.manipulateAsync(
          sourceUri,
          [{ rotate: degrees }],
          {
            compress: 0.95,
            format: ImageManipulator.SaveFormat.JPEG,
          }
        );

        const updatedDocs = [...scannedDocuments];
        updatedDocs[docIndex] = {
          ...doc,
          editedUri: result.uri,
        };

        setScannedDocuments(updatedDocs);
        setSelectedPreviewImage(result.uri);

        // Reset image dimensions to trigger recalculation
        setImageDimensions(null);
      } catch (error) {
        console.error('Error rotating image:', error);
      }
    },
    [selectedPreviewImage, scannedDocuments]
  );

  // Preview a document
  const previewDocument = useCallback((imageUri: string) => {
    setSelectedPreviewImage(imageUri);
    setPreviewVisible(true);
    setCropMode(false); // Reset crop mode when opening preview
    setShowCropConfirmation(false); // Reset confirmation state
  }, []);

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
        <Ionicons name="camera-outline" size={60} color="#6366F1" />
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
    const handleRefreshCompanies = async () => {
      setRefreshingCompanies(true);
      await dispatch(fetchCompanies());
      setRefreshingCompanies(false);
    };

    return (
      <CompanySelectionScreen
        companies={companies}
        selectedCompany={selectedCompany}
        handleCompanySelect={handleCompanySelect}
        handleNext={handleNext}
        companiesLoading={companiesLoading}
        refreshingCompanies={refreshingCompanies}
        handleRefreshCompanies={handleRefreshCompanies}
        router={router}
        transactionType={transactionType} // Pass for step indicator
      />
    );
  }

  // Render document type selection screen with Invoice default
  if (step === 'document') {
    return (
      <DocumentTypeSelectionScreen
        transactionType={transactionType}
        documentSubtype={documentSubtype}
        handleTransactionTypeChange={handleTransactionTypeChange}
        handleDocumentTypeSelect={handleDocumentTypeSelect}
        handleNext={handleNext}
        setStep={setStep}
        DOCUMENT_TYPES={DOCUMENT_TYPES}
      />
    );
  }

  // Render tax period selection screen for "other" document types
  if (step === 'taxPeriod') {
    return (
      <TaxPeriodSelectionScreen
        documentSubtype={documentSubtype}
        taxYears={taxYears}
        localSelectedTaxYearId={localSelectedTaxYearId}
        setLocalSelectedTaxYearId={setLocalSelectedTaxYearId}
        selectedCompany={selectedCompany}
        taxPeriodsLoading={taxPeriodsLoading}
        activeTaxPeriods={activeTaxPeriods}
        selectedTaxPeriod={selectedTaxPeriod}
        handleTaxPeriodSelect={handleTaxPeriodSelect}
        handleNext={handleNext}
        setStep={setStep}
        companiesLoading={companiesLoading}
        dispatch={dispatch}
      />
    );
  }

  // Render camera screen
  return (
    <View style={styles.cameraContainer}>
      <StatusBar
        style="dark"
        backgroundColor="#fff"
        translucent={false}
        hidden={false}
      />
      <CameraScreen
        cameraRef={cameraRef}
        cameraType={cameraType}
        flashMode={flashMode}
        setStep={setStep}
        transactionType={transactionType}
        documentSubtype={documentSubtype}
        toggleFlash={toggleFlash}
        showLastScannedInFrame={showLastScannedInFrame}
        lastScannedImage={lastScannedImage}
        isProcessing={isProcessing}
        takePicture={takePicture}
        scannedDocuments={scannedDocuments}
        previewDocument={previewDocument}
        isSaving={isSaving}
        saveDocumentsToPDF={saveDocumentsToPDF}
      />

      {/* Enhanced Image Preview Modal */}
      <ImagePreviewModal
        visible={previewVisible}
        selectedPreviewImage={selectedPreviewImage}
        scannedDocuments={scannedDocuments}
        removeDocument={removeDocument}
        rotateImageInPreview={rotateImageInPreview}
        openCropInterface={openCropInterface}
        cropMode={cropMode}
        showCropConfirmation={showCropConfirmation}
        handleConfirmCrop={handleConfirmCrop}
        setPreviewVisible={setPreviewVisible}
        setCropMode={setCropMode}
        setSelectedPreviewImage={setSelectedPreviewImage}
        setShowCropConfirmation={setShowCropConfirmation}
      />

      {/* Device-independent Professional Crop Modal */}
      <CropModal
        visible={cropModalVisible}
        imageUri={selectedPreviewImage}
        onApply={handleCropApply}
        onCancel={handleCropCancel}
        CROP_CONSTANTS={CROP_CONSTANTS}
      />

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

// Device-independent StyleSheet with improved crop functionality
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
    fontFamily: 'Inter_600SemiBold',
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
    fontFamily: 'Inter_600SemiBold',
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
    fontFamily: 'Inter_400Regular',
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
    fontFamily: 'Inter_600SemiBold',
    color: '#4b5563',
  },
  companyLogoTextSelected: {
    color: '#fff',
  },
  companyName: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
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
    fontFamily: 'Inter_600SemiBold',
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
    fontFamily: 'Inter_400Regular',
    color: '#4b5563',
  },
  radioTextSelected: {
    color: '#6366F1',
    fontFamily: 'Inter_400Regular',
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

  taxYearButtonBase: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 24,
    marginRight: 12,
    borderWidth: 2,
  },
  taxYearButtonSelected: {
    borderColor: '#6366F1',
  },
  taxYearButtonActive: {
    backgroundColor: '#D1FAE5',
    borderColor: '#10B981',
  },
  taxYearButtonDefault: {
    backgroundColor: '#F3F4F6',
    borderColor: '#D1D5DB',
  },
  taxYearTextSelected: {
    fontSize: 16,
    fontWeight: '700',
  },
  taxYearTextActive: {
    color: '#065F46',
    fontSize: 16,
    fontWeight: '700',
  },
  taxYearTextDefault: {
    color: '#1F2937',
    fontSize: 16,
    fontWeight: '700',
  },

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
  taxPeriodDate: {
    fontSize: 14,
    color: '#666',
  },

  // Camera screen styles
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
    fontFamily: 'Inter_400Regular',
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
    fontFamily: 'Inter_400Regular',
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
    fontFamily: 'Inter_400Regular',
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
  docProcessedIndicator: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: '#fff',
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButton: {
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  saveText: {
    color: '#fff',
    fontSize: 14,
    marginTop: 4,
    backgroundColor: 'transparent',
    fontFamily: 'Inter_600SemiBold',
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
  previewDeleteButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(220,20,60,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewContent: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.7,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  previewImage: {
    width: '90%',
    height: '90%',
    resizeMode: 'contain',
  },
  previewCheckmarkOverlay: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -20 }, { translateY: -20 }],
    zIndex: 5,
  },
  previewCheckmark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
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

  // Rotation controls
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
  rotationControlButtonActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.8)',
  },

  // Device-independent Professional Crop Modal Styles
  cropModalContainer: {
    flex: 1,
    backgroundColor: '#000',
  },
  cropModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  cropModalButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  cropModalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
  },
  cropModalApplyText: {
    color: '#007AFF',
    fontFamily: 'Inter_600SemiBold',
  },
  cropModalTitle: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
  },
  cropContainer: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000',
  },
  imageContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 1,
  },
  cropOverlayContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2,
  },
  overlaySection: {
    position: 'absolute',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cropAreaBox: {
    position: 'absolute',
    zIndex: 3,
  },
  gridOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  gridVertical: {
    width: CROP_CONSTANTS.GRID_LINE_WIDTH,
    height: '100%',
  },
  gridHorizontal: {
    height: CROP_CONSTANTS.GRID_LINE_WIDTH,
    width: '100%',
  },
  cropCenterArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  cornerHandle: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderColor: '#007AFF',
    zIndex: 4,
  },
  edgeHandle: {
    position: 'absolute',
    backgroundColor: 'transparent',
    zIndex: 4,
  },
  cropBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderColor: '#fff',
  },

  // Crop processing overlay styles
  cropProcessingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  cropProcessingCard: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  cropProcessingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    color: '#333',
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
    width: SCREEN_WIDTH * 0.8,
  },
  savingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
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
    fontFamily: 'Inter_400Regular',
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
    fontFamily: 'Inter_400Regular',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular',
  },
  refreshButton: {
    marginTop: 16,
    backgroundColor: '#6366F1',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  refreshButtonText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'center',
  },
  cropConfirmationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.8)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 22,
    marginLeft: 10,
    minWidth: 80,
    justifyContent: 'center',
  },
  cropConfirmationText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    marginLeft: 4,
  },
  flashButtonOn: {
    backgroundColor: 'rgba(255, 215, 0, 0.8)', // Gold for ON
  },
});