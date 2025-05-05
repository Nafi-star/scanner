import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView } from "react-native"
import { FileText } from "lucide-react-native"

interface DocumentTypeSelectionProps {
  transactionType: "Purchase" | "Sale"
  setTransactionType: (type: "Purchase" | "Sale") => void
  handleSelectDocumentType: (type: string) => void
  animateButtonPress: () => void
}

export default function DocumentTypeSelection({
  transactionType,
  setTransactionType,
  handleSelectDocumentType,
  animateButtonPress,
}: DocumentTypeSelectionProps) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Select Document Type</Text>

        {/* Transaction Type Selection */}
        <View style={styles.radioContainer}>
          <TouchableOpacity
            style={[styles.radioOption, transactionType === "Purchase" && styles.radioSelected]}
            onPress={() => setTransactionType("Purchase")}
          >
            <View style={[styles.radioButton, transactionType === "Purchase" && styles.radioButtonSelected]}>
              {transactionType === "Purchase" && <View style={styles.radioButtonInner} />}
            </View>
            <Text style={styles.radioText}>Purchase</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.radioOption, transactionType === "Sale" && styles.radioSelected]}
            onPress={() => setTransactionType("Sale")}
          >
            <View style={[styles.radioButton, transactionType === "Sale" && styles.radioButtonSelected]}>
              {transactionType === "Sale" && <View style={styles.radioButtonInner} />}
            </View>
            <Text style={styles.radioText}>Sale</Text>
          </TouchableOpacity>
        </View>

        {/* Document Type Selection */}
        <View style={styles.documentTypesContainer}>
          {["Invoice", "Bill", "Other"].map((type) => (
            <TouchableOpacity
              key={`${transactionType}-${type}`}
              style={styles.documentTypeButton}
              onPress={() => {
                animateButtonPress()
                handleSelectDocumentType(`${transactionType} - ${type}`)
              }}
            >
              <FileText color="#333" width={20} height={20} style={styles.buttonIcon} />
              <Text style={styles.documentTypeText}>{type}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "600",
    marginBottom: 10,
    textAlign: "center",
  },
  // Radio button styles
  radioContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginVertical: 20,
  },
  radioOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginHorizontal: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#ddd",
  },
  radioSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
  },
  radioButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#999",
    marginRight: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  radioButtonSelected: {
    borderColor: "#007AFF",
  },
  radioButtonInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#007AFF",
  },
  radioText: {
    fontSize: 16,
    fontWeight: "500",
  },
  // Document type selection styles
  documentTypesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 10,
  },
  documentTypeButton: {
    backgroundColor: "#f0f0f0",
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    margin: 6,
    minWidth: 100,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#ddd",
    flexDirection: "row",
    justifyContent: "center",
  },
  documentTypeText: {
    color: "#333",
    fontSize: 16,
    fontWeight: "500",
  },
  buttonIcon: {
    marginRight: 8,
  },
})
