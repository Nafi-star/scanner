// Define the document data structure
export interface DocumentData {
  vendor: {
    name: string
    tin: string
    address: string
    phoneNumber: string
  }
  type: string
  details: {
    amount: number
    vat: number
    reff: string
    mrc: string
    status: string
    mode: string
    ext: number
  }
  extra_items: Array<{
    description: string
    quantity: number
    unit_price: number
    total_price: number
    tax: number
    tt: number
    vd: number
  }>
  documents: Array<{
    name: string
    url: string
    description: string
    document_type: string
  }>
}

// Simple document type
export interface ScannedDocument {
  id: string
  imageUri: string
  extractedText: string
  showInfo?: boolean
  expandedText?: boolean
  parsedData?: DocumentData
}

// Add the DocumentCategory type to include "other" documents
export type DocumentCategory = "purchase" | "sale" | "other"

// Add the OtherDocumentType enum
export enum OtherDocumentType {
  CREDIT_CARRIED_FORWARD = "Credit Carried Forward",
  TAX_CERTIFICATE = "Tax Certificate",
  FINANCIAL_STATEMENT = "Financial Statement",
  BANK_STATEMENT = "Bank Statement",
  RECEIPT = "Receipt",
  OTHER = "Other",
}

// Add the DocumentMetadata interface
export interface DocumentMetadata {
  name: string
  tax_period?: number
  file_url?: string
  documentType: DocumentCategory
  documentSubtype: string
  companyId?: number
  companyName?: string
}
