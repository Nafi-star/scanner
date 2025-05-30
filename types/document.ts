export type DocumentType = "purchase" | "sale"

export type ScannedDocument = {
  imageUri: string
  recognizedText?: string
}

export type SavedDocument = {
  id: string
  title: string
  date: string
  thumbnail?: string
  path?: string
  isPdf?: boolean
  documentType?: DocumentType
  pages?: number
}
export type User = {
  id: number;
  name: string;
};