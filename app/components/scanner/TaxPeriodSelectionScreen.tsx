// components/scanner/TaxPeriodSelectionScreen.tsx

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TaxPeriod, TaxYear } from '@/types/bussiness-types'; // Assuming these types
import { fetchTaxPeriodsByTaxYear, selectTaxYear } from '@/store/slices/bussiness';
import { AppDispatch } from '@/store/store'; // Import AppDispatch type

interface TaxPeriodSelectionScreenProps {
  documentSubtype: string | null;
  taxYears: TaxYear[];
  localSelectedTaxYearId: number | null;
  setLocalSelectedTaxYearId: React.Dispatch<React.SetStateAction<number | null>>;
  selectedCompany: string | null;
  taxPeriodsLoading: boolean;
  activeTaxPeriods: TaxPeriod[];
  selectedTaxPeriod: number | null;
  handleTaxPeriodSelect: (taxPeriodId: number) => void;
  handleNext: () => void;
  setStep: (step: 'company' | 'document' | 'taxPeriod' | 'scan') => void;
  companiesLoading: boolean;
  dispatch: AppDispatch; // Pass dispatch as prop
}

const TaxPeriodSelectionScreen: React.FC<TaxPeriodSelectionScreenProps> = ({
  documentSubtype,
  taxYears,
  localSelectedTaxYearId,
  setLocalSelectedTaxYearId,
  selectedCompany,
  taxPeriodsLoading,
  activeTaxPeriods,
  selectedTaxPeriod,
  handleTaxPeriodSelect,
  handleNext,
  setStep,
  companiesLoading,
  dispatch,
}) => {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => setStep('document')}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back-outline" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Tax Period</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.content}>
        <View style={styles.stepIndicator}>
          <View style={[styles.stepDot, styles.stepCompleted]}>
            <Ionicons name="checkmark-circle" size={14} color="#fff" />
          </View>
          <View style={[styles.stepLine, styles.stepLineActive]} />
          <View style={[styles.stepDot, styles.stepCompleted]}>
            <Ionicons name="checkmark-circle" size={14} color="#fff" />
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

        {taxYears.length > 0 && (
          <View style={{ marginBottom: 16 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '600',
                marginBottom: 10,
                color: '#111827',
                textAlign: 'center',
              }}
            >
              Select Tax Year
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {[...taxYears]
                .sort((a, b) => {
                  if (a.is_active && !b.is_active) return -1;
                  if (!a.is_active && b.is_active) return 1;
                  return b.year - a.year;
                })
                .map((year) => {
                  const isSelected = localSelectedTaxYearId === year.id;
                  const isActive = year.is_active;

                  const buttonStyle = [
                    styles.taxYearButtonBase,
                    isSelected
                      ? styles.taxYearButtonSelected
                      : isActive
                      ? styles.taxYearButtonActive
                      : styles.taxYearButtonDefault,
                  ];

                  const textStyle = isSelected
                    ? styles.taxYearTextSelected
                    : isActive
                    ? styles.taxYearTextActive
                    : styles.taxYearTextDefault;

                  return (
                    <TouchableOpacity
                      key={year.id}
                      onPress={() => {
                        dispatch(selectTaxYear(year.id));
                        setLocalSelectedTaxYearId(year.id);
                        if (selectedCompany) {
                          const businessId = parseInt(selectedCompany);
                          dispatch(
                            fetchTaxPeriodsByTaxYear({
                              businessId,
                              taxYear: year.year,
                            })
                          );
                        }
                      }}
                      activeOpacity={0.9}
                      style={buttonStyle}
                    >
                      <Text style={textStyle}>{year.year}</Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>

            {taxPeriodsLoading && (
              <View style={{ marginTop: 12, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#6366F1" />
                <Text style={{ color: '#666', fontSize: 14, marginTop: 4 }}>
                  Loading tax periods...
                </Text>
              </View>
            )}
          </View>
        )}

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
                <Ionicons
                  name="calendar-outline"
                  size={24}
                  color={selectedTaxPeriod === item.id ? '#fff' : '#666'}
                />
              </View>
              <View style={styles.taxPeriodInfo}>
                <Text style={styles.taxPeriodDate}>
                  {new Date(item.start_date).toLocaleDateString()} -{' '}
                  {new Date(item.end_date).toLocaleDateString()}
                </Text>
              </View>
              {selectedTaxPeriod === item.id && (
                <View style={styles.checkmark}>
                  <Ionicons name="checkmark-circle" size={16} color="#fff" />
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
});

export default TaxPeriodSelectionScreen;