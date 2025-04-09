"use client"

import { View, Text, StyleSheet, TouchableOpacity } from "react-native"
import { useRouter } from "expo-router"
import { FileText, ShoppingCart } from "lucide-react-native"

export default function DocumentTypeScreen() {
  const router = useRouter()

  const selectDocumentType = (type: "purchase" | "sale") => {
    router.push({
      pathname: "/(tabs)/scan",
      params: { documentType: type },
    })
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Select Document Type</Text>
      <Text style={styles.subtitle}>Choose the type of document you want to scan</Text>

      <View style={styles.optionsContainer}>
        <TouchableOpacity style={styles.optionCard} onPress={() => selectDocumentType("purchase")} activeOpacity={0.7}>
          <View style={[styles.iconContainer, { backgroundColor: "#007AFF" }]}>
            <ShoppingCart size={32} color="#fff" />
          </View>
          <Text style={styles.optionTitle}>Purchase Document</Text>
          <Text style={styles.optionDescription}>Invoices, receipts, purchase orders</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.optionCard} onPress={() => selectDocumentType("sale")} activeOpacity={0.7}>
          <View style={[styles.iconContainer, { backgroundColor: "#34C759" }]}>
            <FileText size={32} color="#fff" />
          </View>
          <Text style={styles.optionTitle}>Sale Document</Text>
          <Text style={styles.optionDescription}>Sales invoices, contracts, quotes</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.cancelButton} onPress={() => router.back()} activeOpacity={0.7}>
        <Text style={styles.cancelText}>Cancel</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    marginTop: 60,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 40,
    fontFamily: "Inter_400Regular",
  },
  optionsContainer: {
    gap: 20,
  },
  optionCard: {
    backgroundColor: "#f5f5f5",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  optionTitle: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
  },
  optionDescription: {
    fontSize: 14,
    color: "#666",
    fontFamily: "Inter_400Regular",
  },
  cancelButton: {
    marginTop: 40,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ddd",
    alignItems: "center",
  },
  cancelText: {
    fontSize: 16,
    color: "#666",
    fontFamily: "Inter_600SemiBold",
  },
})
