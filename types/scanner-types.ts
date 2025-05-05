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
  