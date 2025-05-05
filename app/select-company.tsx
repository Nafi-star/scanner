"use client"

import { useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  SafeAreaView,
  StatusBar,
  Dimensions,
} from "react-native"
import { useRouter } from "expo-router"
import { ArrowLeft, Check, Plus } from "lucide-react-native"

const { width, height } = Dimensions.get("window")

// Sample company data
const COMPANIES = [
  { id: "1", name: "ABC Corporation", logo: "https://via.placeholder.com/100/0066cc/FFFFFF?text=ABC" },
  { id: "2", name: "XYZ Enterprises", logo: "https://via.placeholder.com/100/cc0000/FFFFFF?text=XYZ" },
  { id: "3", name: "Global Solutions", logo: "https://via.placeholder.com/100/00cc66/FFFFFF?text=GS" },
  { id: "4", name: "Tech Innovations", logo: "https://via.placeholder.com/100/cc6600/FFFFFF?text=TI" },
]

export default function SelectCompanyScreen() {
  const router = useRouter()
  const [selectedCompany, setSelectedCompany] = useState<string | null>(null)

  const handleContinue = () => {
    if (selectedCompany) {
      router.push("/(tabs)")
    }
  }

  const renderCompanyItem = ({ item }: { item: (typeof COMPANIES)[0] }) => (
    <TouchableOpacity
      style={[styles.companyItem, selectedCompany === item.id && styles.companyItemSelected]}
      onPress={() => setSelectedCompany(item.id)}
      activeOpacity={0.7}
    >
      <Image source={{ uri: item.logo }} style={styles.companyLogo} />
      <Text style={styles.companyName}>{item.name}</Text>
      {selectedCompany === item.id && (
        <View style={styles.checkmark}>
          <Check size={width * 0.04} color="#fff" />
        </View>
      )}
    </TouchableOpacity>
  )

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={width * 0.06} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Company</Text>
        <View style={{ width: width * 0.06 }} />
      </View>

      <View style={styles.content}>
        <Text style={styles.subtitle}>Select a company to scan documents for</Text>

        <FlatList
          data={COMPANIES}
          renderItem={renderCompanyItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.companiesList}
          showsVerticalScrollIndicator={false}
        />

        <TouchableOpacity style={styles.addCompanyButton} activeOpacity={0.7}>
          <Plus size={width * 0.05} color="#007AFF" />
          <Text style={styles.addCompanyText}>Add New Company</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.continueButton, !selectedCompany && styles.continueButtonDisabled]}
          onPress={handleContinue}
          disabled={!selectedCompany}
          activeOpacity={0.8}
        >
          <Text style={styles.continueButtonText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: width * 0.05,
    paddingTop: height * 0.02,
    paddingBottom: height * 0.02,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  backButton: {
    padding: width * 0.02,
  },
  headerTitle: {
    fontSize: width * 0.05,
    fontWeight: "600",
    color: "#333",
  },
  content: {
    flex: 1,
    padding: width * 0.05,
  },
  subtitle: {
    fontSize: width * 0.04,
    color: "#666",
    marginBottom: height * 0.02,
    textAlign: "center",
  },
  companiesList: {
    paddingVertical: height * 0.01,
  },
  companyItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: width * 0.04,
    backgroundColor: "#f9f9f9",
    borderRadius: width * 0.03,
    marginBottom: height * 0.015,
    borderWidth: 1,
    borderColor: "#eee",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  companyItemSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.05)",
  },
  companyLogo: {
    width: width * 0.12,
    height: width * 0.12,
    borderRadius: width * 0.06,
    marginRight: width * 0.04,
  },
  companyName: {
    fontSize: width * 0.04,
    fontWeight: "500",
    flex: 1,
    color: "#333",
  },
  checkmark: {
    width: width * 0.06,
    height: width * 0.06,
    borderRadius: width * 0.03,
    backgroundColor: "#007AFF",
    justifyContent: "center",
    alignItems: "center",
  },
  addCompanyButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: height * 0.02,
    marginTop: height * 0.01,
    marginBottom: height * 0.02,
  },
  addCompanyText: {
    color: "#007AFF",
    fontSize: width * 0.04,
    fontWeight: "500",
    marginLeft: width * 0.02,
  },
  footer: {
    padding: width * 0.05,
    paddingBottom: height * 0.05,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#fff",
  },
  continueButton: {
    backgroundColor: "#007AFF",
    paddingVertical: height * 0.02,
    borderRadius: width * 0.03,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  continueButtonDisabled: {
    backgroundColor: "#ccc",
  },
  continueButtonText: {
    color: "#fff",
    fontSize: width * 0.045,
    fontWeight: "600",
  },
})
