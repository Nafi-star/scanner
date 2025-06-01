'use client';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Dimensions,
  Alert,
  Animated,
  TextInput,
  Modal,
  ActivityIndicator,
  SectionList,
  Image,
} from 'react-native';
import { useState, useCallback, useRef, useEffect } from 'react';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import DeleteConfirmModal from '../components/DeleteConfirmModal';

// Add import for useDispatch and the saveDocument thunk
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '@/store/store';

// Add the BASE_URL import at the top of the file
import { BASE_URL } from '@/constants/config';

// Add user state from Redux
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';
import type { User } from '@/types/document';
import { StatusBar } from 'expo-status-bar';

// Update the SavedDocument interface to include sent status
interface SavedDocument {
  id: string;
  title: string;
  date: string;
  thumbnail: string;
  documentType: 'purchase' | 'sale' | 'others' | undefined;
  path?: string;
  isPdf?: boolean;
  isNew?: boolean;
  timestamp?: number;
  documentSubtype?: string;
  companyName?: string;
  companyId?: number;
  documentSize?: string;
  status?: {
    inDatabase: boolean;
    recorded: boolean;
    reported: boolean;
  };
  taxPeriod?: number; // Add tax period for "others" document type
  isSent?: boolean; // Add sent status
  sentAt?: number; // Add timestamp when sent
}

// Interface for section data
interface Section {
  title: string;
  data: SavedDocument[];
  companyId?: number;
  documentCount?: number;
  sentCount?: number;
  isCompanyHeader?: boolean; // Add this property
  isCollapsed?: boolean;      // Add this property
}

// Key for storing viewed document IDs
const VIEWED_DOCUMENTS_KEY = 'viewed_documents';
// Key for storing sent document IDs
const SENT_DOCUMENTS_KEY = 'sent_documents';

// Update the MOCK_DOCUMENTS array to include an "others" type document
const MOCK_DOCUMENTS: SavedDocument[] = [
  {
    id: '1',
    title: 'Invoice #123',
    date: '2024-05-08',
    thumbnail:
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300',
    documentType: 'purchase',
    documentSubtype: 'Invoice',
    timestamp: Date.now(),
    documentSize: '1.2 MB',
    companyName: 'Tech Solutions Ltd',
    companyId: 1,
    status: {
      inDatabase: true,
      recorded: true,
      reported: false,
    },
    isSent: false,
  },
  {
    id: '2',
    title: 'Contract',
    date: '2024-05-08',
    thumbnail:
      'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300',
    documentType: 'sale',
    documentSubtype: 'Bill',
    timestamp: Date.now() - 3600000, // 1 hour ago
    documentSize: '2.4 MB',
    companyName: 'Tech Solutions Ltd',
    companyId: 1,
    status: {
      inDatabase: true,
      recorded: true,
      reported: true,
    },
    isSent: true,
    sentAt: Date.now() - 1800000, // 30 minutes ago
  },
  {
    id: '3',
    title: 'Receipt #456',
    date: '2024-05-07',
    thumbnail:
      'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300',
    documentType: 'purchase',
    documentSubtype: 'Receipt',
    timestamp: Date.now() - 86400000, // Yesterday
    documentSize: '0.8 MB',
    companyName: 'Digital Marketing Co',
    companyId: 2,
    status: {
      inDatabase: true,
      recorded: false,
      reported: false,
    },
    isSent: false,
  },
  {
    id: '4',
    title: 'Sales Agreement',
    date: '2024-05-06',
    thumbnail:
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300',
    documentType: 'sale',
    documentSubtype: 'Contract',
    timestamp: Date.now() - 172800000, // 2 days ago
    documentSize: '3.1 MB',
    companyName: 'Digital Marketing Co',
    companyId: 2,
    status: {
      inDatabase: true,
      recorded: true,
      reported: true,
    },
    isSent: true,
    sentAt: Date.now() - 86400000, // 1 day ago
  },
  {
    id: '5',
    title: 'Credit Carried Forward',
    date: '2024-05-05',
    thumbnail:
      'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=300',
    documentType: 'others',
    documentSubtype: 'Credit',
    timestamp: Date.now() - 259200000, // 3 days ago
    documentSize: '1.5 MB',
    taxPeriod: 1,
    companyName: 'Global Enterprises',
    companyId: 3,
    status: {
      inDatabase: true,
      recorded: false,
      reported: false,
    },
    isSent: false,
  },
];

const { width, height } = Dimensions.get('window');

// Remove this placeholder function as we'll use the one from the document slice
const uploadFile = (path: string) => {
  return async () => {
    return 'YOUR_UPLOADED_FILE_URL';
  };
}; // Replace with your actual upload function

export default function DocumentsScreen() {
  const router = useRouter();
  const [documents, setDocuments] = useState<SavedDocument[]>(MOCK_DOCUMENTS); // Initialize with mock data
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDocument, setSelectedDocument] =
    useState<SavedDocument | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [viewedDocuments, setViewedDocuments] = useState<string[]>([]);
  const [sentDocuments, setSentDocuments] = useState<string[]>([]);
  const [activeDropdownId, setActiveDropdownId] = useState<string | null>(null);

  // Add state for rename modal
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [newDocumentTitle, setNewDocumentTitle] = useState('');

  // Add state for bottom action sheet
  const [actionSheetVisible, setActionSheetVisible] = useState(false);

  // Add animation value for bottom sheet
  const actionSheetAnimation = useRef(new Animated.Value(height)).current;

  // Add selection mode state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedDocuments, setSelectedDocuments] = useState<string[]>([]);
  const [batchSendingInProgress, setBatchSendingInProgress] = useState(false);

  // Add state for progress tracking
  const [processingStatus, setProcessingStatus] = useState('');
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [totalFiles, setTotalFiles] = useState(0);
  const [showProgressModal, setShowProgressModal] = useState(false);

  // Add state to track if an intent is currently active
  const [intentActive, setIntentActive] = useState(false);

  // Add state for search functionality
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchActive, setIsSearchActive] = useState(false);

  // Add state for tab selection
  const [activeTab, setActiveTab] = useState<
    'all' | 'purchase' | 'sale' | 'others'
  >('all');

  // Add state for loading
  const [isLoading, setIsLoading] = useState(false);

  // Inside the DocumentsScreen component, add:
  const dispatch = useDispatch<AppDispatch>();
  const [isSending, setIsSending] = useState(false);
  // Add state to track individual document sending
  const [sendingDocumentId, setSendingDocumentId] = useState<string | null>(
    null
  );
  // Fetch user data and selected company from Redux
  const { user } = useSelector((state: RootState) => state.auth);

  // I wanna user from storage rather than in state to fix the user id be 0 please
  const [USER, setUser] = useState<User | null>(null);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const storedUser = await AsyncStorage.getItem('user');
        if (storedUser !== null) {
          const parsedUser = JSON.parse(storedUser);
          setUser(parsedUser);
          console.log('USER FROM STORAGE', parsedUser);
        } else {
          console.warn('No user found in storage');
        }
      } catch (error) {
        console.error('Error fetching user from storage', error);
      }
    };

    loadUser();
  }, []);

  console.log('user after EFFECT', USER);
  const [companies, setCompanies] = useState<Company[]>([]);
  // const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);

  useEffect(() => {
    const loadCompanies = async () => {
      try {
        const storedCompanies = await AsyncStorage.getItem('companies');
        if (storedCompanies !== null) {
          const parsedCompanies = JSON.parse(storedCompanies);
          setCompanies(parsedCompanies);
          console.log('COMPANIES FROM STORAGE', parsedCompanies);
        } else {
          console.warn('No companies found in storage');
        }
      } catch (error) {
        console.error('Error fetching companies from storage', error);
      }
    };

    loadCompanies();
  }, []);

 
  console.log('COMPANIES:', companies);
// console.log('SELECTED COMPANY:', selectedCompany);
  // const { companies, selectedCompany } = useSelector(
  //   (state: RootState) => state.bussiness
  // );
  console.log('Using document company IDs directly');

  // Add useEffect to handle animation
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

  // Load viewed documents from AsyncStorage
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

  // Load sent documents from AsyncStorage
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

  // Save viewed document to AsyncStorage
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

  // Save sent document to AsyncStorage with timestamp
  const saveSentDocument = async (documentId: string) => {
    try {
      const updatedSentDocs = [...sentDocuments, documentId];
      setSentDocuments(updatedSentDocs);
      await AsyncStorage.setItem(
        SENT_DOCUMENTS_KEY,
        JSON.stringify(updatedSentDocs)
      );

      // Save the timestamp when the document was sent
      const sentTimestamp = Date.now();
      const timestampKey = `sent_timestamp_${documentId}`;
      await AsyncStorage.setItem(timestampKey, sentTimestamp.toString());

      // Update the document in state to mark as sent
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

  // Load initial data
  useFocusEffect(
    useCallback(() => {
      loadViewedDocuments();
      loadSentDocuments();
      loadSavedDocuments();
    }, [])
  );

  // Update the loadSavedDocuments function to handle the new folder structure
  const loadSavedDocuments = async () => {
    try {
      setIsLoading(true);

      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        setIsLoading(false);
        return;
      }

      // Get all directories in the document directory
      const allFiles = await FileSystem.readDirectoryAsync(documentDir);

      // Filter for company folders (ending with "_documents")
      const companyFolders = allFiles.filter((file) =>
        file.endsWith('_documents')
      );

      let allDocuments: SavedDocument[] = [];

      if (companyFolders.length === 0) {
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
            // Get company name from folder name
            const companyName = companyFolder
              .replace('_documents', '')
              .replace(/_/g, ' ');

            // Find the company ID from the Redux store based on name
            const company = companies.find((c) => c.name === companyName);
            const companyId = company ? company.id : undefined;

            // Get files in the company folder
            const folderPath = `${documentDir}${companyFolder}/`;
            const files = await FileSystem.readDirectoryAsync(folderPath);
            const pdfFiles = files.filter((file) => file.endsWith('.pdf'));

            if (pdfFiles.length > 0) {
              // Process each PDF file in this company folder
              const companyDocs = await processFilesInDirectory(
                folderPath,
                pdfFiles,
                companyName,
                companyId
              );
              allDocuments = [...allDocuments, ...companyDocs];
            }
          } catch (error) {
            console.error(
              `Error processing company folder ${companyFolder}:`,
              error
            );
          }
        }
      }

      const uniqueCompanyIds = Array.from(
        new Set(allDocuments.map((doc) => doc.companyId).filter(Boolean) as number[])
      );

      setCollapsedCompanies(uniqueCompanyIds);

      // If we found real documents, use them
      if (allDocuments.length > 0) {
        // Sort documents by timestamp (newest first)
        const sortedDocs = [...allDocuments].sort((a, b) => {
          return b.timestamp! - a.timestamp!;
        });

        // Load sent documents data and apply to documents
        try {
          const storedSentDocs = await AsyncStorage.getItem(SENT_DOCUMENTS_KEY);
          const sentDocumentIds = storedSentDocs
            ? JSON.parse(storedSentDocs)
            : [];

          // Load sent timestamps
          const sentTimestamps = {};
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

          setDocuments(updatedDocs);
          setSentDocuments(sentDocumentIds);
        } catch (error) {
          console.error('Error loading sent documents:', error);
          setDocuments(sortedDocs);
        }
      }

      setIsLoading(false);
    } catch (error) {
      console.error('Error loading documents:', error);
      setIsLoading(false);
    }
  };

  // Update the processFilesInDirectory function to include companyId
  // Find the processFilesInDirectory function and modify it to include companyId
  // Update the processFilesInDirectory function to detect "others" document type
  const processFilesInDirectory = async (
    directoryPath: string,
    files: string[],
    companyPrefix?: string,
    companyId?: number
  ): Promise<SavedDocument[]> => {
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
        let taxPeriod = 1; // Default tax period for "others" documents

        if (title.toLowerCase().includes('purchase')) {
          documentType = 'purchase';

          // Extract subtype
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('WH1')) documentSubtype = 'WH1';
          else if (title.includes('WH2')) documentSubtype = 'WH2';
          else if (title.includes('General')) documentSubtype = 'General';
        } else if (title.toLowerCase().includes('sale')) {
          documentType = 'sale';

          // Extract subtype
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('GV1')) documentSubtype = 'GV1';
          else if (title.includes('GV2')) documentSubtype = 'GV2';
          else if (title.includes('General')) documentSubtype = 'General';
        } else if (
          title.toLowerCase().includes('other') ||
          title.toLowerCase().includes('other')
        ) {
          documentType = 'others';

          // Extract subtype for others
          if (title.toLowerCase().includes('other')) documentSubtype = 'Others';
          // Try to extract tax period from filename if it exists
          const taxPeriodMatch = title.match(/period[_-]?(\d+)/i);
          if (taxPeriodMatch && taxPeriodMatch[1]) {
            taxPeriod = Number.parseInt(taxPeriodMatch[1], 10);
          }
        }

        const parts = title.split('_');
        let timestamp: number | null = null;

        // Try to extract timestamp from filename
        if (parts.length > 1) {
          const lastPart = parts[parts.length - 1];
          if (!isNaN(Number(lastPart))) {
            timestamp = Number(lastPart);
            // Remove the timestamp part from title
            title = parts.slice(0, -1).join('_');
          }
        }

        // Generate a thumbnail based on document type
        let thumbnail =
          'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300';
        if (documentType === 'sale') {
          thumbnail =
            'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300';
        } else if (documentType === 'others') {
          thumbnail =
            'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=300';
        }

        // Create a unique ID that includes the file path
        const id = `pdf-${directoryPath}-${file}`;

        // Determine if this is a new document
        const isNew = !viewedDocuments.includes(id);

        // If we have a company prefix, add it to the title
        const displayTitle = companyPrefix
          ? `${companyPrefix} - ${documentSubtype}`
          : title;

        // Try to load metadata from AsyncStorage
        let storedCompanyId = companyId;
        try {
          const metadataKey = `document_metadata_${id}`;
          const storedMetadata = await AsyncStorage.getItem(metadataKey);
          if (storedMetadata) {
            const metadata = JSON.parse(storedMetadata);
            if (metadata.companyId) {
              storedCompanyId = metadata.companyId;
              console.log(
                `Loaded company ID ${storedCompanyId} from metadata for document ${id}`
              );
            }
          }
        } catch (error) {
          console.log(`Error loading metadata for document ${id}:`, error);
        }

        // If we still don't have a company ID, try to extract it from the folder name
        if (!storedCompanyId && companyPrefix) {
          // Try to find the company in the Redux store by name
          const matchingCompany = companies.find(
            (c) =>
              c.org_name === companyPrefix ||
              c.org_name.replace(/\s+/g, '_') === companyPrefix
          );

          if (matchingCompany) {
            storedCompanyId = matchingCompany.id;
            console.log(
              `Found company ID ${storedCompanyId} from company name ${companyPrefix}`
            );

            // Save this company ID to metadata for future use
            try {
              const metadataKey = `document_metadata_${id}`;
              const metadata = {
                companyId: storedCompanyId,
                companyName: companyPrefix,
              };
              await AsyncStorage.setItem(metadataKey, JSON.stringify(metadata));
              console.log(
                `Saved company ID ${storedCompanyId} to metadata for document ${id}`
              );
            } catch (error) {
              console.log(`Error saving metadata for document ${id}:`, error);
            }
          }
        }

        // Get file size
        const fileSizeInBytes = fileInfo.size || 0;
        const fileSizeInMB = (fileSizeInBytes / (1024 * 1024)).toFixed(1);
        const documentSize = `${fileSizeInMB} MB`;

        // Generate random status for demo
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
          companyName: companyPrefix,
          companyId: storedCompanyId,
          documentSize,
          status,
          taxPeriod: documentType === 'others' ? taxPeriod : undefined,
          // Don't set sent status here - it will be loaded separately
          isSent: false,
          sentAt: undefined,
        };
      })
    );
  };

  // Open document with external PDF viewer
  const openDocument = async (document: SavedDocument) => {
    try {
      if (!document.path) {
        console.log('No document path available');
        return;
      }

      // Check if an intent is already active
      if (intentActive) {
        console.log('An intent is already active, please wait');
        Alert.alert(
          'Please Wait',
          'A document is already being opened. Please wait for it to complete.'
        );
        return;
      }

      console.log('Opening document:', document.path);

      // Mark document as viewed
      if (document.isNew) {
        await saveViewedDocument(document.id);

        // Update the document in the list to remove "NEW" badge
        setDocuments((prevDocs) =>
          prevDocs.map((doc) =>
            doc.id === document.id ? { ...doc, isNew: false } : doc
          )
        );
      }

      // Set intent as active
      setIntentActive(true);

      if (Platform.OS === 'ios') {
        // On iOS, use Sharing.shareAsync to open the PDF
        await Sharing.shareAsync(document.path, {
          UTI: 'com.adobe.pdf',
          dialogTitle: `Open ${document.title}`,
        });
        // iOS sharing doesn't have a callback, so we set a timeout to reset the flag
        setTimeout(() => {
          setIntentActive(false);
        }, 1000);
      } else {
        try {
          // On Android, use IntentLauncher to open the PDF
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
          // Reset the intent active flag
          setIntentActive(false);
        }
      }
    } catch (error) {
      console.error('Error opening document:', error);
      // Make sure to reset the flag in case of error
      setIntentActive(false);
      Alert.alert('Error', 'Failed to open document: ' + error.message);
    }
  };

  // Replace the toggleDropdown function with this
  const toggleDropdown = (documentId: string) => {
    setSelectedDocument(documents.find((doc) => doc.id === documentId) || null);
    setActionSheetVisible(true);
    setActiveDropdownId(null); // Clear any active dropdown
  };

  // Share document
  const shareDocument = async (document: SavedDocument) => {
    if (!document.path) return;

    try {
      // Check if an intent is already active
      if (intentActive) {
        console.log('An intent is already active, please wait');
        Alert.alert(
          'Please Wait',
          'Another operation is in progress. Please wait for it to complete.'
        );
        return;
      }

      setActiveDropdownId(null);
      setIntentActive(true);

      await Sharing.shareAsync(document.path);

      // Reset the intent active flag after a short delay
      setTimeout(() => {
        setIntentActive(false);
      }, 1000);
    } catch (error) {
      console.error('Error sharing document:', error);
      setIntentActive(false);
      Alert.alert('Error', 'Failed to share document: ' + error.message);
    }
  };

  // Show delete confirmation
  const showDeleteConfirmation = (document: SavedDocument) => {
    setSelectedDocument(document);
    setActiveDropdownId(null);
    setDeleteModalVisible(true);
  };

  // Delete document
  const deleteDocument = async () => {
    if (!selectedDocument?.path) return;

    try {
      // Delete the file from the file system
      await FileSystem.deleteAsync(selectedDocument.path);

      // Remove from viewed documents list
      try {
        const updatedViewedDocs = viewedDocuments.filter(
          (id) => id !== selectedDocument.id
        );
        setViewedDocuments(updatedViewedDocs);
        await AsyncStorage.setItem(
          VIEWED_DOCUMENTS_KEY,
          JSON.stringify(updatedViewedDocs)
        );
      } catch (error) {
        console.error('Error updating viewed documents:', error);
      }

      // Remove from sent documents list
      try {
        const updatedSentDocs = sentDocuments.filter(
          (id) => id !== selectedDocument.id
        );
        setSentDocuments(updatedSentDocs);
        await AsyncStorage.setItem(
          SENT_DOCUMENTS_KEY,
          JSON.stringify(updatedSentDocs)
        );

        // Remove sent timestamp
        const timestampKey = `sent_timestamp_${selectedDocument.id}`;
        await AsyncStorage.removeItem(timestampKey);
      } catch (error) {
        console.error('Error updating sent documents:', error);
      }

      // Remove document metadata
      try {
        const metadataKey = `document_metadata_${selectedDocument.id}`;
        await AsyncStorage.removeItem(metadataKey);
      } catch (error) {
        console.error('Error removing document metadata:', error);
      }

      // Remove the document from the state
      setDocuments((currentDocs) =>
        currentDocs.filter((doc) => doc.id !== selectedDocument.id)
      );

      // Close the modal
      setDeleteModalVisible(false);
      setSelectedDocument(null);

      console.log(
        `Document ${selectedDocument.id} permanently deleted from storage`
      );
    } catch (error) {
      console.error('Error deleting document:', error);
      setDeleteModalVisible(false);
      Alert.alert('Error', 'Failed to delete document completely');
    }
  };

  // Show rename modal
  const showRenameModal = (document: SavedDocument) => {
    setSelectedDocument(document);
    setNewDocumentTitle(document.title);
    setRenameModalVisible(true);
    setActionSheetVisible(false);
  };

  // Rename document
  const renameDocument = async () => {
    if (!selectedDocument?.path || !newDocumentTitle.trim()) return;

    try {
      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) return;

      // Get the old file name and path
      const oldPath = selectedDocument.path;
      const oldFileName = oldPath.split('/').pop() || '';

      // Create new file name with the same extension and type prefixes
      let newFileName = oldFileName;

      if (selectedDocument.documentType === 'purchase') {
        newFileName = `purchase_${newDocumentTitle}_${Date.now()}.pdf`;
      } else if (selectedDocument.documentType === 'sale') {
        newFileName = `sale_${newDocumentTitle}_${Date.now()}.pdf`;
      } else {
        // If no type, just replace the title part
        newFileName = `${newDocumentTitle}_${Date.now()}.pdf`;
      }

      // Determine the new path - keep in the same folder
      const newPath =
        oldPath.substring(0, oldPath.lastIndexOf('/') + 1) + newFileName;

      // Copy the file to the new path
      await FileSystem.copyAsync({
        from: oldPath,
        to: newPath,
      });

      // Delete the old file
      await FileSystem.deleteAsync(oldPath);

      // Update the document in state
      setDocuments((prevDocs) =>
        prevDocs.map((doc) =>
          doc.id === selectedDocument.id
            ? {
                ...doc,
                id: `pdf-${newPath}`,
                title: newDocumentTitle,
                path: newPath,
              }
            : doc
        )
      );

      // Close the modal
      setRenameModalVisible(false);
      setSelectedDocument(null);

      Alert.alert('Success', 'Document renamed successfully');
    } catch (error) {
      console.error('Error renaming document:', error);
      Alert.alert('Error', 'Failed to rename document');
    }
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

  // NEW FUNCTION: Send special document subtypes (WH1, WH2, GV1, GV2) individually to updated-files endpoint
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
      let companyId = document.companyId;

      // If no company ID, try to resolve it
      // if (!companyId) {
      //   if (selectedCompany) {
      //     companyId = selectedCompany;
      //   } else if (companies.length > 0) {
      //     companyId = companies[0].id;
      //   }
      // }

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
        Alert.alert('Success', `Document sent successfully.`);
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

  // Add a new function to send "others" type documents to the API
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
        name: document.title || 'Credit Carried Forward',
        tax_period: document.taxPeriod || 1,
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
        Alert.alert('Success', `Document sent successfully`);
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
      documentType === 'purchase' ? ['WH1', 'WH2'] : ['GV1', 'GV2'];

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

  // Update the sendDocumentToAPI function to handle individual sending
  const sendDocumentToAPI = async (document: SavedDocument) => {
    if (!document.path) return;

    // Check if document is already sent
    if (document.isSent) {
      Alert.alert('Already Sent', 'This document has already been sent.');
      return;
    }

    // Check if this is a special subtype that should be sent individually to updated-files endpoint
    // ONLY when sent individually (not in batch)
    const specialSubtypes = ['WH1', 'WH2', 'GV1', 'GV2'];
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

      // IMPROVED COMPANY ID RESOLUTION
      // Step 1: Try to use document's companyId directly if available
      let companyId = document.companyId;
      let companyName = document.companyName || 'Unknown Company';

      // Step 2: If no company ID, try to find it in metadata
      if (!companyId) {
        console.log('[SEND] No company ID in document, checking metadata...');
        try {
          const metadataKey = `document_metadata_${document.id}`;
          const storedMetadata = await AsyncStorage.getItem(metadataKey);
          if (storedMetadata) {
            const metadata = JSON.parse(storedMetadata);
            if (metadata.companyId) {
              companyId = metadata.companyId;
              companyName = metadata.companyName || companyName;
              console.log(`[SEND] Found company ID ${companyId} in metadata`);
            }
          }
        } catch (error) {
          console.log('[SEND] Error checking metadata:', error);
        }
      }

      // Step 3: If still no company ID, try to match by company name
      if (!companyId && document.companyName) {
        console.log(
          `[SEND] Trying to match company by name: ${document.companyName}`
        );
        const matchingCompany = companies.find(
          (c) =>
            c.org_name === document.companyName ||
            c.org_name.replace(/\s+/g, '_') === document.companyName
        );

        if (matchingCompany) {
          companyId = matchingCompany.id;
          companyName = matchingCompany.org_name;
          console.log(
            `[SEND] Matched company by name: ${companyName} (ID: ${companyId})`
          );

          // Save this company ID to metadata for future use
          try {
            const metadataKey = `document_metadata_${document.id}`;
            const metadata = {
              companyId: companyId,
              companyName: companyName,
            };
            await AsyncStorage.setItem(metadataKey, JSON.stringify(metadata));
            console.log(
              `[SEND] Saved company ID ${companyId} to metadata for document ${document.id}`
            );
          } catch (error) {
            console.log(`[SEND] Error saving metadata:`, error);
          }
        }
      }

      // Step 4: If still no company ID, use the currently selected company from Redux
      // if (!companyId && selectedCompany) {
      //   const selectedCompanyObj = companies.find(
      //     (c) => c.id === selectedCompany
      //   );
      //   if (selectedCompanyObj) {
      //     companyId = selectedCompanyObj.id;
      //     companyName = selectedCompanyObj.org_name;
      //     console.log(
      //       `[SEND] Using selected company: ${companyName} (ID: ${companyId})`
      //     );
      //   }
      // }

      // Step 5: If still no company ID, use the first available company
      // if (!companyId && companies.length > 0) {
      //   companyId = companies[0].id;
      //   companyName = companies[0].org_name;
      //   console.log(
      //     `[SEND] Using first available company: ${companyName} (ID: ${companyId})`
      //   );
      // }

      // Final check - if we still don't have a company ID, show error and prompt user
      if (!companyId) {
        console.log('[SEND] No company ID could be determined');
        Alert.alert(
          'Company Required',
          'No company ID found for this document. Please select a company:',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Go to Companies',
              onPress: () => {
                // Navigate to company selection screen
                router.push('/companies');
              },
            },
          ]
        );
        setIsSending(false);
        return;
      }

      // Get the logged in user ID for created_by
      const userId = user?.id;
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
        service_type: 'Services',
        business_id: companyId,
        amount: '0',
        vat: '0',
        reference_number: 'string',
        mrc: 'string',
        created_by: USER?.id || 0,
        // created_by: userId || 0,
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

      Alert.alert('Success', `Document sent successfully`);
    } catch (error) {
      console.error('[SEND] Error sending document:', error);
      Alert.alert('Error', `Failed to send document: ${error.message}`);
    } finally {
      setIsSending(false);
      setSendingDocumentId(null);
    }
  };

  // Update the sendMultipleDocuments function to handle special batch validation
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
      const userId = user?.id;
      if (!userId) {
        console.log(
          '[BATCH] Warning: No user ID available for created_by field'
        );
      }

      // Get the selected document objects, excluding already sent ones
      const docsToSend = documents.filter(
        (doc) => selectedDocuments.includes(doc.id) && doc.path && !doc.isSent
      );

      console.log('DDDD TO SEEE',docsToSend)

      if (docsToSend.length === 0) {
        Alert.alert('Error', 'No valid documents to send');
        setShowProgressModal(false);
        return;
      }

      // Validate that all documents have valid company IDs
      const docsWithoutCompanyId = docsToSend.filter(
        (doc) => !doc.companyId || doc.companyId === 0
      );
      if (docsWithoutCompanyId.length > 0) {
        Alert.alert(
          'Missing Information',
          `${docsWithoutCompanyId.length} document(s) are missing information`,
          [
            { text: 'Cancel', style: 'cancel' },
          ]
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
          'documents with only WH1 or WH2 subtypes cannot be sent as a batch. Please include regular invoices or send them individually.'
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
          'documents with only GV1 or GV2 subtypes cannot be sent as a batch. Please include regular invoices or send them individually.'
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

      // Find the section where we mark successfully sent documents after batch processing
      // Replace this code:

      // Mark successfully sent documents
      const successfulDocs = results
        .filter((result) => result.success)
        .map((result) => result.documentId);
      for (const docId of successfulDocs) {
        await saveSentDocument(docId);
      }

      // With this improved version:
      // Mark successfully sent documents
      // const successfulDocs = results.filter((result) => result.success).map((result) => result.documentId)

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
        if (failedDocs.length > 0) {
          Alert.alert(
            'Partial Success',
            `Successfully sent ${
              results.length
            } document(s).\n\nFailed to send: ${failedDocs.join(', ')}`
          );
        } else {
          Alert.alert(
            'Success',
            `Successfully sent ${results.length} document(s).`
          );
        }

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
          service_type: 'Services',
          business_id: numericCompanyId, // Use the validated numeric company ID
          amount: '0',
          vat: '0',
          reference_number: 'string',
          mrc: 'string',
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
        console.log(
          `[BATCH] Batch sending completed successfully`
        );
      }
    }
  };

  // Toggle selection mode
  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    setSelectedDocuments([]);
  };

  // Toggle document selection - allow all documents except "others" type and already sent documents
  const toggleDocumentSelection = (documentId: string) => {
    // Find the document
    const document = documents.find((doc) => doc.id === documentId);

    // Don't allow selection of "others" document types or already sent documents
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

  // Add pages to document
  const addPagesToDocument = (document: SavedDocument) => {
    setActionSheetVisible(false);
    // Navigate to scan screen with context of the existing document
    router.push({
      pathname: '/scan-flow',
      params: {
        existingDocumentId: document.id,
        documentType: document.documentType,
        documentSubtype: document.documentSubtype,
      },
    });
  };

  const handleScanPress = () => {
    router.push('/scan-flow');
  };

  // Handle long press on document item - allow all documents except "others" type and already sent documents
  const handleLongPress = (documentId: string) => {
    // Find the document
    const document = documents.find((doc) => doc.id === documentId);

    // Don't allow selection mode activation from "others" document types or already sent documents
    if (document && (document.documentType === 'others' || document.isSent)) {
      const message =
        document.documentType === 'others'
          ? "Documents of type 'Others' must be sent individually."
          : 'This document has already been sent.';
      Alert.alert('Cannot Select', message, [{ text: 'OK' }]);
      return;
    }

    // Enter selection mode if not already in it
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedDocuments([documentId]);
    }
  };

  // Handle document item press based on current mode
  const handleDocumentPress = (document: SavedDocument) => {
    if (selectionMode) {
      // Don't allow selection of "others" document types or already sent documents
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

  // Toggle search bar visibility
  const toggleSearch = () => {
    setIsSearchActive(!isSearchActive);
    if (isSearchActive) {
      setSearchQuery('');
    }
  };

  const [collapsedCompanies, setCollapsedCompanies] = useState<number[]>([]); // Stores company IDs that are collapsed
  const toggleCompanyCollapse = (companyId: number) => {
    setCollapsedCompanies((prev) =>
      prev.includes(companyId)
        ? prev.filter((id) => id !== companyId)
        : [...prev, companyId]
    );
  };

  // Filter documents based on search query and active tab
  const getFilteredDocuments = () => {
    let filtered = [...documents];

    // Filter by tab
    if (activeTab !== 'all') {
      filtered = filtered.filter((doc) => doc.documentType === activeTab);
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (doc) =>
          doc.title.toLowerCase().includes(query) ||
          doc.documentSubtype?.toLowerCase().includes(query) ||
          doc.companyName?.toLowerCase().includes(query)
      );
    }

    return filtered;
  };

// Inside the DocumentsScreen component, find the getDocumentSections function:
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
    .sort()
    .forEach((companyName) => {
      const companyInfo = companyGroups[companyName];
      const companyDocs = companyInfo.docs.sort((a, b) => {
        return (b.timestamp || 0) - (a.timestamp || 0);
      });

      const sentCount = companyDocs.filter((doc) => doc.isSent).length;
      const totalCount = companyDocs.length;
      const currentCompanyId = companyInfo.companyId;

      // Determine if the *content* is currently collapsed based on user interaction
      const isContentCollapsed = collapsedCompanies.includes(currentCompanyId);

      // Add company header section
      sections.push({
        title: companyName,
        data: [],
        companyId: currentCompanyId,
        documentCount: totalCount,
        sentCount: sentCount,
        isCompanyHeader: true,
        // Pass the state for the *content collapse*
        isCollapsed: isContentCollapsed,
      });

      // ONLY add day sections if the company content is NOT collapsed
      if (!isContentCollapsed) { // <-- Use isContentCollapsed here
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
// Inside the DocumentsScreen component, find the renderSectionHeader function:
const renderSectionHeader = ({ section }: { section: Section }) => {
  const isCompanyHeader = section.isCompanyHeader;

  if (isCompanyHeader) {
    return (
      <TouchableOpacity
        style={styles.companySectionHeader}
        onPress={() =>
          section.companyId !== undefined &&
          toggleCompanyCollapse(section.companyId)
        }
        activeOpacity={0.7}
      >
        <View style={styles.companyHeaderContent}>
          <View style={styles.companyHeaderLeft}>
          <Ionicons name="business-outline" size={20} color="#007AFF" style={styles.companyIcon} />
            <Text style={styles.companySectionHeaderText}>
              {section.title}
            </Text>
          </View>
          <View style={styles.companyHeaderRight}>
            <Text style={styles.companyDocumentCount}>
            {section.documentCount}/{section.sentCount} sent
            </Text>
            {/* FLIPPED LOGIC FOR VISUAL INDICATOR */}
            <Ionicons
              name={section.isCollapsed ? 'chevron-forward' : 'chevron-down'}
              size={20} // Adjust size as needed
              color="#666"
              style={styles.collapseIcon} // Use a dedicated style for positioning
            />
          </View>
        </View>
        <View style={styles.companySectionDivider} />
      </TouchableOpacity>
    );
  } else {
    return (
      <View style={styles.daySectionHeader}>
        <Text style={styles.daySectionHeaderText}>{section.title}</Text>
      </View>
    );
  }
};

  // Update the renderItem function to show sent status
  const renderItem = ({ item }: { item: SavedDocument }) => {
    const isSelected = selectedDocuments.includes(item.id);
    const isOthersType = item.documentType === 'others';
    const isSent = item.isSent;

    // Format the date and time - use a more compact time format
    const dateObj = new Date(item.timestamp || Date.now());
    const formattedTime = dateObj.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    // Format sent time if available
    const sentTime = item.sentAt
      ? new Date(item.sentAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      : null;

    // Document size (would come from actual file info)
    const documentSize = item.documentSize || '1.2 MB';

    // Document status (would come from API)
    const documentStatus = item.status || {
      inDatabase: true,
      recorded: Math.random() > 0.3, // Random for demo
      reported: Math.random() > 0.6, // Random for demo
    };

    return (
      <TouchableOpacity
        style={styles.documentContainer}
        onPress={() => handleDocumentPress(item)}
        onLongPress={() => handleLongPress(item.id)}
        activeOpacity={0.7}
        delayLongPress={300}
      >
        {selectionMode && (
          <View style={styles.selectionIndicator}>
            {isOthersType || isSent ? (
              <Ionicons name="close-outline" size={24} color="#999" />
            ) : isSelected ? (
              <Ionicons name="checkmark-circle" size={24} color="#007AFF" />
            ) : (
              <Ionicons name="ellipse-outline" size={24} color="#999" />
            )}
          </View>
        )}

        <View
          style={[
            styles.documentWrapper,
            selectionMode && styles.documentWrapperWithSelection,
            selectionMode &&
              (isOthersType || isSent) &&
              styles.documentWrapperDisabled,
          ]}
        >
          <View
            style={[styles.documentCard, isSent && styles.documentCardSent]}
          >
            <View style={styles.documentCardContent}>
              {/* Thumbnail */}
              <Image
                source={{ uri: item.thumbnail }}
                style={styles.documentThumbnail}
              />

              {/* Document Info */}
              <View style={styles.documentInfo}>
                <View style={styles.documentTitleRow}>
                  <Text style={styles.documentTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  {/* {isSent && (
                    <View style={styles.sentBadge}>
                      <CheckCircle size={14} color="#fff" />
                      <Text style={styles.sentBadgeText}>SENT</Text>
                    </View>
                  )} */}
                </View>

                <View style={styles.documentDetailsRow}>
                  <Text style={styles.documentSize}>{documentSize}</Text>
                  <Text style={styles.documentDate}>{item.date}</Text>
                  <Text style={styles.documentTime}>{formattedTime}</Text>
                </View>

                {isSent && sentTime && (
                  <View style={styles.sentInfoRow}>
                    <Ionicons name="time-outline" size={12} color="#28a745" />
                    <Text style={styles.sentTimeText}>Sent at {sentTime}</Text>
                  </View>
                )}

                {/* Status Indicators */}
                <View style={styles.statusIndicators}>
                  <View style={styles.statusItem}>
                  <MaterialCommunityIcons
             name="database-outline"
            size={16}
             color={documentStatus.inDatabase ? '#ccc' : '#ccc'}
           />
                  </View>
                  <View style={styles.statusItem}>
                           <Ionicons
                           
            name="checkmark-circle-outline" // Outline for status, filled for selection             
            size={16}
             color={documentStatus.recorded ? '#ccc' : '#ccc'}
           />
                  </View>
                  <View style={styles.statusItem}>
                             <MaterialCommunityIcons
             name="file-document-outline" // You can also try 'file-check-outline'
             size={16}
            color={documentStatus.reported ? '#ccc' : '#ccc'}
           />
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>

        {!selectionMode && (
          <View style={styles.actionsContainer}>
            {isSent ? (
              <View style={styles.sentIndicator}>
                <Ionicons name="checkmark-circle" size={20} color="#28a745" />
              </View>
            ) : (
              <TouchableOpacity
                style={styles.sendButton}
                onPress={() => sendDocumentToAPI(item)}
                disabled={sendingDocumentId !== null}
              >
                {sendingDocumentId === item.id ? (
                  <ActivityIndicator size={20} color="#007AFF" />
                ) : (
                  <Ionicons
                name="paper-plane-outline"
                 size={20}
                 color={
                   sendingDocumentId !== null &&
                   sendingDocumentId !== item.id
                     ? '#ccc'
                     : '#007AFF'
                 }
               />
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => toggleDropdown(item.id)}
            >
              <Ionicons name="ellipsis-vertical" size={20} color="#666" />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Search bar */}
      <StatusBar
        style="dark" 
        backgroundColor="#fff" 
        translucent={false}
        hidden={false}
      />
      <View style={styles.searchContainer}>
        <View style={styles.searchInputContainer}>
        <Ionicons name="search-outline" size={20} color="#666" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search documents..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor="#999"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-outline" size={24} color="#666" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Tab navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'all' && styles.activeTab]}
          onPress={() => setActiveTab('all')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'all' && styles.activeTabText,
            ]}
          >
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'purchase' && styles.activeTab]}
          onPress={() => setActiveTab('purchase')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'purchase' && styles.activeTabText,
            ]}
          >
            Purchase
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'sale' && styles.activeTab]}
          onPress={() => setActiveTab('sale')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'sale' && styles.activeTabText,
            ]}
          >
            Sale
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'others' && styles.activeTab]}
          onPress={() => setActiveTab('others')}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === 'others' && styles.activeTabText,
            ]}
          >
            Others
          </Text>
        </TouchableOpacity>
      </View>

      {/* Selection mode header */}
      {selectionMode && (
        <View style={styles.selectionHeader}>
          <View style={styles.selectionHeaderLeft}>
            <TouchableOpacity
              style={styles.selectionCloseButton}
              onPress={toggleSelectionMode}
            >
              <Ionicons name="close-outline" size={24} color="#007AFF" />
            </TouchableOpacity>
            <Text style={styles.selectionHeaderTitle}>
              {selectedDocuments.length} selected
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.sendSelectedButton,
              (selectedDocuments.length === 0 || batchSendingInProgress) &&
                styles.disabledButton,
            ]}
            onPress={sendMultipleDocuments}
            disabled={selectedDocuments.length === 0 || batchSendingInProgress}
          >
            <Ionicons
                name="paper-plane-outline"
                 size={20}
                 color="#fff"
               />
            <Text style={styles.sendSelectedButtonText}>
              {batchSendingInProgress ? 'Sending...' : 'Send'}
            </Text>
          </TouchableOpacity>
        </View>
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

      {selectedDocument && (
        <DeleteConfirmModal
          visible={deleteModalVisible}
          onClose={() => setDeleteModalVisible(false)}
          onConfirm={deleteDocument}
          documentTitle={selectedDocument.title}
        />
      )}

      {/* Rename Modal */}
      <Modal
        visible={renameModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setRenameModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.renameModalContent}>
            <Text style={styles.renameModalTitle}>Rename Document</Text>

            <TextInput
              style={styles.renameInput}
              value={newDocumentTitle}
              onChangeText={setNewDocumentTitle}
              placeholder="Enter new document name"
              autoFocus
            />

            <View style={styles.renameModalButtons}>
              <TouchableOpacity
                style={[styles.renameModalButton, styles.cancelButton]}
                onPress={() => setRenameModalVisible(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.renameModalButton, styles.saveButton]}
                onPress={renameDocument}
              >
                <Text style={styles.saveButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Progress Modal */}
      <Modal
        visible={showProgressModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.progressModalContent}>
            <Text style={styles.progressModalTitle}>Sending Documents</Text>

            <ActivityIndicator
              size="large"
              color="#007AFF"
              style={styles.progressIndicator}
            />

            <Text style={styles.progressText}>{processingStatus}</Text>

            <Text style={styles.progressCounter}>
              {currentFileIndex} of {totalFiles}
            </Text>
          </View>
        </View>
      </Modal>

      {/* Bottom Action Sheet */}
      <Animated.View
        style={[
          styles.actionSheet,
          {
            transform: [{ translateY: actionSheetAnimation }],
          },
        ]}
      >
        <TouchableOpacity
          style={styles.actionSheetOverlay}
          activeOpacity={1}
          onPress={() => setActionSheetVisible(false)}
        />
        <View style={styles.actionSheetContent}>
          <View style={styles.actionSheetHeader}>
            <View style={styles.actionSheetHandle} />
            {selectedDocument && (
              <Text style={styles.actionSheetTitle}>
                {selectedDocument.title}
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) showRenameModal(selectedDocument);
            }}
          >
            <Ionicons name="create-outline" size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Rename</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) shareDocument(selectedDocument);
              setActionSheetVisible(false);
            }}
          >
            <Ionicons name="share-outline" size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Share</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionSheetItem, styles.actionSheetItemDanger]}
            onPress={() => {
              if (selectedDocument) showDeleteConfirmation(selectedDocument);
              setActionSheetVisible(false);
            }}
          >
            <Ionicons name="trash-outline" size={22} color="#FF3B30" />
            <Text
              style={[
                styles.actionSheetItemText,
                styles.actionSheetItemTextDanger,
              ]}
            >
              Delete
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionSheetCancelButton}
            onPress={() => setActionSheetVisible(false)}
          >
            <Text style={styles.actionSheetCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </View>
  );
}

// Update the styles to improve spacing and layout
// Replace the document card related styles with these updated ones
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  companyHeaderRight: {
    flexDirection: 'row', // Add this to align the indicator with text
    alignItems: 'center',
    // ... existing styles ...
  },
  collapseIcon: {
    paddingLeft: 4, 
  },
  header: {
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 60 : 20,
    paddingBottom: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 3,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#333',
  },
  // Search styles
  searchContainer: {
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 60 : 20,
    paddingBottom: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f2f2f2',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 40,
    fontSize: 16,
    color: '#333',
  },
  // Tab styles
  tabContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  tab: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: '#007AFF',
  },
  tabText: {
    fontSize: 14,
    color: '#666',
    fontFamily: 'Inter_600SemiBold',
  },
  activeTabText: {
    color: '#007AFF',
  },
  // Company section styles
  companySectionHeader: {
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: '#f8f9fa',
  },
  companyHeaderContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  companyHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  companyIcon: {
    marginRight: 8,
  },
  companySectionHeaderText: {
    fontSize: 18,
    fontFamily:'Inter_600SemiBold',
    color: '#333',
  },
  // companyHeaderRight: {
  //   alignItems: 'flex-end',
  // },
  companyDocumentCount: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  companySectionDivider: {
    height: 1,
    backgroundColor: '#e0e0e0',
    marginHorizontal: 16,
  },
  list: {
    padding: 16,
    paddingTop: 0,
  },
  documentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  documentWrapper: {
    flex: 1,
  },
  documentWrapperWithSelection: {
    marginLeft: 10,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  menuButton: {
    padding: 8,
    borderRadius: 20,
  },
  sendButton: {
    padding: 8,
    borderRadius: 20,
  },
  sentIndicator: {
    padding: 8,
    borderRadius: 20,
  },
  dropdown: {
    position: 'absolute',
    right: 0,
    top: 40,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 8,
    width: 160,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  dropdownText: {
    marginLeft: 8,
    fontSize: 14,
    color: '#007AFF',
    fontWeight: '500',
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
  scanButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  scanButtonText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
    fontWeight: '600',
  },
  fabButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  // Rename modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  renameModalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  renameModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  renameInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  renameModalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  renameModalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f2f2f2',
    marginRight: 8,
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: '#007AFF',
    marginLeft: 8,
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  // Progress modal styles
  progressModalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '80%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  progressModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 20,
    textAlign: 'center',
  },
  progressIndicator: {
    marginVertical: 20,
  },
  progressText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 10,
  },
  progressCounter: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  // Action Sheet styles
  actionSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '100%',
    zIndex: 1000,
  },
  actionSheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  actionSheetContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    paddingTop: 10,
  },
  actionSheetHeader: {
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    marginBottom: 10,
  },
  actionSheetHandle: {
    width: 40,
    height: 5,
    backgroundColor: '#e0e0e0',
    borderRadius: 3,
    marginBottom: 10,
  },
  actionSheetTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    marginBottom: 5,
  },
  actionSheetSubtitle: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  actionSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  actionSheetItemText: {
    fontSize: 17,
    color: '#007AFF',
    marginLeft: 15,
  },
  actionSheetItemDanger: {
    borderBottomWidth: 0,
  },
  actionSheetItemTextDanger: {
    color: '#FF3B30',
  },
  actionSheetCancelButton: {
    marginTop: 10,
    paddingVertical: 16,
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
  },
  actionSheetCancelText: {
    fontSize: 17,
    fontWeight: '600',
    color: '#007AFF',
  },
  // Selection mode styles
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 3,
  },
  selectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  selectionCloseButton: {
    marginRight: 15,
  },
  selectionHeaderTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  selectionIndicator: {
    width: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendSelectedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  sendSelectedButtonText: {
    color: '#fff',
    fontWeight: '600',
    marginLeft: 8,
  },
  disabledButton: {
    opacity: 0.5,
  },
  // Update document card styles
  documentCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: 4,
    width: '100%',
  },
  documentCardSent: {
    backgroundColor: '#f8fff8',
    borderLeftWidth: 4,
    borderLeftColor: '#28a745',
  },
  documentCardContent: {
    flexDirection: 'row',
    padding: 14,
    alignItems: 'center',
  },
  documentThumbnail: {
    width: 50,
    height: 70,
    borderRadius: 8,
    marginRight: 14,
  },
  documentInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  documentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  documentTitle: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    color: '#333',
    flex: 1,
    marginRight: 8,
  },
  sentBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#28a745',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sentBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 2,
  },
  documentDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  documentSize: {
    fontSize: 12,
    color: '#666',
    marginRight: 12,
  },
  documentDate: {
    fontSize: 12,
    color: '#666',
    marginRight: 8,
  },
  documentTime: {
    fontSize: 12,
    color: '#666',
  },
  sentInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  sentTimeText: {
    fontSize: 12,
    color: '#28a745',
    marginLeft: 4,
    fontWeight: '500',
  },
  statusIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusItem: {
    marginRight: 12,
  },
  // Loading state
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: '#666',
  },
  // Add styles for tax period
  taxPeriodContainer: {
    backgroundColor: 'rgba(255, 193, 7, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  taxPeriodText: {
    fontSize: 12,
    color: '#FF9800',
    fontWeight: '500',
  },
  documentWrapperDisabled: {
    opacity: 0.6,
  },
  documentTypeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  purchaseBadge: {
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
  },
  saleBadge: {
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  othersBadge: {
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
  },
  documentTypeBadgeText: {
    fontSize: 12,
    fontWeight: '500',
  },
  // Add these styles to the StyleSheet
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
    marginLeft: 8, // Indent to show it's under company
  },
});