import React from "react"
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from "react-native"
import { FileText, Copy, AlertCircle, Maximize2, Minimize2 } from "lucide-react-native"
import type { ScannedDocument } from "@/types/scanner-types"
import { Platform } from "react-native"


interface ExtractedTextPanelProps {
  item: ScannedDocument
  formatExtractedText: (text: string) => string[] | null
  copyToClipboard: (text: string) => void
  toggleExpandedText: (id: string) => void
  viewParsedData: (data: any) => void
}

 function ExtractedTextPanel({
  item,
  formatExtractedText,
  copyToClipboard,
  toggleExpandedText,
  viewParsedData,
}: ExtractedTextPanelProps) {
  return (
    <View style={styles.extractedTextPanel}>
      <View style={styles.extractedTextHeader}>
        <FileText color="#007AFF" width={18} height={18} style={{ marginRight: 8 }} />
        <Text style={styles.extractedTextTitle}>Extracted Text</Text>

        {/* Copy button */}
        {formatExtractedText(item.extractedText) && (
          <View style={styles.textActions}>
            <TouchableOpacity style={styles.copyButton} onPress={() => copyToClipboard(item.extractedText)}>
              <Copy color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
              <Text style={styles.copyButtonText}>Copy</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.expandButton} onPress={() => toggleExpandedText(item.id)}>
              {item.expandedText ? (
                <Minimize2 color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
              ) : (
                <Maximize2 color="#007AFF" width={14} height={14} style={{ marginRight: 4 }} />
              )}
              <Text style={styles.copyButtonText}>{item.expandedText ? "Collapse" : "Expand"}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {formatExtractedText(item.extractedText) ? (
        <View style={styles.extractedTextContent}>
          <ScrollView style={[styles.extractedTextScroll, item.expandedText && styles.expandedTextScroll]}>
            {formatExtractedText(item.extractedText)?.map((paragraph, i) => (
              <View key={i} style={styles.textParagraph}>
                <Text style={styles.extractedText}>{paragraph}</Text>
                {i < (formatExtractedText(item.extractedText)?.length || 0) - 1 && (
                  <View style={styles.paragraphDivider} />
                )}
              </View>
            ))}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.noTextContainer}>
          <View style={styles.noTextIconContainer}>
            <AlertCircle color="#FF9500" width={24} height={24} />
          </View>
          <Text style={styles.noTextMessage}>
            {item.extractedText.startsWith("Error") || item.extractedText.startsWith("OCR Error")
              ? item.extractedText
              : "No text could be detected in this document. Try rescanning with better lighting or a clearer image."}
          </Text>
        </View>
      )}

      {/* Parsed Data Section */}
      {item.parsedData && (
        <View style={styles.parsedDataSection}>
          <View style={styles.parsedDataHeader}>
            <FileText color="#4CAF50" width={18} height={18} style={{ marginRight: 8 }} />
            <Text style={styles.parsedDataTitle}>Parsed Document Data</Text>

            {/* <TouchableOpacity style={styles.viewJsonButton} onPress={() => viewParsedData(item.parsedData!)}>
              <Text style={styles.viewJsonText}>View JSON</Text>
            </TouchableOpacity> */}
          </View>

          <View style={styles.parsedDataContent}>
            {/* Vendor Info */}
            <View style={styles.dataSection}>
              <Text style={styles.dataSectionTitle}>Business Owner</Text>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Name:</Text>
                <Text style={styles.dataValue}>{item.parsedData.vendor.name}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>TIN:</Text>
                <Text style={styles.dataValue}>{item.parsedData.vendor.tin}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Address:</Text>
                <Text style={styles.dataValue}>{item.parsedData.vendor.address}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Phone:</Text>
                <Text style={styles.dataValue}>{item.parsedData.vendor.phoneNumber}</Text>
              </View>
            </View>

            {/* Transaction Details */}
            {/* <View style={styles.dataSection}>
              <Text style={styles.dataSectionTitle}>Transaction Details</Text>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Type:</Text>
                <Text style={styles.dataValue}>{item.parsedData.type}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Amount:</Text>
                <Text style={styles.dataValue}>{item.parsedData.details.amount.toFixed(2)} ETB</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>VAT:</Text>
                <Text style={styles.dataValue}>{item.parsedData.details.vat.toFixed(2)} ETB</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Reference:</Text>
                <Text style={styles.dataValue}>{item.parsedData.details.reff}</Text>
              </View>
              <View style={styles.dataRow}>
                <Text style={styles.dataLabel}>Payment Mode:</Text>
                <Text style={styles.dataValue}>{item.parsedData.details.mode}</Text>
              </View>
            </View> */}

            {/* Items */}
            {/* {item.parsedData.extra_items.length > 0 && (
              <View style={styles.dataSection}>
                <Text style={styles.dataSectionTitle}>Items</Text>
                {item.parsedData.extra_items.map((itemData, idx) => (
                  <View key={idx} style={styles.itemCard}>
                    <Text style={styles.itemTitle}>{itemData.description}</Text>
                    <View style={styles.itemDetails}>
                      <Text style={styles.itemDetail}>Qty: {itemData.quantity}</Text>
                      <Text style={styles.itemDetail}>Unit: {itemData.unit_price.toFixed(2)} ETB</Text>
                      <Text style={styles.itemDetail}>Total: {itemData.total_price.toFixed(2)} ETB</Text>
                    </View>
                  </View>
                ))}
              </View>
            )} */}
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  // Enhanced extracted text panel styles
  extractedTextPanel: {
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#eee",
    paddingBottom: 15,
  },
  extractedTextHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    backgroundColor: "#f9f9f9",
  },
  extractedTextTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  textActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  copyButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  expandButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0, 122, 255, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  copyButtonText: {
    fontSize: 12,
    color: "#007AFF",
    fontWeight: "500",
  },
  extractedTextContent: {
    padding: 15,
    backgroundColor: "#fff",
    borderRadius: 8,
  },
  extractedTextScroll: {
    maxHeight: 200, // Default height
  },
  expandedTextScroll: {
    maxHeight: 400, // Expanded height
  },
  textParagraph: {
    marginBottom: 8,
  },
  extractedText: {
    fontSize: 15,
    color: "#333",
    lineHeight: 22,
    fontFamily: Platform.OS === "ios" ? "System" : "Roboto",
  },
  paragraphDivider: {
    height: 1,
    backgroundColor: "#f0f0f0",
    marginVertical: 8,
  },
  noTextContainer: {
    padding: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  noTextIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(255, 149, 0, 0.1)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  noTextMessage: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
  },
  // Parsed data section styles
  parsedDataSection: {
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  parsedDataHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    backgroundColor: "#f9f9f9",
  },
  parsedDataTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    flex: 1,
  },
  viewJsonButton: {
    backgroundColor: "rgba(76, 175, 80, 0.1)",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  viewJsonText: {
    fontSize: 12,
    color: "#4CAF50",
    fontWeight: "500",
  },
  parsedDataContent: {
    padding: 15,
  },
  dataSection: {
    marginBottom: 15,
    backgroundColor: "#f9f9f9",
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: "#eee",
  },
  dataSectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    color: "#333",
  },
  dataRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  dataLabel: {
    fontSize: 14,
    color: "#666",
    width: 80,
    fontWeight: "500",
  },
  dataValue: {
    fontSize: 14,
    color: "#333",
    flex: 1,
  },
  itemCard: {
    backgroundColor: "#fff",
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#eee",
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 5,
  },
  itemDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  itemDetail: {
    fontSize: 12,
    color: "#666",
  },
})
export default ExtractedTextPanel
