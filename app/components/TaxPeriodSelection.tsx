import React from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StyleSheet,
} from 'react-native'
import { CalendarDays, Check } from 'lucide-react-native'

export default function TaxPeriodSelection({
  documentSubtype,
  activeTaxPeriods,
  selectedTaxPeriod,
  onSelect,
  onNext,
  loading,
}: {
  documentSubtype: string | null
  activeTaxPeriods: { id: number; start_date: string; end_date: string }[]
  selectedTaxPeriod: number | null
  onSelect: (id: number) => void
  onNext: () => void
  loading: boolean
}) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Select tax period for document type: <Text style={styles.highlight}>{documentSubtype}</Text>
      </Text>

      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#6366F1" />
          <Text style={styles.loaderText}>Loading tax periods...</Text>
        </View>
      ) : (
        <FlatList
          data={activeTaxPeriods}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => onSelect(item.id)}
              style={[
                styles.periodItem,
                selectedTaxPeriod === item.id && styles.periodItemSelected,
              ]}
            >
              <CalendarDays
                color={selectedTaxPeriod === item.id ? '#fff' : '#6B7280'}
                size={20}
              />
              <View style={styles.periodTextContainer}>
                <Text
                  style={[
                    styles.periodText,
                    selectedTaxPeriod === item.id && styles.periodTextSelected,
                  ]}
                >
                  {item.start_date} → {item.end_date}
                </Text>
              </View>
              {selectedTaxPeriod === item.id && (
                <View style={styles.checkIcon}>
                  <Check size={16} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          )}
          contentContainerStyle={styles.periodList}
        />
      )}

      <TouchableOpacity
        style={[
          styles.nextButton,
          !selectedTaxPeriod && styles.nextButtonDisabled,
        ]}
        onPress={onNext}
        disabled={!selectedTaxPeriod}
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
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
    color: '#1F2937',
  },
  highlight: {
    color: '#4F46E5',
  },
  loaderContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  loaderText: {
    marginTop: 10,
    color: '#6B7280',
  },
  periodList: {
    paddingBottom: 20,
  },
  periodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    marginBottom: 10,
    backgroundColor: '#F9FAFB',
  },
  periodItemSelected: {
    backgroundColor: '#4F46E5',
    borderColor: '#4F46E5',
  },
  periodTextContainer: {
    flex: 1,
    marginLeft: 10,
  },
  periodText: {
    fontSize: 15,
    color: '#374151',
  },
  periodTextSelected: {
    color: '#fff',
  },
  checkIcon: {
    backgroundColor: '#10B981',
    padding: 4,
    borderRadius: 999,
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
})
