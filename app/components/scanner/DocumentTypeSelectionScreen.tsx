// components/scanner/DocumentTypeSelectionScreen.tsx

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DocumentCategory, OtherDocumentType } from '@/types/scanner-types';

interface DocumentTypeSelectionScreenProps {
  transactionType: DocumentCategory;
  documentSubtype: string | null;
  handleTransactionTypeChange: (type: DocumentCategory) => void;
  handleDocumentTypeSelect: (type: string) => void;
  handleNext: () => void;
  setStep: (step: 'company' | 'document' | 'taxPeriod' | 'scan') => void;
  DOCUMENT_TYPES: {
    purchase: string[];
    sale: string[];
    other: OtherDocumentType[];
  };
}

const DocumentTypeSelectionScreen: React.FC<
  DocumentTypeSelectionScreenProps
> = ({
  transactionType,
  documentSubtype,
  handleTransactionTypeChange,
  handleDocumentTypeSelect,
  handleNext,
  setStep,
  DOCUMENT_TYPES,
}) => {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => setStep('company')}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back-outline" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Document Type</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.content}>
        <View style={styles.stepIndicator}>
          <View style={[styles.stepDot, styles.stepCompleted]}>
            <Ionicons name="checkmark-circle" size={14} color="#fff" />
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

        <View style={styles.radioContainer}>
          <TouchableOpacity
            style={[
              styles.radioOption,
              transactionType === 'purchase' && styles.radioSelected,
            ]}
            onPress={() => handleTransactionTypeChange('purchase')}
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
            onPress={() => handleTransactionTypeChange('sale')}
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
            onPress={() => handleTransactionTypeChange('other')}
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
                <Ionicons
                  name="document-text-outline"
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
};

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
});

export default DocumentTypeSelectionScreen;