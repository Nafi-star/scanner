"use client"

import React from "react"
import { View, Text, StyleSheet, Image } from "react-native"
import { FileText, ShoppingCart } from "lucide-react-native"

type DocumentItemProps = {
  title: string
  date: string
  thumbnail?: string
  isPdf?: boolean
  documentType?: "purchase" | "sale"
}

export default function DocumentItem({ title, date, thumbnail, isPdf, documentType }: DocumentItemProps) {
  return (
    <View style={styles.documentCard}>
      {thumbnail ? (
        <Image source={{ uri: thumbnail }} style={styles.thumbnail} />
      ) : (
        <View style={styles.thumbnailPlaceholder}>
          <FileText size={24} color="#999" />
        </View>
      )}
      
      <View style={styles.documentInfo}>
        <Text style={styles.documentTitle}>{title}</Text>
        <Text style={styles.documentDate}>{date}</Text>
        
        <View style={styles.badgeContainer}>
          {isPdf && (
            <View style={styles.pdfBadge}>
              <Text style={styles.pdfBadgeText}>PDF</Text>
            </View>
          )}
          
          {documentType && (
            <View style={[
              styles.typeBadge, 
              documentType === "purchase" ? styles.purchaseBadge : styles.saleBadge
            ]}>
              {documentType === "purchase" ? (
                <ShoppingCart size={10} color="#fff" style={styles.badgeIcon} />
              ) : (
                <FileText size={10} color="#fff" style={styles.badgeIcon} />
              )}
              <Text style={styles.typeBadgeText}>
                {documentType === "purchase" ? "Purchase" : "Sale"}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  documentCard: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  thumbnail: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: 12,
  },
  thumbnailPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 8,
    marginRight: 12,
    backgroundColor: "#f5f5f5",
    justifyContent: "center",
    alignItems: "center",
  },
  documentInfo: {
    flex: 1,
  },
  documentTitle: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 4,
  },
  documentDate: {
    fontSize: 14,
    color: "#666",
    fontFamily: "Inter_400Regular",
  },
  badgeContainer: {
    flexDirection: "row",
    marginTop: 4,
    gap: 8,
  },
  pdfBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#007AFF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-start",
  },
  pdfBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-start",
  },
  purchaseBadge: {
    backgroundColor: "#007AFF",
  },
  saleBadge: {
    backgroundColor: "#34C759",
  },
  typeBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
  },
  badgeIcon: {
    marginRight: 4,
  },
})
