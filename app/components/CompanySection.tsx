import { View, TouchableOpacity, Text, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"

interface CompanySectionProps {
  title: string
  companyId: number
  documentCount: number
  sentCount: number
  isCollapsed: boolean
  onToggleCollapse: (companyId: number) => void
  onCompanyMenu: (companyId: number, companyName: string) => void
}

export default function CompanySection({
  title,
  companyId,
  documentCount,
  sentCount,
  isCollapsed,
  onToggleCollapse,
  onCompanyMenu,
}: CompanySectionProps) {
  return (
    <View style={styles.companySectionHeader}>
      <TouchableOpacity
        style={styles.companyHeaderContent}
        onPress={() => onToggleCollapse(companyId)}
        activeOpacity={0.7}
      >
        <View style={styles.companyHeaderLeft}>
          <Ionicons name="business-outline" size={20} color="#007AFF" style={styles.companyIcon} />
          <Text style={styles.companySectionHeaderText}>{title}</Text>
        </View>
        <View style={styles.companyHeaderRight}>
          <Text style={styles.companyDocumentCount}>
            {documentCount}/{sentCount} sent
          </Text>
          <Ionicons
            name={isCollapsed ? "chevron-forward" : "chevron-down"}
            size={20}
            color="#666"
            style={styles.collapseIcon}
          />
        </View>
      </TouchableOpacity>

      {/* Company Menu Button */}
      <TouchableOpacity
        style={styles.companyMenuButton}
        onPress={() => onCompanyMenu(companyId, title)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Ionicons name="ellipsis-vertical" size={18} color="#666" />
      </TouchableOpacity>

      <View style={styles.companySectionDivider} />
    </View>
  )
}

const styles = StyleSheet.create({
  companySectionHeader: {
    paddingTop: 20,
    paddingBottom: 12,
    backgroundColor: "#f8f9fa",
    position: "relative",
  },
  companyHeaderContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingRight: 50, // Make space for menu button
    marginBottom: 8,
  },
  companyHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  companyIcon: {
    marginRight: 8,
  },
  companySectionHeaderText: {
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    color: "#333",
    flex: 1,
  },
  companyHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  companyDocumentCount: {
    fontSize: 12,
    color: "#666",
    fontWeight: "500",
  },
  collapseIcon: {
    paddingLeft: 4,
  },
  companyMenuButton: {
    position: "absolute",
    top: 20,
    right: 16,
    padding: 8,
    borderRadius: 20,
  },
  companySectionDivider: {
    height: 1,
    backgroundColor: "#e0e0e0",
    marginHorizontal: 16,
  },
})
