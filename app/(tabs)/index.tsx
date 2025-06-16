'use client';

import {
  View,
  Text,
  StyleSheet,
  Platform,
  Dimensions,
  Alert,
  Animated,
  SectionList,
  ActivityIndicator,
  BackHandler,
  ToastAndroid,
} from 'react-native';
import { useState, useCallback, useRef, useEffect } from 'react';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useDispatch, useSelector } from 'react-redux';
import type { AppDispatch, RootState } from '@/store/store';
import type { User } from '@/types/document';
import { StatusBar } from 'expo-status-bar';

// Add the BASE_URL import at the top of the file
import { BASE_URL } from '@/constants/config';

// Import our new components
import SearchBar from '../components/SearchBar';
import TabNavigation from '../components/TabNavigation';
import SelectionHeader from '../components/SelectionHeader';
import CompanySection from '../components/CompanySection';
import DocumentItem, { type SavedDocument } from '../components/DocumentItem';
import ActionSheet from '../components/ActionSheet';
import ProgressModal from '../components/ProgressModal';
import RenameModal from '../components/RenameModal';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import CompanyActionSheet from '../components/CompanyActionSheet';
import CompanyDeleteModal from '../components/CompanyDeleteModal';

// Interface for section data
interface Section {
  title: string;
  data: SavedDocument[];
  companyId?: number;
  documentCount?: number;
  sentCount?: number;
  isCompanyHeader?: boolean;
  isCollapsed?: boolean;
}

// Keys for AsyncStorage
const VIEWED_DOCUMENTS_KEY = 'viewed_documents';
const SENT_DOCUMENTS_KEY = 'sent_documents';
const COMPANY_FOLDER_MAPPING_KEY = 'company_folder_mapping';

const { width, height } = Dimensions.get('window');

export default function DocumentsScreen() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  // Get companies from Redux store
  const { companies, selectedCompany } = useSelector(
    (state: RootState) => state.bussiness
  );

  // State management
  const [documents, setDocuments] = useState<SavedDocument[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDocument, setSelectedDocument] =
    useState<SavedDocument | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [viewedDocuments, setViewedDocuments] = useState<string[]>([]);
  const [sentDocuments, setSentDocuments] = useState<string[]>([]);
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);

  // Company folder mapping
  const [companyFolderMapping, setCompanyFolderMapping] = useState<{
    [folderName: string]: number;
  }>({});

  // Modal states
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [newDocumentTitle, setNewDocumentTitle] = useState('');
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);

  // Company action states
  const [companyActionSheetVisible, setCompanyActionSheetVisible] =
    useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(
    null
  );
  const [selectedCompanyName, setSelectedCompanyName] = useState('');
  const [companyDeleteModalVisible, setCompanyDeleteModalVisible] =
    useState(false);
  const [companyDocumentCount, setCompanyDocumentCount] = useState(0);

  // Selection mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const [batchSendingInProgress, setBatchSendingInProgress] = useState(false);

  // Progress tracking
  const [processingStatus, setProcessingStatus] = useState('');
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [totalFiles, setTotalFiles] = useState(0);

  // UI states
  const [intentActive, setIntentActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    'all' | 'purchase' | 'sale' | 'others'
  >('all');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendingDocumentId, setSendingDocumentId] = useState<string | null>(
    null
  );
  const [collapsedCompanies, setCollapsedCompanies] = useState<number[]>([]);

  // Add these state variables after the existing useState declarations
  const [backPressCount, setBackPressCount] = useState(0);
  const backPressTimer = useRef<NodeJS.Timeout | null>(null);
  const backPressCountRef = useRef(0);

  // Handle double back press to exit
  const handleDoubleBackPress = () => {
    console.log('[BACK_PRESS] Back button pressed');

    if (backPressCountRef.current === 0) {
      console.log(
        '[BACK_PRESS] First press at root - waiting for second press'
      );
      backPressCountRef.current = 1;

      // ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);

      backPressTimer.current = setTimeout(() => {
        console.log('[BACK_PRESS] Timeout - resetting count');
        backPressCountRef.current = 0;
      }, 1000);

      return true;
    } else {
      if (backPressTimer.current) {
        clearTimeout(backPressTimer.current);
        backPressTimer.current = null;
      }

      console.log('[BACK_PRESS] Second press at root - exiting app');
      BackHandler.exitApp();
      return true;
    }
  };

  // User data
  const [USER, setUser] = useState<User | null>(null);

  // Animation
  const actionSheetAnimation = useRef(new Animated.Value(height)).current;
  const companyActionSheetAnimation = useRef(
    new Animated.Value(height)
  ).current;

  // Modify the useFocusEffect hook as follows:
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        console.log('[BACK_HANDLER] Hardware back button pressed');

        if (intentActive) return true;
        if (selectionMode) {
          setSelectionMode(false);
          setSelectedDocuments([]);
          return true;
        }
        if (actionSheetVisible) {
          setActionSheetVisible(false);
          return true;
        }
        if (companyActionSheetVisible) {
          setCompanyActionSheetVisible(false);
          return true;
        }
        if (deleteModalVisible) {
          setDeleteModalVisible(false);
          return true;
        }
        if (renameModalVisible) {
          setRenameModalVisible(false);
          return true;
        }
        if (showProgressModal) return true;
        if (companyDeleteModalVisible) {
          setCompanyDeleteModalVisible(false);
          return true;
        }
        if (isSending || batchSendingInProgress) return true;

        if (router.canGoBack()) {
          router.back();
          return true;
        }

        return handleDoubleBackPress(); // 👈 Only gets called once at root
      };

      const subscription = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress
      );

      console.log('[BACK_HANDLER] BackHandler subscription added');

      return () => {
        subscription.remove();
        console.log('[BACK_HANDLER] BackHandler subscription removed');

        if (backPressTimer.current) {
          clearTimeout(backPressTimer.current);
          console.log('[BACK_HANDLER] Cleared back press timer');
        }

        backPressCountRef.current = 0;
      };
    }, [
      intentActive,
      selectionMode,
      actionSheetVisible,
      companyActionSheetVisible,
      deleteModalVisible,
      renameModalVisible,
      showProgressModal,
      companyDeleteModalVisible,
      isSending,
      batchSendingInProgress,
    ])
  );

  // Load user data
  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await AsyncStorage.getItem('user');
        if (storedUser !== null) {
          const parsedUser = JSON.parse(storedUser);
          setUser(parsedUser);
        }
      } catch (error) {
        console.error('Error fetching user from storage', error);
      }
    };
    loadUser();
  }, []);

  // Load company folder mapping
  useEffect(() => {
    const loadMapping = async () => {
      try {
        const storedMapping = await AsyncStorage.getItem(
          COMPANY_FOLDER_MAPPING_KEY
        );
        if (storedMapping !== null) {
          const parsedMapping = JSON.parse(storedMapping);
          setCompanyFolderMapping(parsedMapping);
        }
      } catch (error) {
        console.error('Error loading company folder mapping:', error);
      }
    };
    loadMapping();
  }, []);

  // Helper function to save company folder mapping
  const saveCompanyFolderMapping = async (mapping: {
    [folderName: string]: number;
  }) => {
    try {
      await AsyncStorage.setItem(
        COMPANY_FOLDER_MAPPING_KEY,
        JSON.stringify(mapping)
      );
      setCompanyFolderMapping(mapping);
    } catch (error) {
      console.error('Error saving company folder mapping:', error);
    }
  };

  // Helper function to get company ID from folder name - FIXED to prioritize ID mapping
  const getCompanyIdFromFolder = async (
    folderName: string,
    companiesArray: any[]
  ): Promise<number | undefined> => {
    try {
      console.log(
        `[COMPANY_ID] Looking for company ID for folder: ${folderName}`
      );
      console.log(
        `[COMPANY_ID] Available companies:`,
        companiesArray.map((c) => `${c.org_name} (ID: ${c.businesses[0].id})`)
      );

      // FIRST PRIORITY: Check if we have a mapping for this folder (this is the most reliable)
      if (companyFolderMapping[folderName]) {
        const mappedCompanyId = companyFolderMapping[folderName];
        console.log(`[COMPANY_ID] Found in mapping: ${mappedCompanyId}`);

        // Verify the company still exists in the companies array
        const company = companiesArray.find(
          (c) => c.businesses[0].id === mappedCompanyId
        );
        if (company) {
          console.log(
            `[COMPANY_ID] Verified company exists: ${
              company.name || company.org_name
            } (ID: ${company.id})`
          );
          return mappedCompanyId;
        } else {
          console.warn(
            `[COMPANY_ID] Company ID ${mappedCompanyId} from mapping not found in companies array, removing from mapping`
          );
          // Remove invalid mapping
          const newMapping = { ...companyFolderMapping };
          delete newMapping[folderName];
          await saveCompanyFolderMapping(newMapping);
        }
      }

      // SECOND PRIORITY: Try to find by name and create mapping
      const companyName = folderName
        .replace('_documents', '')
        .replace(/_/g, ' ');
      console.log(`[COMPANY_ID] Extracted company name: ${companyName}`);

      // Try multiple matching strategies using the passed companies array
      let company = companiesArray.find((c) => c.name === companyName);

      if (!company) {
        company = companiesArray.find((c) => c.org_name === companyName);
      }

      if (!company) {
        company = companiesArray.find(
          (c) =>
            c.name &&
            c.name.replace(/\s+/g, '_') === companyName.replace(/\s+/g, '_')
        );
      }

      if (!company) {
        company = companiesArray.find(
          (c) =>
            c.org_name &&
            c.org_name.replace(/\s+/g, '_') === companyName.replace(/\s+/g, '_')
        );
      }

      // Try case-insensitive matching
      if (!company) {
        company = companiesArray.find(
          (c) => c.name && c.name.toLowerCase() === companyName.toLowerCase()
        );
      }

      if (!company) {
        company = companiesArray.find(
          (c) =>
            c.org_name && c.org_name.toLowerCase() === companyName.toLowerCase()
        );
      }

      if (company) {
        console.log(
          `[COMPANY_ID] Found company by name: ${
            company.name || company.org_name
          } (ID: ${company.id})`
        );
        // Create mapping for future use - this ensures consistency
        const newMapping = {
          ...companyFolderMapping,
          [folderName]: company.id,
        };
        await saveCompanyFolderMapping(newMapping);
        console.log(
          `[COMPANY_ID] Created new mapping: ${folderName} -> ${company.id}`
        );
        return company.id;
      }

      console.warn(`[COMPANY_ID] No company found for folder: ${folderName}`);
      console.warn(
        `[COMPANY_ID] Available companies:`,
        companiesArray.map((c) => `${c.org_name} (ID: ${c.businesses[0].id})`)
      );
      return undefined;
    } catch (error) {
      console.error(
        `[COMPANY_ID] Error finding company ID for folder ${folderName}:`,
        error
      );
      return undefined;
    }
  };

  // Helper function to get folder name from company ID
  const getFolderNameFromCompanyId = (
    companyId: number
  ): string | undefined => {
    // Find folder name by company ID in mapping
    const folderName = Object.keys(companyFolderMapping).find(
      (folder) => companyFolderMapping[folder] === companyId
    );

    if (folderName) {
      return folderName;
    }

    // Fallback: find company and generate folder name
    const company = companies.find((c) => c.businesses[0].id === companyId);
    if (company) {
      return `${(company.name || company.org_name || 'Unknown').replace(
        /\s+/g,
        '_'
      )}_documents`;
    }

    return undefined;
  };

  // Animation effects
  useEffect(() => {
    if (actionSheetVisible) {
      Animated.spring(actionSheetAnimation, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(actionSheetAnimation, {
        toValue: height,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [actionSheetVisible]);

  useEffect(() => {
    if (companyActionSheetVisible) {
      Animated.spring(companyActionSheetAnimation, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(companyActionSheetAnimation, {
        toValue: height,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [companyActionSheetVisible]);

  // Load initial data
  useFocusEffect(
    useCallback(() => {
      loadViewedDocuments();
      loadSentDocuments();
      loadSavedDocuments();
    }, [companies])
  );

  // Helper functions
  const loadViewedDocuments = async () => {
    try {
      const storedViewedDocs = await AsyncStorage.getItem(VIEWED_DOCUMENTS_KEY);
      if (storedViewedDocs) {
        setViewedDocuments(JSON.parse(storedViewedDocs));
      }
    } catch (error) {
      console.error('Error loading viewed documents:', error);
    }
  };

  const loadSentDocuments = async () => {
    try {
      const storedSentDocs = await AsyncStorage.getItem(SENT_DOCUMENTS_KEY);
      if (storedSentDocs) {
        setSentDocuments(JSON.parse(storedSentDocs));
      }
    } catch (error) {
      console.error('Error loading sent documents:', error);
    }
  };

  const saveViewedDocument = async (documentId: string) => {
    try {
      const updatedViewedDocs = [...viewedDocuments, documentId];
      setViewedDocuments(updatedViewedDocs);
      await AsyncStorage.setItem(
        VIEWED_DOCUMENTS_KEY,
        JSON.stringify(updatedViewedDocs)
      );
    } catch (error) {
      console.error('Error saving viewed document:', error);
    }
  };

  const saveSentDocument = async (documentId: string) => {
    try {
      const updatedSentDocs = [...sentDocuments, documentId];
      setSentDocuments(updatedSentDocs);
      await AsyncStorage.setItem(
        SENT_DOCUMENTS_KEY,
        JSON.stringify(updatedSentDocs)
      );

      const sentTimestamp = Date.now();
      const timestampKey = `sent_timestamp_${documentId}`;
      await AsyncStorage.setItem(timestampKey, sentTimestamp.toString());

      setDocuments((prevDocs) =>
        prevDocs.map((doc) =>
          doc.id === documentId
            ? { ...doc, isSent: true, sentAt: sentTimestamp }
            : doc
        )
      );
    } catch (error) {
      console.error('Error saving sent document:', error);
    }
  };

  // Company action handlers
  const handleCompanyMenu = (companyId: number, companyName: string) => {
    const companyDocs = documents.filter((doc) => doc.companyId === companyId);
    setSelectedCompanyId(companyId);
    setSelectedCompanyName(companyName);
    setCompanyDocumentCount(companyDocs.length);
    setCompanyActionSheetVisible(true);
  };

  const handleCompanyDelete = (
    companyId: number,
    companyName: string,
    documentCount: number
  ) => {
    setSelectedCompanyId(companyId);
    setSelectedCompanyName(companyName);
    setCompanyDocumentCount(documentCount);
    setCompanyDeleteModalVisible(true);
  };

  const deleteCompanyAndDocuments = async () => {
    if (!selectedCompanyId) {
      console.warn('No company selected for deletion.');
      return;
    }

    try {
      setIsLoading(true);

      // Temporarily store the documents for the selected company for metadata cleanup
      const documentsToDeleteMetadata = documents.filter(
        (doc) => doc.companyId === selectedCompanyId
      );

      // Immediately update UI state to give impression of instant deletion
      setDocuments((prevDocs) =>
        prevDocs.filter((doc) => doc.companyId !== selectedCompanyId)
      );
      setCollapsedCompanies((prev) =>
        prev.filter((id) => id !== selectedCompanyId)
      );
      setCompanyDeleteModalVisible(false); // Close modal
      setCompanyActionSheetVisible(false); // Also close company action sheet if open

      // Use the actual company name to generate the folder name for deletion
      // This is crucial because the getFolderNameFromCompanyId might rely on current mapping
      // which we are about to remove, or if the company name was changed.
      // Better to get it directly from the selectedCompanyName.
      const companyDisplayNameForFolder = selectedCompanyName.replace(
        /\s+/g,
        '_'
      );
      const expectedFolderName = `${companyDisplayNameForFolder}_documents`;

      const documentDir = FileSystem.documentDirectory;
      if (documentDir) {
        const companyFolderPath = `${documentDir}${expectedFolderName}/`;
        console.log(
          `[DELETE_COMPANY] Attempting to delete folder: ${companyFolderPath}`
        );

        try {
          const folderInfo = await FileSystem.getInfoAsync(companyFolderPath);
          if (folderInfo.exists && folderInfo.isDirectory) {
            console.log(
              `[DELETE_COMPANY] Folder exists, deleting: ${companyFolderPath}`
            );
            // Use FileSystem.deleteAsync with recursive: true for folders
            await FileSystem.deleteAsync(companyFolderPath, {
              idempotent: true,
            });
            console.log(
              `[DELETE_COMPANY] Deleted company folder: ${companyFolderPath}`
            );
          } else if (folderInfo.exists && !folderInfo.isDirectory) {
            console.warn(
              `[DELETE_COMPANY] Path exists but is not a directory: ${companyFolderPath}`
            );
            // If it's a file with the same name, consider deleting it or logging
            await FileSystem.deleteAsync(companyFolderPath, {
              idempotent: true,
            });
            console.log(
              `[DELETE_COMPANY] Deleted non-directory item at: ${companyFolderPath}`
            );
          } else {
            console.log(
              `[DELETE_COMPANY] Folder does not exist: ${companyFolderPath}`
            );
          }
        } catch (error) {
          console.error(
            `[DELETE_COMPANY] Error deleting company folder ${companyFolderPath}:`,
            error
          );
          // Don't re-throw, continue with metadata cleanup if file system delete failed for some reason
        }

        // Remove from folder mapping (even if folder deletion failed, keep mapping clean)
        const newMapping = { ...companyFolderMapping };
        // Find by value (companyId) and remove
        for (const folderNameInMap in newMapping) {
          if (newMapping[folderNameInMap] === selectedCompanyId) {
            delete newMapping[folderNameInMap];
            console.log(
              `[DELETE_COMPANY] Removed mapping for ${folderNameInMap} (ID: ${selectedCompanyId})`
            );
            break; // Assuming one folder per company ID
          }
        }
        await saveCompanyFolderMapping(newMapping);
      }

      // Clean up metadata for documents that *were* associated with this company
      // This part runs regardless of file system deletion success, ensuring data consistency
      await Promise.all(
        documentsToDeleteMetadata.map(async (doc) => {
          try {
            const timestampKey = `sent_timestamp_${doc.id}`;
            const metadataKey = `document_metadata_${doc.id}`;
            await AsyncStorage.removeItem(timestampKey);
            await AsyncStorage.removeItem(metadataKey);
            // Also update viewedDocuments and sentDocuments state
            setViewedDocuments((prev) => prev.filter((id) => id !== doc.id));
            setSentDocuments((prev) => prev.filter((id) => id !== doc.id));
            console.log(
              `[DELETE_COMPANY] Cleaned up metadata for document: ${doc.title} (${doc.id})`
            );
          } catch (error) {
            console.error(
              `[DELETE_COMPANY] Error cleaning up metadata for ${doc.id}:`,
              error
            );
          }
        })
      );

      // Re-save the updated viewed and sent document lists to AsyncStorage
      await AsyncStorage.setItem(
        VIEWED_DOCUMENTS_KEY,
        JSON.stringify(
          viewedDocuments.filter(
            (id) => !documentsToDeleteMetadata.some((doc) => doc.id === id)
          )
        )
      );
      await AsyncStorage.setItem(
        SENT_DOCUMENTS_KEY,
        JSON.stringify(
          sentDocuments.filter(
            (id) => !documentsToDeleteMetadata.some((doc) => doc.id === id)
          )
        )
      );

      Alert.alert(
        'Success',
        `Company "${selectedCompanyName}" and its documents have been deleted.`
      );
      setSelectedCompanyId(null);
      setSelectedCompanyName(''); // Clear selected company name
      setCompanyDocumentCount(0); // Reset document count
    } catch (error) {
      console.error(
        '[DELETE_COMPANY] Overall error deleting company and documents:',
        error
      );
      Alert.alert(
        'Error',
        `Failed to delete company and documents: ${error.message || error}`
      );
    } finally {
      setIsLoading(false);
      // Ensure documents are reloaded after deletion to reflect actual state
      loadSavedDocuments();
    }
  };

  // Document operations
  const openDocument = async (document: SavedDocument) => {
    try {
      if (!document.path) {
        console.log('No document path available');
        return;
      }

      if (intentActive) {
        Alert.alert(
          'Please Wait',
          'A document is already being opened. Please wait for it to complete.'
        );
        return;
      }

      if (document.isNew) {
        await saveViewedDocument(document.id);
        setDocuments((prevDocs) =>
          prevDocs.map((doc) =>
            doc.id === document.id ? { ...doc, isNew: false } : doc
          )
        );
      }

      setIntentActive(true);

      if (Platform.OS === 'ios') {
        await Sharing.shareAsync(document.path, {
          UTI: 'com.adobe.pdf',
          dialogTitle: `Open ${document.title}`,
        });
        setTimeout(() => setIntentActive(false), 1000);
      } else {
        try {
          const cUri = await FileSystem.getContentUriAsync(document.path);
          await IntentLauncher.startActivityAsync(
            'android.intent.action.VIEW',
            {
              data: cUri,
              flags: 1,
              type: 'application/pdf',
            }
          );
        } catch (error) {
          console.error('Error launching intent:', error);
          Alert.alert(
            'Error',
            'Could not open the document. Please try again later.'
          );
        } finally {
          setIntentActive(false);
        }
      }
    } catch (error) {
      console.error('Error opening document:', error);
      setIntentActive(false);
      Alert.alert('Error', 'Failed to open document: ' + error.message);
    }
  };

  // Update the loadSavedDocuments function to handle the new folder structure
  const loadSavedDocuments = async () => {
    try {
      setIsLoading(true);
      console.log('[LOAD_DOCS] Starting to load documents...');
      console.log(
        '[LOAD_DOCS] Available companies:',
        companies.map((c) => `${c.org_name} (${c.businesses[0].id})`)
      );

      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        console.error('[LOAD_DOCS] No document directory available');
        setIsLoading(false);
        return;
      }

      // Get all directories in the document directory
      const allFiles = await FileSystem.readDirectoryAsync(documentDir);
      console.log('[LOAD_DOCS] All files in document directory:', allFiles);

      // Filter for company folders (ending with "_documents")
      const companyFolders = allFiles.filter((file) =>
        file.endsWith('_documents')
      );
      console.log('[LOAD_DOCS] Company folders found:', companyFolders);

      let allDocuments: SavedDocument[] = [];

      if (companyFolders.length === 0) {
        console.log(
          '[LOAD_DOCS] No company folders found, checking root directory'
        );
        // If no company folders, check for PDFs in the root directory (backward compatibility)
        const rootFiles = allFiles.filter((file) => file.endsWith('.pdf'));
        if (rootFiles.length > 0) {
          // Process PDFs in root directory
          const rootDocs = await processFilesInDirectory(
            documentDir,
            rootFiles
          );
          allDocuments = rootDocs;
        }
      } else {
        // Process company folders
        for (const companyFolder of companyFolders) {
          try {
            console.log(
              `[LOAD_DOCS] Processing company folder: ${companyFolder}`
            );

            // Get company ID from folder name using Redux companies data
            const companyId = await getCompanyIdFromFolder(
              companyFolder,
              companies
            );
            const company = companies.find(
              (c) => c.businesses[0].id === companyId
            );
            const companyName = company
              ? company.org_name || company.name
              : companyFolder.replace('_documents', '').replace(/_/g, ' ');

            console.log(
              `[LOAD_DOCS] Company ID for ${companyFolder}: ${companyId}`
            );
            console.log(`[LOAD_DOCS] Company name: ${companyName}`);

            // Get files in the company folder
            const folderPath = `${documentDir}${companyFolder}/`;
            const files = await FileSystem.readDirectoryAsync(folderPath);
            const pdfFiles = files.filter((file) => file.endsWith('.pdf'));

            console.log(`[LOAD_DOCS] PDF files in ${companyFolder}:`, pdfFiles);

            if (pdfFiles.length > 0) {
              // Process each PDF file in this company folder
              const companyDocs = await processFilesInDirectory(
                folderPath,
                pdfFiles,
                companyName,
                companyId
              );
              allDocuments = [...allDocuments, ...companyDocs];
              console.log(
                `[LOAD_DOCS] Processed ${companyDocs.length} documents for ${companyFolder}`
              );
            }
          } catch (error) {
            console.error(
              `[LOAD_DOCS] Error processing company folder ${companyFolder}:`,
              error
            );
          }
        }
      }

      console.log(`[LOAD_DOCS] Total documents loaded: ${allDocuments.length}`);

      const uniqueCompanyIds = Array.from(
        new Set(
          allDocuments.map((doc) => doc.companyId).filter(Boolean) as number[]
        )
      );
      setCollapsedCompanies(uniqueCompanyIds);

      // If we found real documents, use them
      if (allDocuments.length > 0) {
        // Sort documents by timestamp (newest first)
        const sortedDocs = [...allDocuments].sort((a, b) => {
          return (b.timestamp || 0) - (a.timestamp || 0);
        });

        // Load sent documents data and apply to documents
        try {
          const storedSentDocs = await AsyncStorage.getItem(SENT_DOCUMENTS_KEY);
          const sentDocumentIds = storedSentDocs
            ? JSON.parse(storedSentDocs)
            : [];

          // Load sent timestamps
          const sentTimestamps: { [key: string]: number } = {};
          for (const docId of sentDocumentIds) {
            try {
              const timestampKey = `sent_timestamp_${docId}`;
              const storedTimestamp = await AsyncStorage.getItem(timestampKey);
              if (storedTimestamp) {
                sentTimestamps[docId] = Number.parseInt(storedTimestamp);
              }
            } catch (error) {
              console.log(`Error loading timestamp for ${docId}:`, error);
            }
          }

          // Update documents with sent status and timestamps
          const updatedDocs = sortedDocs.map((doc) => ({
            ...doc,
            isSent: sentDocumentIds.includes(doc.id),
            sentAt: sentTimestamps[doc.id] || undefined,
          }));

          console.log(
            '[LOAD_DOCS] Final documents with company info:',
            updatedDocs.map(
              (doc) =>
                `${doc.title} - Company: ${doc.companyName} (ID: ${doc.companyId})`
            )
          );

          setDocuments(updatedDocs);
          setSentDocuments(sentDocumentIds);
        } catch (error) {
          console.error('Error loading sent documents:', error);
          setDocuments(sortedDocs);
        }
      }

      setIsLoading(false);
    } catch (error) {
      console.error('[LOAD_DOCS] Error loading documents:', error);
      setIsLoading(false);
    }
  };

  const processFilesInDirectory = async (
    directoryPath: string,
    files: string[],
    companyPrefix?: string,
    companyId?: number
  ): Promise<SavedDocument[]> => {
    console.log(
      `[PROCESS_FILES] Processing ${files.length} files in ${directoryPath}`
    );
    console.log(`[PROCESS_FILES] Company: ${companyPrefix} (ID: ${companyId})`);

    return await Promise.all(
      files.map(async (file) => {
        const fileInfo = await FileSystem.getInfoAsync(directoryPath + file);
        const date = new Date(
          fileInfo.modificationTime
            ? fileInfo.modificationTime * 1000
            : Date.now()
        );

        // Extract title from filename (remove timestamp and .pdf)
        let title = file.replace('.pdf', '');

        // Determine document type from filename
        let documentType: 'purchase' | 'sale' | 'others' | undefined;
        let documentSubtype:
          | 'Invoice'
          | 'General'
          | 'WH1'
          | 'WH2'
          | 'GV1'
          | 'GV2'
          | 'Bill'
          | 'Others'
          | undefined;
        let taxPeriod = 1;

        if (title.toLowerCase().includes('purchase')) {
          documentType = 'purchase';
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('WH1')) documentSubtype = 'WH1';
          else if (title.includes('WH2')) documentSubtype = 'WH2';
          else if (title.includes('General')) documentSubtype = 'General';
        } else if (title.toLowerCase().includes('sale')) {
          documentType = 'sale';
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('GV1')) documentSubtype = 'GV1';
          else if (title.includes('GV2')) documentSubtype = 'GV2';
          else if (title.includes('General')) documentSubtype = 'General';
        } else if (title.toLowerCase().includes('other')) {
          documentType = 'others';
          documentSubtype = 'Others';
        }

        const parts = title.split('_');
        let timestamp: number | null = null;

        if (parts.length > 1) {
          const lastPart = parts[parts.length - 1];
          if (!isNaN(Number(lastPart))) {
            timestamp = Number(lastPart);
            title = parts.slice(0, -1).join('_');
          }
        }

        let thumbnail =
          'https://firebasestorage.googleapis.com/v0/b/dawaafinder-files.appspot.com/o/Group%2017(1).png?alt=media&token=69355b6f-08d8-4813-b31e-22eef97414b3';
        if (documentType === 'sale') {
          thumbnail =
            'https://firebasestorage.googleapis.com/v0/b/dawaafinder-files.appspot.com/o/Group%2018(1).png?alt=media&token=1c0592ac-66c3-4ce0-abda-3340186fe236';
        } else if (documentType === 'others') {
          thumbnail =
            'https://firebasestorage.googleapis.com/v0/b/dawaafinder-files.appspot.com/o/Group%2019(1).png?alt=media&token=adb2f4d8-eed3-46b7-bd8b-5e2e743de12f';
        }

        const id = `pdf-${directoryPath}-${file}`;
        const isNew = !viewedDocuments.includes(id);

        // PRIORITY 1: Use the passed company ID (from folder mapping)
        let finalCompanyId = companyId;
        let finalCompanyName = companyPrefix;

        const metadataKey = `document_metadata_${timestamp || Date.now()}`;
        const storedMetadata = await AsyncStorage.getItem(metadataKey);
        if (storedMetadata) {
          const metadata = JSON.parse(storedMetadata);
          if (metadata.companyId) {
            finalCompanyId = metadata.companyId;
            console.log(
              `[PROCESS_FILES] Using company ID from metadata: ${finalCompanyId}`
            );

            // Get the current company name from Redux store using the ID
            const company = companies.find(
              (c) => c.businesses[0].id === metadata.companyId
            );
            if (company) {
              finalCompanyName = company.org_name;
              console.log(
                `[PROCESS_FILES] Updated company name from Redux: ${finalCompanyName}`
              );
            }

            if (documentType === 'others' && metadata.tax_period) {
              taxPeriod = metadata.tax_period;
              console.log(
                `[PROCESS_FILES] Using tax period from metadata: ${taxPeriod}`
              );
            }
          }
          try {
            const metadataKey = `document_metadata_${timestamp || Date.now()}`;
            const metadata = {
              companyId: finalCompanyId,
              companyName: finalCompanyName,
              documentType,
              documentSubtype,
              file_url: directoryPath + file,
              name: documentSubtype || 'Document',
              ...(documentType === 'others' && taxPeriod
                ? { tax_period: taxPeriod }
                : {}),
            };
            await AsyncStorage.setItem(metadataKey, JSON.stringify(metadata));
            console.log(
              `[PROCESS_FILES] Saved/updated metadata for ${file} with company ID: ${finalCompanyId} ${
                documentType === 'others' ? ` and tax period: ${taxPeriod}` : ''
              }`
            );
          } catch (error) {
            console.log(
              `[PROCESS_FILES] Error saving metadata for ${file}:`,
              error
            );
          }
        }

        // PRIORITY 2: If no company ID passed, try to load from metadata
        if (!finalCompanyId) {
          try {
            const metadataKey = `document_metadata_${timestamp || Date.now()}`;
            const storedMetadata = await AsyncStorage.getItem(metadataKey);
            if (storedMetadata) {
              const metadata = JSON.parse(storedMetadata);
              if (metadata.companyId) {
                finalCompanyId = metadata.companyId;
                console.log(
                  `[PROCESS_FILES] Using company ID from metadata: ${finalCompanyId}`
                );

                // Get the current company name from Redux store using the ID
                const company = companies.find(
                  (c) => c.businesses[0].id === metadata.companyId
                );
                if (company) {
                  finalCompanyName = company.org_name || company.name;
                  console.log(
                    `[PROCESS_FILES] Updated company name from Redux: ${finalCompanyName}`
                  );
                }

                if (documentType === 'others' && metadata.tax_period) {
                  taxPeriod = metadata.tax_period;
                  console.log(
                    `[PROCESS_FILES] Using tax period from metadata: ${taxPeriod}`
                  );
                }
              }
            }
          } catch (error) {
            console.log(
              `[PROCESS_FILES] Error loading metadata for ${file}:`,
              error
            );
          }
        }

        // PRIORITY 3: If we have company info, save/update metadata for consistency
        if (finalCompanyId && finalCompanyName) {
          const metadataKey = `document_metadata_${timestamp || Date.now()}`;
          const storedMetadata = await AsyncStorage.getItem(metadataKey);

          if (storedMetadata) {
            const metadata = JSON.parse(storedMetadata);
            if (metadata.companyId) {
              finalCompanyId = metadata.companyId;
              console.log(
                `[PROCESS_FILES] Using company ID from metadata: ${finalCompanyId}`
              );

              // Get the current company name from Redux store using the ID
              const company = companies.find(
                (c) => c.businesses[0].id === metadata.companyId
              );
              if (company) {
                finalCompanyName = company.org_name || company.name;
                console.log(
                  `[PROCESS_FILES] Updated company name from Redux: ${finalCompanyName}`
                );
              }

              if (documentType === 'others' && metadata.tax_period) {
                taxPeriod = metadata.tax_period;
                console.log(
                  `[PROCESS_FILES] Using tax period from metadata: ${taxPeriod}`
                );
              }
            }
          }

          try {
            const metadataKey = `document_metadata_${timestamp || Date.now()}`;
            const metadata = {
              companyId: finalCompanyId,
              companyName: finalCompanyName,
              documentType,
              documentSubtype,
              file_url: directoryPath + file,
              name: documentSubtype || 'Document',
              ...(documentType === 'others' && taxPeriod
                ? { tax_period: taxPeriod }
                : {}),
            };
            await AsyncStorage.setItem(metadataKey, JSON.stringify(metadata));
            console.log(
              `[PROCESS_FILES] Saved/updated metadata for ${file} with company ID: ${finalCompanyId} ${
                documentType === 'others' ? ` and tax period: ${taxPeriod}` : ''
              }`
            );
          } catch (error) {
            console.log(
              `[PROCESS_FILES] Error saving metadata for ${file}:`,
              error
            );
          }
        }

        // Use the display title with current company name
        const displayTitle =
          finalCompanyName && documentSubtype
            ? `${finalCompanyName} - ${documentSubtype}`
            : title;

        if (!finalCompanyId) {
          console.warn(
            `[PROCESS_FILES] Document ${displayTitle} has no company ID!`
          );
        } else {
          console.log(
            `[PROCESS_FILES] Document ${displayTitle} assigned to company ID: ${finalCompanyId}`
          );
        }

        const fileSizeInBytes = fileInfo.size || 0;
        const fileSizeInMB = (fileSizeInBytes / (1024 * 1024)).toFixed(1);
        const documentSize = `${fileSizeInMB} MB`;

        const status = {
          inDatabase: Math.random() > 0.2,
          recorded: Math.random() > 0.4,
          reported: Math.random() > 0.6,
        };

        return {
          id,
          title: displayTitle,
          date: date.toISOString().split('T')[0],
          thumbnail,
          path: directoryPath + file,
          isPdf: true,
          documentType,
          documentSubtype,
          isNew,
          timestamp: timestamp || fileInfo.modificationTime * 1000,
          companyName: finalCompanyName,
          companyId: finalCompanyId,
          documentSize,
          status,
          taxPeriod: documentType === 'others' ? taxPeriod : undefined,
          isSent: false,
          sentAt: undefined,
        };
      })
    );
  };

  // Upload a single file and get its URL
  const uploadSingleFile = async (
    filePath: string,
    token: string
  ): Promise<string> => {
    // Create a FormData object to send the file
    const formData = new FormData();

    // Get the file name from the path
    const fileName = filePath.split('/').pop() || 'document.pdf';

    console.log(`[UPLOAD] Starting upload for file: ${fileName}`);

    // Append the file to the FormData
    formData.append('files', {
      uri: filePath,
      name: fileName,
      type: 'application/pdf',
    } as any);

    console.log(
      `[UPLOAD] Sending request to: https://trmsfile.betale.et/api/v1/files/upload/`
    );

    // Upload the file to the server
    const uploadResponse = await fetch(
      `https://trmsfile.betale.et/api/v1/files/upload/`,
      {
        method: 'POST',
        body: formData,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      }
    );

    console.log(`[UPLOAD] Response status: ${uploadResponse.status}`);

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.log(`[UPLOAD] Error: ${errorText}`);
      throw new Error(`File upload failed: ${errorText}`);
    }

    const uploadResult = await uploadResponse.json();
    console.log(`[UPLOAD] Response data: ${JSON.stringify(uploadResult)}`);

    // Get the file URL from the response
    const fileUrl =
      uploadResult.data?.files[0]?.url || uploadResult.data?.files[0]?.filename;

    if (!fileUrl) {
      console.log(`[UPLOAD] Error: No URL in response`);
      throw new Error('File upload response does not contain a URL');
    }

    const fullUrl = fileUrl;
    console.log(`[UPLOAD] Successfully uploaded. URL: ${fullUrl}`);

    return fileUrl;
  };

  // Send special document subtypes (WH1, WH2, GV1, GV2) individually to updated-files endpoint
  const sendSpecialDocumentToAPI = async (document: SavedDocument) => {
    if (!document.path) return false;

    try {
      // Only set these if not being called from batch process
      if (!batchSendingInProgress) {
        setIsSending(true);
        setSendingDocumentId(document.id);
        setActionSheetVisible(false);
      }

      // Get the auth token
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        if (!batchSendingInProgress) {
          Alert.alert('Error', 'No authentication token available');
        }
        return false;
      }

      // First upload the file to get a URL
      console.log('[SEND SPECIAL] Uploading file:', document.path);
      const fileUrl = await uploadSingleFile(document.path, token);
      const fullUrl = fileUrl;
      console.log('[SEND SPECIAL] Uploaded file URL:', fullUrl);

      // Get company ID for business field
      const companyId = document.companyId;
      console.log('[SEND SPECIAL] Document:', document);
      console.log('[SEND SPECIAL] Company ID:', companyId);

      if (!companyId) {
        if (!batchSendingInProgress) {
          Alert.alert('Error', 'No company ID available for this document');
        }
        return false;
      }

      // Create the payload for special document subtypes
      const payload = {
        file: {
          url: fullUrl,
          type: document.documentSubtype?.toUpperCase() || 'INVOICE',
        },
        business: companyId,
      };

      console.log('[SEND SPECIAL] Sending payload:', JSON.stringify(payload));
      console.log(
        '[SEND SPECIAL] Sending to:',
        `${BASE_URL}/transactions/updated-files/`
      );

      // Send the payload to the special endpoint
      const response = await fetch(`${BASE_URL}/transactions/updated-files/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      console.log('[SEND SPECIAL] Response status:', response.status);

      if (!response.ok) {
        const responseText = await response.text();
        console.log('[SEND SPECIAL] Response error:', responseText);
        throw new Error('Failed to send document to server');
      }

      const responseData = await response.json();
      console.log(
        '[SEND SPECIAL] Response data:',
        JSON.stringify(responseData)
      );

      // Mark document as sent
      await saveSentDocument(document.id);

      // Only show alert if not being called from batch process
      if (!batchSendingInProgress) {
        // Alert.alert('Success', `Document sent successfully.`);
        console.log('Sent ....');
      }

      return true;
    } catch (error) {
      console.error('[SEND SPECIAL] Error sending document:', error);

      // Only show alert if not being called from batch process
      if (!batchSendingInProgress) {
        Alert.alert('Error', `Failed to send document: ${error.message}`);
      }

      return false;
    } finally {
      // Only reset if not being called from batch process
      if (!batchSendingInProgress) {
        setIsSending(false);
        setSendingDocumentId(null);
      }
    }
  };

  // Send "others" type documents to the API
  const sendOthersDocumentToAPI = async (document: SavedDocument) => {
    if (!document.path) return false;

    try {
      // Only set these if not being called from batch process
      if (!batchSendingInProgress) {
        setIsSending(true);
        setSendingDocumentId(document.id);
        setActionSheetVisible(false);
      }

      // Get the auth token
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        if (!batchSendingInProgress) {
          Alert.alert('Error', 'No authentication token available');
        }
        return false;
      }

      // First upload the file to get a URL
      console.log('[SEND OTHERS] Uploading file:', document.path);
      const fileUrl = await uploadSingleFile(document.path, token);
      const fullUrl = fileUrl;
      console.log('[SEND OTHERS] Uploaded file URL:', fullUrl);

      // Create the payload for "others" document type
      const payload = {
        name: document.title,
        tax_period: document.taxPeriod,
        file_url: fullUrl,
      };

      console.log('[SEND OTHERS] Sending payload:', JSON.stringify(payload));
      console.log(
        '[SEND OTHERS] Sending to:',
        `${BASE_URL}/report/vat-declaration-extra-files/`
      );

      // Send the payload to the server
      const response = await fetch(
        `${BASE_URL}/report/vat-declaration-extra-files/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      console.log('[SEND OTHERS] Response status:', response.status);

      if (!response.ok) {
        const responseText = await response.text();
        console.log('[SEND OTHERS] Response error:', responseText);
        throw new Error('Failed to send document to server');
      }

      const responseData = await response.json();
      console.log('[SEND OTHERS] Response data:', JSON.stringify(responseData));

      // Mark document as sent
      await saveSentDocument(document.id);

      // Only show alert if not being called from batch process
      if (!batchSendingInProgress) {
        // Alert.alert('Success', `Document sent successfully`);
        console.log('Sent ....');
      }

      return true;
    } catch (error) {
      console.error('[SEND OTHERS] Error sending document:', error);

      // Only show alert if not being called from batch process
      if (!batchSendingInProgress) {
        Alert.alert('Error', `Failed to send document: ${error.message}`);
      }

      return false;
    } finally {
      // Only reset if not being called from batch process
      if (!batchSendingInProgress) {
        setIsSending(false);
        setSendingDocumentId(null);
      }
    }
  };

  // Helper function to check if a batch contains only special subtypes
  const isOnlySpecialSubtypes = (
    documents: SavedDocument[],
    documentType: 'purchase' | 'sale'
  ): boolean => {
    const specialSubtypes =
      documentType === 'purchase'
        ? ['WH1', 'WH2', 'General']
        : ['GV1', 'GV2', 'General'];

    // Filter documents by the specified type
    const typeDocuments = documents.filter(
      (doc) => doc.documentType === documentType
    );

    if (typeDocuments.length === 0) return false;

    // Check if ALL documents of this type have special subtypes
    return typeDocuments.every(
      (doc) =>
        doc.documentSubtype && specialSubtypes.includes(doc.documentSubtype)
    );
  };

  // Helper function to process batches by type
  const processBatchByType = async (
    documents,
    transactionType,
    token,
    userId,
    startIndex,
    totalDocs,
    results,
    failedDocs
  ) => {
    // Group documents by company ID
    const documentsByCompany = documents.reduce((groups, doc) => {
      const companyId = doc.companyId;

      // Skip documents without valid company ID
      if (!companyId || companyId === 0) {
        console.error(
          `[BATCH] Document ${doc.title} has invalid company ID: ${companyId}`
        );
        failedDocs.push(`${doc.title} (missing company)`);
        return groups;
      }

      if (!groups[companyId]) {
        groups[companyId] = {
          docs: [],
          companyName: doc.companyName || 'Unknown Company',
        };
      }
      groups[companyId].docs.push(doc);
      return groups;
    }, {});

    let processedFiles = startIndex;

    // Process each company's documents
    for (const companyId in documentsByCompany) {
      const companyDocs = documentsByCompany[companyId].docs;
      const companyName = documentsByCompany[companyId].companyName;

      // Double-check company ID is valid
      const numericCompanyId = Number(companyId);
      if (!numericCompanyId || numericCompanyId === 0) {
        console.error(
          `[BATCH] Invalid company ID for ${companyName}: ${companyId}`
        );
        companyDocs.forEach((doc) =>
          failedDocs.push(`${doc.title} (invalid company ID)`)
        );
        continue;
      }

      console.log(
        `[BATCH] Starting batch upload of ${companyDocs.length} ${transactionType} documents for company: ${companyName} (ID: ${numericCompanyId})`
      );

      const uploadedFiles = [];

      // Upload each document for this company
      for (let i = 0; i < companyDocs.length; i++) {
        const doc = companyDocs[i];
        processedFiles++;
        setCurrentFileIndex(processedFiles);
        setProcessingStatus(`Uploading ${doc.title}...`);

        try {
          console.log(
            `[BATCH] Processing document ${i + 1}/${companyDocs.length}: ${
              doc.title
            }`
          );
          console.log(`[BATCH] File path: ${doc.path}`);

          // Upload the file and get its URL
          setProcessingStatus(
            `Uploading file ${processedFiles}/${totalDocs}...`
          );
          const fileUrl = await uploadSingleFile(doc.path!, token);
          const fullUrl = fileUrl;

          console.log(`[BATCH] Successfully uploaded file. URL: ${fullUrl}`);

          uploadedFiles.push({
            url: fullUrl,
            type: doc.documentSubtype?.toUpperCase() || 'INVOICE',
          });

          results.push({
            title: doc.title,
            url: fullUrl,
            success: true,
            documentId: doc.id,
          });

          console.log(
            `[BATCH] Added to batch: ${doc.title} with URL: ${fullUrl}`
          );
        } catch (error) {
          console.error(
            `[BATCH] Error uploading document ${doc.title}:`,
            error
          );
          failedDocs.push(doc.title);
        }
      }

      // If we have any successfully uploaded files for this company, send them as a batch
      if (uploadedFiles.length > 0) {
        setProcessingStatus(
          `Sending ${transactionType} batch for company ${companyName}...`
        );
        console.log(
          `[BATCH] All files uploaded. Sending batch of ${uploadedFiles.length} ${transactionType} files to server for company ${companyName}`
        );

        // Create the payload with the new JSON structure
        const payload = {
          name: `${companyName} - ${transactionType} Upload (${uploadedFiles.length} files)`,
          files: uploadedFiles,
          transaction_type: transactionType,
          service_type: 'Goods',
          business_id: numericCompanyId, // Use the validated numeric company ID
          amount: '0',
          vat: '0',
          created_by: USER?.id || 0,
        };

        // Final validation
        if (!payload.business_id || payload.business_id === 0) {
          console.error(
            `[BATCH] Final validation failed - Invalid business_id for company ${companyName}: ${payload.business_id}`
          );
          uploadedFiles.forEach((_, index) => {
            failedDocs.push(
              `${
                companyDocs[index]?.title || 'Unknown'
              } (company validation failed)`
            );
          });
          continue;
        }

        console.log(`[BATCH] Using company ID: ${numericCompanyId}`);
        console.log(`[BATCH] Payload business_id: ${payload.business_id}`);
        console.log(
          `[BATCH] Sending payload to ${BASE_URL}/transactions/minimal-create/:`
        );
        console.log(JSON.stringify(payload, null, 2));

        try {
          // Send the payload to the server
          const response = await fetch(
            `${BASE_URL}/transactions/minimal-create/`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(payload),
            }
          );

          console.log(`[BATCH] Server response status: ${response.status}`);

          if (!response.ok) {
            const responseText = await response.text();
            console.log(`[BATCH] Server response error: ${responseText}`);
            throw new Error(
              `Failed to send documents to server: ${responseText}`
            );
          }

          const responseData = await response.json();
          console.log(
            `[BATCH] Server response data: ${JSON.stringify(
              responseData,
              null,
              2
            )}`
          );
          console.log(`[BATCH] Batch sending completed successfully`);
        } catch (error) {
          console.error(`[BATCH] Error sending batch to server:`, error);
          companyDocs.forEach((doc) =>
            failedDocs.push(`${doc.title} (server error)`)
          );
        }
      }
    }
  };

  const sendDocumentToAPI = async (document: SavedDocument) => {
    if (!document.path) return;

    // Check if document is already sent
    if (document.isSent) {
      Alert.alert('Already Sent', 'This document has already been sent.');
      return;
    }

    // Check if this is a special subtype that should be sent individually to updated-files endpoint
    // ONLY when sent individually (not in batch)
    const specialSubtypes = ['WH1', 'WH2', 'GV1', 'GV2', 'General'];
    if (
      document.documentSubtype &&
      specialSubtypes.includes(document.documentSubtype)
    ) {
      await sendSpecialDocumentToAPI(document);
      return;
    }

    // If document type is "others", use the specific function for that
    if (document.documentType === 'others') {
      await sendOthersDocumentToAPI(document);
      return;
    }

    try {
      setIsSending(true);
      setSendingDocumentId(document.id);
      setActionSheetVisible(false);

      // Get the auth token
      const token = await AsyncStorage.getItem('token');

      if (!token) {
        Alert.alert('Error', 'No authentication token available');
        return;
      }

      // First upload the file to get a URL
      console.log('[SEND] Uploading file:', document.path);
      const fileUrl = await uploadSingleFile(document.path, token);
      const fullUrl = fileUrl;
      console.log('[SEND] Uploaded file URL:', fullUrl);

      // Get company ID
      const companyId = document.companyId;
      console.log('[SEND] Document company ID:', companyId);
      const companyName = document.companyName || 'Unknown Company';

      // Get the logged in user ID for created_by
      const userId = USER?.id;
      if (!userId) {
        console.log(
          '[SEND] Warning: No user ID available for created_by field'
        );
      }

      // Create the payload with the new JSON structure
      const payload = {
        name: `${document.title || 'Document'}`,
        files: [
          {
            url: fullUrl,
            type: document.documentSubtype?.toUpperCase() || 'INVOICE',
          },
        ],
        transaction_type:
          document.documentType === 'sale' ? 'Sales' : 'Purchase',
        service_type: 'Goods',
        business_id: companyId,
        amount: '0',
        vat: '0',
        created_by: USER?.id || 0,
      };

      console.log('[SEND] Using company ID:', companyId);
      console.log('[SEND] Using company name:', companyName);
      console.log('[SEND] Using user ID for created_by:', USER?.id);
      console.log('[SEND] Sending payload:', JSON.stringify(payload));
      console.log(
        '[SEND] Sending to:',
        `${BASE_URL}/transactions/minimal-create/`
      );

      // Send the payload to the server
      const response = await fetch(`${BASE_URL}/transactions/minimal-create/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      console.log('[SEND] Response status:', response.status);

      if (!response.ok) {
        const responseText = await response.text();
        console.log('[SEND] Response error:', responseText);
        throw new Error('Failed to send document to server');
      }

      const responseData = await response.json();
      console.log('[SEND] Response data:', JSON.stringify(responseData));

      // Mark document as sent
      await saveSentDocument(document.id);

      // Alert.alert('Success', `Document sent successfully`);
      console.log('Sent ....');
    } catch (error) {
      console.error('[SEND] Error sending document:', error);
      Alert.alert('Error', `Failed to send document: ${error.message}`);
    } finally {
      setIsSending(false);
      setSendingDocumentId(null);
    }
  };

  const shareDocument = async (document: SavedDocument) => {
    if (!document.path) return;
    try {
      if (intentActive) {
        Alert.alert(
          'Please Wait',
          'Another operation is in progress. Please wait for it to complete.'
        );
        return;
      }
      setIntentActive(true);
      await Sharing.shareAsync(document.path);
      setTimeout(() => setIntentActive(false), 1000);
    } catch (error) {
      console.error('Error sharing document:', error);
      setIntentActive(false);
      Alert.alert('Error', 'Failed to share document: ' + error.message);
    }
  };

  const deleteDocument = async () => {
    if (!selectedDocument?.path) return;
    try {
      await FileSystem.deleteAsync(selectedDocument.path);
      setDocuments((currentDocs) =>
        currentDocs.filter((doc) => doc.id !== selectedDocument.id)
      );
      setDeleteModalVisible(false);
      setSelectedDocument(null);
    } catch (error) {
      console.error('Error deleting document:', error);
      Alert.alert('Error', 'Failed to delete document completely');
    }
  };

  const renameDocument = async () => {
    // Implement rename logic
    setRenameModalVisible(false);
    setSelectedDocument(null);
  };

  // UI event handlers
  const handleDocumentPress = (document: SavedDocument) => {
    if (selectionMode) {
      if (document.documentType === 'others' || document.isSent) {
        const message =
          document.documentType === 'others'
            ? "Documents of type 'Others' must be sent individually."
            : 'This document has already been sent.';
        Alert.alert('Cannot Select', message, [{ text: 'OK' }]);
        return;
      }
      toggleDocumentSelection(document.id);
    } else {
      openDocument(document);
    }
  };

  const handleLongPress = (documentId: string) => {
    const document = documents.find((doc) => doc.id === documentId);
    if (document && (document.documentType === 'others' || document.isSent)) {
      const message =
        document.documentType === 'others'
          ? "Documents of type 'Others' must be sent individually."
          : 'This document has already been sent.';
      Alert.alert('Cannot Select', message, [{ text: 'OK' }]);
      return;
    }

    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedDocuments([documentId]);
    }
  };

  const toggleDocumentSelection = (documentId: string) => {
    const document = documents.find((doc) => doc.id === documentId);
    if (document && (document.documentType === 'others' || document.isSent)) {
      const message =
        document.documentType === 'others'
          ? "Documents of type 'Others' sent it individually."
          : 'This document has already been sent.';
      Alert.alert('Cannot Select', message, [{ text: 'OK' }]);
      return;
    }

    setSelectedDocuments((prev) => {
      if (prev.includes(documentId)) {
        return prev.filter((id) => id !== documentId);
      } else {
        return [...prev, documentId];
      }
    });
  };

  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    setSelectedDocuments([]);
  };

  const toggleCompanyCollapse = (companyId: number) => {
    setCollapsedCompanies((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  const showActionSheet = (documentId: string) => {
    setSelectedDocument(documents.find((doc) => doc.id === documentId) || null);
    setActionSheetVisible(true);
  };

  const showRenameModal = (document: SavedDocument) => {
    setSelectedDocument(document);
    setNewDocumentTitle(document.title);
    setRenameModalVisible(true);
    setActionSheetVisible(false);
  };

  const showDeleteConfirmation = (document: SavedDocument) => {
    setSelectedDocument(document);
    setDeleteModalVisible(true);
  };

  const sendMultipleDocuments = async () => {
    if (selectedDocuments.length === 0) {
      Alert.alert(
        'No Documents Selected',
        'Please select at least one document to send.'
      );
      return;
    }

    // Check if any selected documents are already sent
    const docsToSend = documents.filter(
      (doc) => selectedDocuments.includes(doc.id) && doc.path
    );
    const alreadySentDocs = docsToSend.filter((doc) => doc.isSent);

    if (alreadySentDocs.length > 0) {
      Alert.alert(
        'Some Documents Already Sent',
        `${alreadySentDocs.length} document(s) have already been sent and will be skipped.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue', onPress: () => proceedWithBatchSend() },
        ]
      );
      return;
    }

    proceedWithBatchSend();
  };

  const proceedWithBatchSend = async () => {
    try {
      setBatchSendingInProgress(true);
      setShowProgressModal(true);

      // Get the auth token
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        Alert.alert('Error', 'No authentication token available');
        setShowProgressModal(false);
        return;
      }

      // Get the logged in user ID for created_by
      const userId = USER?.id;
      if (!userId) {
        console.log(
          '[BATCH] Warning: No user ID available for created_by field'
        );
      }

      // Get the selected document objects, excluding already sent ones
      const docsToSend = documents.filter(
        (doc) => selectedDocuments.includes(doc.id) && doc.path && !doc.isSent
      );

      console.log(
        '[BATCH] Documents to send:',
        docsToSend.map((doc) => `${doc.title} (ID: ${doc.companyId})`)
      );

      if (docsToSend.length === 0) {
        Alert.alert('Error', 'No valid documents to send');
        setShowProgressModal(false);
        return;
      }

      // NEW VALIDATION: Check if all documents belong to the same company
      const uniqueCompanyIds = new Set(docsToSend.map((doc) => doc.companyId));
      if (uniqueCompanyIds.size > 1) {
        Alert.alert(
          'Invalid Selection',
          'Documents from different companies cannot be sent in the same batch. Please select documents for only one company at a time.',
          [{ text: 'OK' }]
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return; // Stop processing
      }
      // END NEW VALIDATION

      // Validate that all documents have valid company IDs
      const docsWithoutCompanyId = docsToSend.filter(
        (doc) => !doc.companyId || doc.companyId === 0
      );
      if (docsWithoutCompanyId.length > 0) {
        Alert.alert(
          'Missing Information',
          `${docsWithoutCompanyId.length} document(s) are missing information`,
          [{ text: 'Cancel', style: 'cancel' }]
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return;
      }

      // Separate documents by type
      const purchaseDocuments = docsToSend.filter(
        (doc) => doc.documentType === 'purchase'
      );
      const saleDocuments = docsToSend.filter(
        (doc) => doc.documentType === 'sale'
      );
      const othersDocuments = docsToSend.filter(
        (doc) => doc.documentType === 'others'
      );

      // Check if we're trying to send both purchase and sale documents together
      if (purchaseDocuments.length > 0 && saleDocuments.length > 0) {
        Alert.alert(
          'Invalid Selection',
          'You cannot send purchase documents and sale documents together in the same batch. Please select only one document type at a time.',
          [{ text: 'OK' }]
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return;
      }

      // Check if we have any "others" documents - these cannot be batched
      if (othersDocuments.length > 0) {
        Alert.alert(
          'Invalid Selection',
          "Documents of type 'Others' must be sent individually. Please deselect them and try again."
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return;
      }

      // Check if purchase batch contains ONLY special subtypes (WH1, WH2)
      if (
        purchaseDocuments.length > 0 &&
        isOnlySpecialSubtypes(purchaseDocuments, 'purchase')
      ) {
        Alert.alert(
          'Invalid Selection',
          'documents with only WH1 ,General or WH2 subtypes cannot be sent as a batch. Please include regular invoices or send them individually.'
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return;
      }

      // Check if sale batch contains ONLY special subtypes (GV1, GV2)
      if (
        saleDocuments.length > 0 &&
        isOnlySpecialSubtypes(saleDocuments, 'sale')
      ) {
        Alert.alert(
          'Invalid Selection',
          'documents with only GV1 ,General or GV2 subtypes cannot be sent as a batch. Please include regular invoices or send them individually.'
        );
        setShowProgressModal(false);
        setBatchSendingInProgress(false);
        return;
      }

      // Set total files for progress tracking
      setTotalFiles(docsToSend.length);
      setCurrentFileIndex(0);

      // Upload all files and collect their URLs
      const results = [];
      const failedDocs = [];
      let processedFiles = 0;

      // Process purchase documents by company (including mixed batches with special subtypes)
      if (purchaseDocuments.length > 0) {
        await processBatchByType(
          purchaseDocuments,
          'Purchase',
          token,
          userId,
          processedFiles,
          docsToSend.length,
          results,
          failedDocs
        );
        processedFiles += purchaseDocuments.length;
      }

      // Process sale documents by company (including mixed batches with special subtypes)
      if (saleDocuments.length > 0) {
        await processBatchByType(
          saleDocuments,
          'Sales',
          token,
          userId,
          processedFiles,
          docsToSend.length,
          results,
          failedDocs
        );
        processedFiles += saleDocuments.length;
      }

      // Mark successfully sent documents
      const successfulDocs = results
        .filter((result) => result.success)
        .map((result) => result.documentId);

      // First update all sent documents in state
      setDocuments((prevDocs) =>
        prevDocs.map((doc) =>
          successfulDocs.includes(doc.id)
            ? { ...doc, isSent: true, sentAt: Date.now() }
            : doc
        )
      );

      // Then update AsyncStorage
      try {
        // Get current sent documents
        const storedSentDocs = await AsyncStorage.getItem(SENT_DOCUMENTS_KEY);
        const currentSentDocs = storedSentDocs
          ? JSON.parse(storedSentDocs)
          : [];

        // Add all new sent documents
        const updatedSentDocs = [
          ...new Set([...currentSentDocs, ...successfulDocs]),
        ];

        // Update sent documents in AsyncStorage
        await AsyncStorage.setItem(
          SENT_DOCUMENTS_KEY,
          JSON.stringify(updatedSentDocs)
        );
        setSentDocuments(updatedSentDocs);

        // Save timestamps for all sent documents
        const sentTimestamp = Date.now();
        for (const docId of successfulDocs) {
          const timestampKey = `sent_timestamp_${docId}`;
          await AsyncStorage.setItem(timestampKey, sentTimestamp.toString());
        }

        console.log(
          `[BATCH] Successfully marked ${successfulDocs.length} documents as sent`
        );
      } catch (error) {
        console.error('[BATCH] Error updating sent documents status:', error);
      }

      // Exit selection mode
      setSelectionMode(false);
      setSelectedDocuments([]);
      setShowProgressModal(false);

      // Show results
      if (results.length > 0) {
        // if (failedDocs.length > 0) {
        //   Alert.alert(
        //     'Partial Success',
        //     `Successfully sent ${
        //       results.length
        //     } document(s).\n\nFailed to send: ${failedDocs.join(', ')}`
        //   );
        // } else {
        //   Alert.alert(
        //     'Success',
        //     `Successfully sent ${results.length} document(s).`
        //   );
        // }

        // Log all results for reference
        console.log('[BATCH] Summary of all sent documents:');
        results.forEach((result, index) => {
          console.log(
            `[BATCH] ${index + 1}. ${result.title}: ${
              result.success ? 'Success' : 'Failed'
            }`
          );
        });
      } else {
        Alert.alert('Error', 'Failed to send any documents.');
      }
    } catch (error) {
      console.error('[BATCH] Error in batch send:', error);
      Alert.alert('Error', `Failed to send documents: ${error.message}`);
    } finally {
      setBatchSendingInProgress(false);
      setShowProgressModal(false);
    }
  };

  const getFilteredDocuments = () => {
    let filtered = [...documents];

    // Filter by tab
    if (activeTab !== 'all') {
      filtered = filtered.filter((doc) => doc.documentType === activeTab);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((doc) =>
        doc.title.toLowerCase().includes(query)
      );
    }

    return filtered;
  };

  const getDocumentSections = (): Section[] => {
    const filteredDocs = getFilteredDocuments();

    if (filteredDocs.length === 0) {
      return [];
    }

    const companyGroups: {
      [key: string]: { docs: SavedDocument[]; companyId: number };
    } = {};

    filteredDocs.forEach((doc) => {
      const companyKey = doc.companyName || 'Unknown Company';
      const effectiveCompanyId = doc.companyId || 0;

      if (!companyGroups[companyKey]) {
        companyGroups[companyKey] = {
          docs: [],
          companyId: effectiveCompanyId,
        };
      }
      companyGroups[companyKey].docs.push(doc);
    });

    const sections: Section[] = [];

    Object.keys(companyGroups)
      .sort((a, b) => (a || '').localeCompare(b || ''))
      .forEach((companyName) => {
        const companyInfo = companyGroups[companyName];
        const companyDocs = companyInfo.docs.sort((a, b) => {
          return (b.timestamp || 0) - (a.timestamp || 0);
        });

        const sentCount = companyDocs.filter((doc) => doc.isSent).length;
        const totalCount = companyDocs.length;
        const currentCompanyId = companyInfo.companyId;
        const isContentCollapsed =
          collapsedCompanies.includes(currentCompanyId);

        // Add company header section
        sections.push({
          title: companyName,
          data: [],
          companyId: currentCompanyId,
          documentCount: totalCount,
          sentCount: sentCount,
          isCompanyHeader: true,
          isCollapsed: isContentCollapsed,
        });

        // Add day sections if not collapsed
        if (!isContentCollapsed) {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const yesterday = new Date(today);
          yesterday.setDate(yesterday.getDate() - 1);

          const dayGroups: { [key: string]: SavedDocument[] } = {};

          companyDocs.forEach((doc) => {
            const docDate = new Date(doc.timestamp || 0);
            docDate.setHours(0, 0, 0, 0);

            let dayKey: string;
            if (docDate.getTime() === today.getTime()) {
              dayKey = 'Today';
            } else if (docDate.getTime() === yesterday.getTime()) {
              dayKey = 'Yesterday';
            } else {
              dayKey = docDate.toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
              });
            }

            if (!dayGroups[dayKey]) {
              dayGroups[dayKey] = [];
            }
            dayGroups[dayKey].push(doc);
          });

          const dayOrder = ['Today', 'Yesterday'];
          const sortedDayKeys = Object.keys(dayGroups).sort((a, b) => {
            const aIndex = dayOrder.indexOf(a);
            const bIndex = dayOrder.indexOf(b);

            if (aIndex !== -1 && bIndex !== -1) {
              return aIndex - bIndex;
            } else if (aIndex !== -1) {
              return -1;
            } else if (bIndex !== -1) {
              return 1;
            } else {
              const dateA = new Date(a + ', ' + new Date().getFullYear());
              const dateB = new Date(b + ', ' + new Date().getFullYear());
              return dateB.getTime() - dateA.getTime();
            }
          });

          sortedDayKeys.forEach((dayKey) => {
            sections.push({
              title: `    ${dayKey}`,
              data: dayGroups[dayKey],
            });
          });
        }
      });

    return sections;
  };

  const renderSectionHeader = ({ section }: { section: Section }) => {
    if (section.isCompanyHeader) {
      return (
        <CompanySection
          title={section.title}
          companyId={section.companyId!}
          documentCount={section.documentCount!}
          sentCount={section.sentCount!}
          isCollapsed={section.isCollapsed!}
          onToggleCollapse={toggleCompanyCollapse}
          onCompanyMenu={handleCompanyMenu}
        />
      );
    } else {
      return (
        <View style={styles.daySectionHeader}>
          <Text style={styles.daySectionHeaderText}>{section.title}</Text>
        </View>
      );
    }
  };

  const renderItem = ({ item }: { item: SavedDocument }) => {
    const isSelected = selectedDocuments.includes(item.id);

    return (
      <DocumentItem
        document={item}
        isSelected={isSelected}
        selectionMode={selectionMode}
        sendingDocumentId={sendingDocumentId}
        onPress={handleDocumentPress}
        onLongPress={handleLongPress}
        onSend={sendDocumentToAPI}
        onMenuPress={showActionSheet}
      />
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar
        style="dark"
        backgroundColor="#fff"
        translucent={false}
        hidden={false}
      />

      <SearchBar searchQuery={searchQuery} onSearchChange={setSearchQuery} />

      <TabNavigation activeTab={activeTab} onTabChange={setActiveTab} />

      {selectionMode && (
        <SelectionHeader
          selectedCount={selectedDocuments.length}
          onClose={toggleSelectionMode}
          onSendSelected={sendMultipleDocuments}
          isSending={batchSendingInProgress}
        />
      )}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
        </View>
      ) : getFilteredDocuments().length > 0 ? (
        <SectionList
          sections={getDocumentSections()}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={renderSectionHeader}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
        />
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>No documents found</Text>
          <Text style={styles.emptyStateSubtext}>
            {searchQuery.trim()
              ? 'Try a different search term'
              : activeTab !== 'all'
              ? `No ${activeTab} documents available`
              : 'Start scanning documents to see them here'}
          </Text>
        </View>
      )}

      {/* Modals */}
      {selectedDocument && (
        <DeleteConfirmModal
          visible={deleteModalVisible}
          onClose={() => setDeleteModalVisible(false)}
          onConfirm={deleteDocument}
          documentTitle={selectedDocument.title}
        />
      )}

      <RenameModal
        visible={renameModalVisible}
        currentTitle={newDocumentTitle}
        onTitleChange={setNewDocumentTitle}
        onSave={renameDocument}
        onCancel={() => setRenameModalVisible(false)}
      />

      <ProgressModal
        visible={showProgressModal}
        status={processingStatus}
        currentFile={currentFileIndex}
        totalFiles={totalFiles}
      />

      <ActionSheet
        visible={actionSheetVisible}
        document={selectedDocument}
        animation={actionSheetAnimation}
        onClose={() => setActionSheetVisible(false)}
        onRename={showRenameModal}
        onShare={shareDocument}
        onDelete={showDeleteConfirmation}
      />

      {/* Company Action Sheet */}
      <CompanyActionSheet
        visible={companyActionSheetVisible}
        companyId={selectedCompanyId}
        companyName={selectedCompanyName}
        documentCount={companyDocumentCount}
        animation={companyActionSheetAnimation}
        onClose={() => setCompanyActionSheetVisible(false)}
        onDelete={handleCompanyDelete}
      />

      {/* Company Delete Modal */}
      <CompanyDeleteModal
        visible={companyDeleteModalVisible}
        companyName={selectedCompanyName}
        documentCount={companyDocumentCount}
        onConfirm={deleteCompanyAndDocuments}
        onCancel={() => setCompanyDeleteModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  list: {
    padding: 16,
    paddingTop: 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  emptyStateText: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 8,
    color: '#333',
  },
  emptyStateSubtext: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginBottom: 32,
  },
  daySectionHeader: {
    paddingTop: 16,
    paddingBottom: 8,
    paddingHorizontal: 16,
    backgroundColor: '#f8f9fa',
  },
  daySectionHeaderText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginLeft: 8,
  },
});
