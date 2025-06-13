// components/scanner/CompanySelectionScreen.tsx

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Company } from '@/types/bussiness-types'; // Assuming you have this type
import { DocumentCategory } from '@/types/scanner-types';

interface CompanySelectionScreenProps {
  companies: Company[];
  selectedCompany: string | null;
  handleCompanySelect: (companyId: number) => void;
  handleNext: () => void;
  companiesLoading: boolean;
  refreshingCompanies: boolean;
  handleRefreshCompanies: () => Promise<void>;
  router: any; // From expo-router
  transactionType: DocumentCategory; // For step indicator
}

const CompanySelectionScreen: React.FC<CompanySelectionScreenProps> = ({
  companies,
  selectedCompany,
  handleCompanySelect,
  handleNext,
  companiesLoading,
  refreshingCompanies,
  handleRefreshCompanies,
  router,
  transactionType,
}) => {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back-outline" size={24} color="#333" />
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

        <Text style={styles.subtitle}>Select a company to scan documents for</Text>

        <FlatList
          data={companies}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.companyItem,
                selectedCompany === String(item.businesses[0].id) &&
                  styles.companyItemSelected,
              ]}
              onPress={() => handleCompanySelect(item.businesses[0].id)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.companyLogo,
                  selectedCompany === String(item.businesses[0].id) &&
                    styles.companyLogoSelected,
                ]}
              >
                <Text
                  style={[
                    styles.companyLogoText,
                    selectedCompany === String(item.businesses[0].id) &&
                      styles.companyLogoTextSelected,
                  ]}
                >
                  {item.org_name.substring(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text
                style={[
                  styles.companyName,
                  selectedCompany === String(item.businesses[0].id) &&
                    styles.companyNameSelected,
                ]}
              >
                {item.org_name}
              </Text>
              {selectedCompany === String(item.businesses[0].id) && (
                <View style={styles.checkmark}>
                  <Ionicons name="checkmark-circle" size={16} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          )}
          keyExtractor={(item) => String(item.businesses[0].id)}
          contentContainerStyle={styles.companiesList}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshingCompanies}
              onRefresh={handleRefreshCompanies}
              colors={['#6366F1']}
              tintColor="#6366F1"
            />
          }
          ListEmptyComponent={
            companiesLoading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#6366F1" />
                <Text style={styles.loadingText}>Loading companies...</Text>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No companies found</Text>
                <TouchableOpacity
                  style={styles.refreshButton}
                  onPress={handleRefreshCompanies}
                  disabled={refreshingCompanies}
                >
                  <Text style={styles.refreshButtonText}>
                    {refreshingCompanies ? 'Refreshing...' : 'Refresh'}
                  </Text>
                </TouchableOpacity>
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
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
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
  stepNumber: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
    color: '#fff',
  },
  stepLine: {
    height: 2,
    width: 40,
    backgroundColor: '#f0f0f0',
    marginHorizontal: 8,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular', // Assuming you have this font loaded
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
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
    color: '#4b5563',
  },
  companyLogoTextSelected: {
    color: '#fff',
  },
  companyName: {
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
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
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
  },
  emptyContainer: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular', // Assuming you have this font loaded
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular', // Assuming you have this font loaded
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
    fontFamily: 'Inter_600SemiBold', // Assuming you have this font loaded
    textAlign: 'center',
  },
});

export default CompanySelectionScreen;