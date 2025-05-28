import React from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { Check } from 'lucide-react-native'

export default function StepIndicator({ currentStep, totalSteps }: { currentStep: number, totalSteps: number }) {
  const steps = Array.from({ length: totalSteps }, (_, i) => i + 1)

  return (
    <View style={styles.stepIndicator}>
      {steps.map((step, index) => (
        <React.Fragment key={step}>
          <View
            style={[
              styles.stepDot,
              currentStep > step
                ? styles.stepCompleted
                : currentStep === step
                ? styles.stepActive
                : styles.stepInactive,
            ]}
          >
            {currentStep > step ? (
              <Check size={14} color="#fff" />
            ) : (
              <Text style={styles.stepNumber}>{step}</Text>
            )}
          </View>
          {index < steps.length - 1 && (
            <View
              style={[
                styles.stepLine,
                currentStep > step && styles.stepLineActive,
              ]}
            />
          )}
        </React.Fragment>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  stepIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 16,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#E5E7EB',
  },
  stepNumber: {
    fontSize: 12,
    color: '#374151',
    fontWeight: 'bold',
  },
  stepActive: {
    backgroundColor: '#6366F1',
  },
  stepCompleted: {
    backgroundColor: '#10B981',
  },
  stepInactive: {
    backgroundColor: '#D1D5DB',
  },
  stepLine: {
    height: 2,
    width: 30,
    backgroundColor: '#D1D5DB',
    marginHorizontal: 4,
  },
  stepLineActive: {
    backgroundColor: '#6366F1',
  },
})
