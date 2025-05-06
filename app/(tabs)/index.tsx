'use client';

import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  Dimensions,
  Alert,
  Animated,
  TextInput,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useState, useCallback, useRef, useEffect } from 'react';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  MoreVertical,
  Eye,
  Share2,
  Trash2,
  Edit,
  CheckCircle,
  Circle,
  X,
  Send,
} from 'lucide-react-native';
import DeleteConfirmModal from '../components/DeleteConfirmModal';
import DocumentItem from '../components/DocumentItem';

// Add import for useDispatch and the saveDocument thunk
import { useDispatch } from 'react-redux';
import type { AppDispatch } from '@/store/store';

// Add the BASE_URL import at the top of the file
import { BASE_URL } from '@/constants/config';

// Add user state from Redux
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';

// Update the SavedDocument interface to include companyId
interface SavedDocument {
  id: string;
  title: string;
  date: string;
  thumbnail: string;
  documentType: 'purchase' | 'sale' | undefined;
  path?: string;
  isPdf?: boolean;
  isNew?: boolean;
  timestamp?: number;
  documentSubtype?: string;
  companyName?: string;
  companyId?: number; // Add companyId field
}

// Key for storing viewed document IDs
const VIEWED_DOCUMENTS_KEY = 'viewed_documents';

// Mock documents for demonstration
const MOCK_DOCUMENTS: SavedDocument[] = [
  {
    id: '1',
    title: 'Invoice #123',
    date: '2024-02-20',
    thumbnail:
      'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300',
    documentType: 'purchase',
    documentSubtype: 'Invoice',
  },
  {
    id: '2',
    title: 'Contract',
    date: '2024-02-19',
    thumbnail:
      'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300',
    documentType: 'sale',
    documentSubtype: 'Bill',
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
  const [documents, setDocuments] = useState<SavedDocument[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDocument, setSelectedDocument] =
    useState<SavedDocument | null>(null);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [viewedDocuments, setViewedDocuments] = useState<string[]>([]);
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

  // Inside the DocumentsScreen component, add:
  const dispatch = useDispatch<AppDispatch>();
  const [isSending, setIsSending] = useState(false);

  // Fetch user data and selected company from Redux
  const { user } = useSelector((state: RootState) => state.auth);
  const { companies } = useSelector((state: RootState) => state.bussiness);
  console.log('Using document company IDs directly');

  // Load initial data
  useFocusEffect(
    useCallback(() => {
      loadViewedDocuments();
      loadSavedDocuments();
    }, [])
  );

  // Update the loadSavedDocuments function to handle the new folder structure
  const loadSavedDocuments = async () => {
    try {
      const documentDir = FileSystem.documentDirectory;
      if (!documentDir) {
        setDocuments(MOCK_DOCUMENTS);
        return;
      }

      // Get all directories in the document directory
      const allFiles = await FileSystem.readDirectoryAsync(documentDir);

      // Filter for company folders (ending with "_documents")
      const companyFolders = allFiles.filter((file) =>
        file.endsWith('_documents')
      );

      if (companyFolders.length === 0) {
        // If no company folders, check for PDFs in the root directory (backward compatibility)
        const rootFiles = allFiles.filter((file) => file.endsWith('.pdf'));
        if (rootFiles.length === 0) {
          setDocuments(MOCK_DOCUMENTS);
          return;
        }

        // Process PDFs in root directory
        const rootDocs = await processFilesInDirectory(documentDir, rootFiles);
        setDocuments(rootDocs);
        return;
      }

      let allDocuments: SavedDocument[] = [];

      // Update the loadSavedDocuments function to pass companyId
      // Find the part where we process company folders and add the companyId
      // Inside the loadSavedDocuments function, update the part that processes company folders:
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

      // If no documents were found in the company folders, fall back to the old method
      if (allDocuments.length === 0) {
        const files = await FileSystem.readDirectoryAsync(documentDir);
        const pdfFiles = files.filter((file) => file.endsWith('.pdf'));

        if (pdfFiles.length === 0) {
          setDocuments(MOCK_DOCUMENTS);
          return;
        }

        const rootDocs = await processFilesInDirectory(documentDir, pdfFiles);
        allDocuments = rootDocs;
      }

      // Sort documents by timestamp (newest first)
      const sortedDocs = [...allDocuments].sort((a, b) => {
        return b.timestamp! - a.timestamp!;
      });

      setDocuments(sortedDocs);
    } catch (error) {
      console.error('Error loading documents:', error);
      setDocuments(MOCK_DOCUMENTS);
    }
  };

  // Update the processFilesInDirectory function to include companyId
  // Find the processFilesInDirectory function and modify it to include companyId
  const processFilesInDirectory = async (
    directoryPath: string,
    files: string[],
    companyPrefix?: string,
    companyId?: number // Add companyId parameter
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
        let documentType: 'purchase' | 'sale' | undefined;
        let documentSubtype = 'General';

        if (title.toLowerCase().includes('purchase')) {
          documentType = 'purchase';

          // Extract subtype
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('WH1')) documentSubtype = 'WH1';
          else if (title.includes('WH2')) documentSubtype = 'WH2';
        } else if (title.toLowerCase().includes('sale')) {
          documentType = 'sale';

          // Extract subtype
          if (title.includes('Invoice')) documentSubtype = 'Invoice';
          else if (title.includes('Bill')) documentSubtype = 'Bill';
          else if (title.includes('GV1')) documentSubtype = 'GV1';
          else if (title.includes('GV2')) documentSubtype = 'GV2';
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
        const thumbnail =
          documentType === 'purchase'
            ? 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300'
            : 'https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=300';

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
          companyId: storedCompanyId, // Use stored company ID if available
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
          await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
            data: cUri,
            flags: 1,
            type: 'application/pdf',
          });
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

      // Remove the document from the state
      setDocuments((currentDocs) =>
        currentDocs.filter((doc) => doc.id !== selectedDocument.id)
      );

      // Close the modal
      setDeleteModalVisible(false);
      setSelectedDocument(null);
    } catch (error) {
      console.error('Error deleting document:', error);
      setDeleteModalVisible(false);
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
      `[UPLOAD] Sending request to: http://51.21.9.171:5001/api/v1/storage/upload/`
    );

    // Upload the file to the server
    const uploadResponse = await fetch(
      `http://51.21.9.171:5001/api/v1/storage/upload/`,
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
      uploadResult.uploadedFiles?.[0]?.url ||
      uploadResult.uploadedFiles?.[0]?.fileName;

    if (!fileUrl) {
      console.log(`[UPLOAD] Error: No URL in response`);
      throw new Error('File upload response does not contain a URL');
    }

    const fullUrl = `http://51.21.9.171:5001/api/v1/storage/${fileUrl}`;
    console.log(`[UPLOAD] Successfully uploaded. URL: ${fullUrl}`);

    return fileUrl;
  };

  // Update the sendDocumentToAPI function to use the document's companyId
  // Find the sendDocumentToAPI function and update it:
  const sendDocumentToAPI = async (document: SavedDocument) => {
    if (!document.path) return;

    try {
      setIsSending(true);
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
      const fullUrl = `http://51.21.9.171:5001/api/v1/storage/${fileUrl}`;
      console.log('[SEND] Uploaded file URL:', fullUrl);

      // Use document's companyId and companyName directly
      if (!document.companyId) {
        Alert.alert('Error', 'No company ID found for this document');
        setIsSending(false);
        return;
      }

      const companyId = document.companyId; // Use exact company ID from document
      const companyName = document.companyName || 'Unknown Company';

      // Create the payload with the specified JSON structure
      const payload = {
        name: `${companyName} - ${document.title || 'Document'}`,
        files: [
          {
            url: fullUrl,
            type: document.documentSubtype || 'Receipt',
          },
        ],
        service_type: 'Services',
        amount: 200,
        vat: 20,
        transaction_type:
          document.documentType === 'sale' ? 'Sales' : 'Purchase',
        user_id: companyId, // Use document's companyId
      };

      console.log('[SEND] Using company ID:', companyId);
      console.log('[SEND] Using company name:', companyName);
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

      Alert.alert('Success', `Document sent successfully for ${companyName}`);
    } catch (error) {
      console.error('[SEND] Error sending document:', error);
      Alert.alert('Error', `Failed to send document: ${error.message}`);
    } finally {
      setIsSending(false);
    }
  };

  // Update the sendMultipleDocuments function to use document's companyId
  // Find the sendMultipleDocuments function and update the part where we create the payload:
  // Send multiple documents
  const sendMultipleDocuments = async () => {
    if (selectedDocuments.length === 0) {
      Alert.alert(
        'No Documents Selected',
        'Please select at least one document to send.'
      );
      return;
    }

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

      // Get the selected document objects
      const docsToSend = documents.filter(
        (doc) => selectedDocuments.includes(doc.id) && doc.path
      );

      if (docsToSend.length === 0) {
        Alert.alert('Error', 'No valid documents selected');
        setShowProgressModal(false);
        return;
      }

      // Check if all documents have company IDs
      const missingCompanyIds = docsToSend.filter((doc) => !doc.companyId);
      if (missingCompanyIds.length > 0) {
        Alert.alert('Error', 'Some documents are missing company IDs');
        setShowProgressModal(false);
        return;
      }

      // Group documents by company ID
      const documentsByCompany = docsToSend.reduce((groups, doc) => {
        const companyId = doc.companyId!;
        if (!groups[companyId]) {
          groups[companyId] = {
            docs: [],
            companyName: doc.companyName || 'Unknown Company',
          };
        }
        groups[companyId].docs.push(doc);
        return groups;
      }, {});

      // Set total files for progress tracking
      setTotalFiles(docsToSend.length);
      setCurrentFileIndex(0);

      // Upload all files and collect their URLs
      const results = [];
      const failedDocs = [];
      let processedFiles = 0;

      // Process each company's documents
      for (const companyId in documentsByCompany) {
        const companyDocs = documentsByCompany[companyId].docs;
        const companyName = documentsByCompany[companyId].companyName;

        console.log(
          `[BATCH] Starting batch upload of ${companyDocs.length} documents for company: ${companyName} (ID: ${companyId})`
        );

        const uploadedUrls = [];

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
              `Uploading file ${processedFiles}/${docsToSend.length}...`
            );
            const fileUrl = await uploadSingleFile(doc.path!, token);
            const fullUrl = `http://51.21.9.171:5001/api/v1/storage/${fileUrl}`;

            console.log(`[BATCH] Successfully uploaded file. URL: ${fullUrl}`);

            uploadedUrls.push({
              url: fullUrl,
              type: doc.documentSubtype || 'Receipt',
            });

            results.push({
              title: doc.title,
              url: fullUrl,
              success: true,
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
        if (uploadedUrls.length > 0) {
          setProcessingStatus(`Sending batch for company ${companyName}...`);
          console.log(
            `[BATCH] All files uploaded. Sending batch of ${uploadedUrls.length} files to server for company ${companyName}`
          );

          // Create the payload with all files for this company
          const payload = {
            name: `${companyName} - Batch Upload (${uploadedUrls.length} files)`,
            files: uploadedUrls,
            service_type: 'Services',
            amount: 200,
            vat: 20,
            transaction_type: 'Purchase', // Default to Purchase, could be made smarter
            user_id: Number(companyId), // Use the exact company ID
          };

          console.log(`[BATCH] Using company ID: ${companyId}`);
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
            throw new Error('Failed to send documents to server');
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
            `[BATCH] Batch sending completed successfully for company ${companyName}`
          );
        }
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

        // Log all URLs for reference
        console.log('[BATCH] Summary of all sent documents:');
        results.forEach((result, index) => {
          console.log(`[BATCH] ${index + 1}. ${result.title}: ${result.url}`);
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

  // Toggle selection mode
  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    setSelectedDocuments([]);
  };

  // Toggle document selection
  const toggleDocumentSelection = (documentId: string) => {
    setSelectedDocuments((prev) => {
      if (prev.includes(documentId)) {
        return prev.filter((id) => id !== documentId);
      } else {
        return [...prev, documentId];
      }
    });
  };

  // Edit document
  // const editDocument = (document: SavedDocument) => {
  //   setActionSheetVisible(false);
  //   // Navigate to edit screen with document details
  //   router.push({
  //     pathname: '/document-edit',
  //     params: { documentId: document.id },
  //   });
  // };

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

  // Handle long press on document item - CORRECTED to activate selection mode
  const handleLongPress = (documentId: string) => {
    // Enter selection mode if not already in it
    if (!selectionMode) {
      setSelectionMode(true);
      setSelectedDocuments([documentId]);
    }
  };

  // Handle document item press based on current mode
  const handleDocumentPress = (document: SavedDocument) => {
    if (selectionMode) {
      toggleDocumentSelection(document.id);
    } else {
      openDocument(document);
    }
  };

  const renderItem = ({ item }: { item: SavedDocument }) => {
    const isSelected = selectedDocuments.includes(item.id);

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
            {isSelected ? (
              <CheckCircle size={24} color="#007AFF" />
            ) : (
              <Circle size={24} color="#999" />
            )}
          </View>
        )}

        <View
          style={[
            styles.documentWrapper,
            selectionMode && styles.documentWrapperWithSelection,
          ]}
        >
          <DocumentItem
            title={item.title}
            date={item.date}
            thumbnail={item.thumbnail}
            isPdf={item.isPdf}
            documentType={item.documentType}
            documentSubtype={item.documentSubtype}
            isNew={item.isNew}
            onSend={() => sendDocumentToAPI(item)}
            companyId={item.companyId} // Display company ID
          />
        </View>

        {!selectionMode && (
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => toggleDropdown(item.id)}
            >
              <MoreVertical size={20} color="#666" />
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Selection mode header */}
      {selectionMode && (
        <View style={styles.selectionHeader}>
          <View style={styles.selectionHeaderLeft}>
            <TouchableOpacity
              style={styles.selectionCloseButton}
              onPress={toggleSelectionMode}
            >
              <X size={24} color="#007AFF" />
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
            <Send size={20} color="#fff" />
            <Text style={styles.sendSelectedButtonText}>
              {batchSendingInProgress ? 'Sending...' : 'Send'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {documents.length > 0 ? (
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>No documents yet</Text>
          <Text style={styles.emptyStateSubtext}>
            Start scanning documents to see them here
          </Text>
          <TouchableOpacity style={styles.scanButton} onPress={handleScanPress}>
            <Text style={styles.scanButtonText}>Scan Document</Text>
          </TouchableOpacity>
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
            {selectedDocument && selectedDocument.companyId && (
              <Text style={styles.actionSheetSubtitle}>
                Company ID: {selectedDocument.companyId}
              </Text>
            )}
          </View>

          <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) openDocument(selectedDocument);
              setActionSheetVisible(false);
            }}
          >
            <Eye size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Open</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) showRenameModal(selectedDocument);
            }}
          >
            <Edit size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Rename</Text>
          </TouchableOpacity>

          {/* <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) editDocument(selectedDocument);
            }}
          >
            <Edit size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Edit</Text>
          </TouchableOpacity> */}

          <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) shareDocument(selectedDocument);
              setActionSheetVisible(false);
            }}
          >
            <Share2 size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>Share</Text>
          </TouchableOpacity>

          {/* <TouchableOpacity
            style={styles.actionSheetItem}
            onPress={() => {
              if (selectedDocument) sendDocumentToAPI(selectedDocument);
            }}
          >
            <Send size={22} color="#007AFF" />
            <Text style={styles.actionSheetItemText}>
              {isSending ? 'Sending...' : 'Send to API'}
            </Text>
          </TouchableOpacity> */}

          <TouchableOpacity
            style={[styles.actionSheetItem, styles.actionSheetItemDanger]}
            onPress={() => {
              if (selectedDocument) showDeleteConfirmation(selectedDocument);
              setActionSheetVisible(false);
            }}
          >
            <Trash2 size={22} color="#FF3B30" />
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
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
  list: {
    padding: 16,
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
});