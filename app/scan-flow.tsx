"use client"

import { useState } from "react"
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
  StatusBar,
  Dimensions,
  ActivityIndicator,
} from "react-native"
import { useRouter } from "expo-router"
import { ArrowLeft, Check, FileText, Camera } from "lucide-react-native"

import { useSelector, useDispatch } from "react-redux"
import type { RootState, AppDispatch } from "@/store/store"
import { fetchCompanies, selectCompany } from "@/store/slices/bussiness"
import { useEffect } from "react"

const { width, height } = Dimensions.get("window")

// Document types
const DOCUMENT_TYPES = {
  purchase: ["Invoice", "Bill", "General", "WH1", "WH2"],
  sale: ["Invoice", "Bill", "General", "GV1", "GV2"],
}

export default function ScanFlowScreen() {
  const router = useRouter()
  const [step, setStep] = useState<"company" | "document">("company")
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null)
  const [transactionType, setTransactionType] = useState<"purchase" | "sale">("purchase")
  const [documentSubtype, setDocumentSubtype] = useState<string | null>(null)

  const dispatch = useDispatch<AppDispatch>()
  const { companies, loading: loadingCompanies, selectedCompany } = useSelector((state: RootState) => state.business)

  useEffect(() => {
    if (step === "company" && companies.length === 0) {
      dispatch(fetchCompanies())
    }
  }, [step, companies.length, dispatch])

  // Set the selected company ID from Redux if available
  useEffect(() => {
    if (selectedCompany) {
      setSelectedCompanyId(selectedCompany.id.toString())
    }
  }, [selectedCompany])

  const handleCompanySelect = (companyId: number) => {
    dispatch(selectCompany(companyId))
    setSelectedCompanyId(companyId.toString())
  }

  const handleDocumentTypeSelect = (type: string) => {
    setDocumentSubtype(type)
  }

  const handleNext = () => {
    if (step === "company" && selectedCompanyId) {
      setStep("document")
    } else if (step === "document" && documentSubtype) {
      // Navigate to scan screen with params
      router.push({
        pathname: "/(tabs)/scan",
        params: {
          companyId: selectedCompanyId,
          transactionType,
          documentSubtype,
        },
      })
    }
  }

  if (step === "company") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />

        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <ArrowLeft size={width * 0.06} color="#333" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Select Business</Text>
          <View style={{ width: width * 0.06 }} />
        </View>

        <View style={styles.content}>
          <Text style={styles.subtitle}>Select a business to scan documents for</Text>

          {loadingCompanies ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#007AFF" />
              <Text style={styles.loadingText}>Loading businesses...</Text>
            </View>
          ) : companies.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>No businesses found</Text>
              <Text style={styles.emptySubtext}>Please add a business first</Text>
              <TouchableOpacity style={styles.addCompanyButton} onPress={() => router.push("/add-company")}>
                <Text style={styles.addCompanyButtonText}>Add Business</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={companies}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.companyItem,
                    selectedCompanyId?.toString() === item.id.toString() && styles.companyItemSelected,
                  ]}
                  onPress={() => handleCompanySelect(item.id)}
                  activeOpacity={0.7}
                >
                  <View style={styles.companyLogoContainer}>
                    <Text style={styles.companyInitials}>{item.name.substring(0, 2).toUpperCase()}</Text>
                  </View>
                  <View style={styles.companyDetails}>
                    <Text style={styles.companyName}>{item.name}</Text>
                    {item.tin && <Text style={styles.companyTin}>TIN: {item.tin}</Text>}
                  </View>
                  {selectedCompanyId?.toString() === item.id.toString() && (
                    <View style={styles.checkmark}>
                      <Check size={width * 0.04} color="#fff" />
                    </View>
                  )}
                </TouchableOpacity>
              )}
              keyExtractor={(item) => item.id.toString()}
              contentContainerStyle={styles.companiesList}
              showsVerticalScrollIndicator={false}
            />
          )}
        </View>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.nextButton, !selectedCompanyId && styles.nextButtonDisabled]}
            onPress={handleNext}
            disabled={!selectedCompanyId}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => setStep("company")} style={styles.backButton}>
          <ArrowLeft size={width * 0.06} color="#333" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Document Type</Text>
        <View style={{ width: width * 0.06 }} />
      </View>

      <View style={styles.content}>
        <Text style={styles.subtitle}>Select document type</Text>

        {/* Transaction Type Selection */}
        <View style={styles.radioContainer}>
          <TouchableOpacity
            style={[styles.radioOption, transactionType === "purchase" && styles.radioSelected]}
            onPress={() => setTransactionType("purchase")}
          >
            <View style={[styles.radioButton, transactionType === "purchase" && styles.radioButtonSelected]}>
              {transactionType === "purchase" && <View style={styles.radioButtonInner} />}
            </View>
            <Text style={styles.radioText}>Purchase</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.radioOption, transactionType === "sale" && styles.radioSelected]}
            onPress={() => setTransactionType("sale")}
          >
            <View style={[styles.radioButton, transactionType === "sale" && styles.radioButtonSelected]}>
              {transactionType === "sale" && <View style={styles.radioButtonInner} />}
            </View>
            <Text style={styles.radioText}>Sale</Text>
          </TouchableOpacity>
        </View>

        {/* Document Subtypes */}
        <View style={styles.subtypeContainer}>
          {DOCUMENT_TYPES[transactionType].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.subtypeButton, documentSubtype === type && styles.subtypeButtonSelected]}
              onPress={() => handleDocumentTypeSelect(type)}
            >
              <FileText size={24} color={documentSubtype === type ? "#007AFF" : "#666"} style={styles.subtypeIcon} />
              <Text style={[styles.subtypeText, documentSubtype === type && styles.subtypeTextSelected]}>{type}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.nextButton, !documentSubtype ? styles.nextButtonDisabled : {}]}
          onPress={handleNext}
          disabled={!documentSubtype}
        >
          <Text style={styles.nextButtonText}>Start Scanning</Text>
          <Camera size={20} color="#fff" style={{ marginLeft: 8 }} />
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
  companyLogoContainer: {
    width: width * 0.12,
    height: width * 0.12,
    borderRadius: width * 0.06,
    backgroundColor: "#007AFF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: width * 0.04,
  },
  companyInitials: {
    color: "#fff",
    fontSize: width * 0.05,
    fontWeight: "bold",
  },
  companyDetails: {
    flex: 1,
  },
  companyName: {
    fontSize: width * 0.04,
    fontWeight: "500",
    color: "#333",
  },
  companyTin: {
    fontSize: width * 0.035,
    color: "#666",
    marginTop: 4,
  },
  checkmark: {
    width: width * 0.06,
    height: width * 0.06,
    borderRadius: width * 0.03,
    backgroundColor: "#007AFF",
    justifyContent: "center",
    alignItems: "center",
  },
  footer: {
    padding: width * 0.05,
    paddingBottom: height * 0.05,
    borderTopWidth: 1,
    borderTopColor: "#eee",
    backgroundColor: "#fff",
  },
  nextButton: {
    backgroundColor: "#007AFF",
    paddingVertical: height * 0.02,
    borderRadius: width * 0.03,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    flexDirection: "row",
    justifyContent: "center",
  },
  nextButtonDisabled: {
    backgroundColor: "#ccc",
  },
  nextButtonText: {
    color: "#fff",
    fontSize: width * 0.045,
    fontWeight: "600",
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
  // Document subtype styles
  subtypeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 20,
  },
  subtypeButton: {
    width: "48%",
    backgroundColor: "#f9f9f9",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#eee",
  },
  subtypeButtonSelected: {
    borderColor: "#007AFF",
    backgroundColor: "rgba(0, 122, 255, 0.05)",
  },
  subtypeIcon: {
    marginBottom: 8,
  },
  subtypeText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#666",
  },
  subtypeTextSelected: {
    color: "#007AFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: "#666",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#333",
  },
  emptySubtext: {
    marginTop: 8,
    fontSize: 14,
    color: "#666",
    textAlign: "center",
  },
  addCompanyButton: {
    marginTop: 20,
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
  },
  addCompanyButtonText: {
    color: "#fff",
    fontWeight: "600",
  },
})
