// components/scan/DocumentTypeSelection.tsx
import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, FlatList } from 'react-native';
import { FileText, ArrowLeft } from 'lucide-react-native';
import { router } from 'expo-router';

// Define document types with more descriptive keys
const DOCUMENT_TYPES = {
  purchaseTypes: ['Invoice', 'Bill', 'General', 'WH1', 'WH2'],
  saleTypes: ['Invoice', 'Bill', 'General', 'GV1', 'GV2'],
  otherTypes: ['Other Document'],
};

export default function DocumentTypeSelection({
  transactionType,
  setTransactionType,
  documentSubtype,
  onSubtypeSelect,
  onNext,
  onBack,
}: any) {
  // Animation for button press feedback
  const animatedValue = new Animated.Value(1);

  const handlePressIn = () => {
    Animated.spring(animatedValue, {
      toValue: 0.95,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(animatedValue, {
      toValue: 1,
      friction: 3,
      tension: 40,
      useNativeDriver: true,
    }).start();
  };

  // Function to get the correct list of subtypes based on transaction type
  const getSubtypes = () => {
    switch (transactionType) {
      case 'purchase':
        return DOCUMENT_TYPES.purchaseTypes;
      case 'sale':
        return DOCUMENT_TYPES.saleTypes;
      case 'other':
        return DOCUMENT_TYPES.otherTypes;
      default:
        return [];
    }
  };

  // Effect to set default subtype when transactionType changes to 'other'
  useEffect(() => {
    if (transactionType === 'other') {
      onSubtypeSelect('Other Document');
    } else if (documentSubtype === 'Other Document') {
      // Reset subtype if changing from 'other' to something else
      onSubtypeSelect(null);
    }
  }, [transactionType, onSubtypeSelect, documentSubtype]);

  // Render item for FlatList
  const renderSubtypeItem = ({ item: type }: { item: string }) => (
    <Animated.View
      style={[
        { transform: [{ scale: animatedValue }] },
        styles.subtypeBoxWrapper,
      ]}
    >
      <TouchableOpacity
        style={[
          styles.subtypeBox,
          documentSubtype === type && styles.subtypeBoxSelected,
        ]}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={() => onSubtypeSelect(type)}
      >
        <FileText
          size={30} // Slightly larger icon
          color={documentSubtype === type ? '#6366F1' : '#6B7280'}
        />
        <Text
          style={[
            styles.subtypeBoxText,
            documentSubtype === type && styles.subtypeBoxTextSelected,
          ]}
        >
          {type}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <ArrowLeft size={20} color="#4B5563" />
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>

      <Text style={styles.title}>Select Document Type</Text>

      <View style={styles.radioContainer}>
        {['purchase', 'sale', 'other'].map((type) => (
          <TouchableOpacity
            key={type}
            style={[
              styles.radioOption,
              transactionType === type && styles.radioSelected,
            ]}
            onPress={() => setTransactionType(type)}
          >
            <View
              style={[
                styles.radioButton,
                transactionType === type && styles.radioButtonSelected,
              ]}
            >
              {transactionType === type && (
                <View style={styles.radioButtonInner} />
              )}
            </View>
            <Text
              style={[
                styles.radioText,
                transactionType === type && styles.radioTextSelected,
              ]}
            >
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Conditionally render subtype selection grid */}
      {transactionType !== 'other' && (
        <FlatList
          data={getSubtypes()}
          renderItem={renderSubtypeItem}
          keyExtractor={(item) => item}
          numColumns={2} // Display in 2 columns
          columnWrapperStyle={styles.row} // Style for each row
          contentContainerStyle={styles.subtypeGridContainer}
          showsVerticalScrollIndicator={false}
        />
      )}

      <TouchableOpacity
        style={[
          styles.nextButton,
          !documentSubtype && styles.nextButtonDisabled, // Check only for documentSubtype
        ]}
        onPress={onNext}
        disabled={!documentSubtype} // Disable if no subtype is selected
      >
        <Text style={styles.nextButtonText}>Next</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  backText: {
    marginLeft: 6,
    fontSize: 16,
    color: '#4B5563',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 16,
    color: '#111827',
  },
  radioContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 20,
  },
  radioOption: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  radioButton: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#9CA3AF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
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
    color: '#374151',
    fontSize: 16,
  },
  radioTextSelected: {
    color: '#4F46E5',
    fontWeight: '600',
  },
  // Styles for the grid layout of subtypes
  subtypeGridContainer: {
    paddingBottom: 20, // Space below the grid
  },
  row: {
    flex: 1,
    justifyContent: 'space-between',
    marginBottom: 12, // Space between rows
  },
  subtypeBoxWrapper: {
    flex: 0.5, // Each item takes half the width of the row (for 2 columns)
    paddingHorizontal: 6, // Add padding for spacing between boxes
  },
  subtypeBox: {
    alignItems: 'center',
    justifyContent: 'center', // Center content vertically and horizontally
    paddingVertical: 20, // Vertical padding for the box
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#F9FAFB',
    flex: 1, // Make the box fill the wrapper
  },
  subtypeBoxSelected: {
    borderColor: '#6366F1',
    backgroundColor: '#EEF2FF',
  },
  subtypeBoxText: {
    marginTop: 8, // Space between icon and text
    color: '#374151',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  subtypeBoxTextSelected: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  nextButton: {
    marginTop: 'auto',
    backgroundColor: '#6366F1',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    backgroundColor: '#A5B4FC',
  },
  nextButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
});
