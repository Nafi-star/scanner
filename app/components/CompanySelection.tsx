// components/scan/CompanySelection.tsx
import React from 'react'
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native'
import { Check, ArrowLeft } from 'lucide-react-native'
import { useRouter } from 'expo-router';

export default function CompanySelection({
  companies,
  selectedCompany,
  onSelect,
  onNext,
  onBack,
  loading,
}: any) {

 const router = useRouter();
  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()} >
        <ArrowLeft size={20} color="#4B5563" />
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>

      <Text style={styles.title}>Select a company</Text>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366F1" />
          <Text style={styles.loadingText}>Loading companies...</Text>
        </View>
      ) : (
        <FlatList
          data={companies}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.item, selectedCompany === String(item.id) && styles.itemSelected]}
              onPress={() => onSelect(String(item.id))}
            >
              <View style={styles.iconCircle}>
                <Text style={styles.iconText}>{item.org_name.charAt(0).toUpperCase()}</Text>
              </View>
              <Text style={[styles.itemText, selectedCompany === String(item.id) && styles.itemTextSelected]}>
                {item.org_name}
              </Text>
              {selectedCompany === String(item.id) && (
                <Check size={16} color="#fff" style={styles.checkIcon} />
              )}
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.listContainer}
        />
      )}

      <TouchableOpacity
        style={[styles.nextButton, !selectedCompany && styles.nextButtonDisabled]}
        onPress={onNext}
        disabled={!selectedCompany}
      >
        <Text style={styles.nextButtonText}>Next</Text>
      </TouchableOpacity>
    </View>
  )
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    color: '#6B7280',
  },
  listContainer: {
    paddingBottom: 20,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    marginBottom: 10,
    backgroundColor: '#F9FAFB',
  },
  itemSelected: {
    borderColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  iconText: {
    color: '#1F2937',
    fontWeight: 'bold',
  },
  itemText: {
    flex: 1,
    fontSize: 16,
    color: '#1F2937',
  },
  itemTextSelected: {
    color: '#4F46E5',
    fontWeight: '600',
  },
  checkIcon: {
    backgroundColor: '#4F46E5',
    borderRadius: 20,
    padding: 4,
  },
  nextButton: {
    marginTop: 16,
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
    fontSize: 16,
    fontWeight: '600',
  },
})
