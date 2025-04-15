import { createSlice, createAsyncThunk } from "@reduxjs/toolkit"
import axios, { type AxiosError } from "axios"
import { BASE_URL } from "../../constants/config"

interface Vendor {
  name: string
  tin: string
  address: string
  phoneNumber: string
}

interface DocumentDetail {
  amount: number
  vat: number
  reff: string
  mrc: string
  status: string
  mode: string
  ext: number
}

interface ExtraItem {
  description: string
  quantity: number
  unit_price: number
  total_price: number
  tax: number
  tt: number
  vd: number
}

interface DocumentFile {
  name: string
  url: string
  description: string
  document_type: string
}

export interface DocumentPayload {
  vendor: Vendor
  type: string
  details: DocumentDetail
  extra_items: ExtraItem[]
  documents: DocumentFile[]
}

// New interface for the simplified document upload
export interface SimpleDocumentPayload {
  name: string
  files: {
    url: string
    type: string
  }[]
  transaction_type: string
  user_id: number
}

// Update the state to include uploadedFileUrl
export interface DocumentState {
  loading: boolean
  error: string | null
  success: boolean
  lastSavedDocument: DocumentPayload | null
  uploadedFileUrl: string | null
}

const initialState: DocumentState = {
  loading: false,
  error: null,
  success: false,
  lastSavedDocument: null,
  uploadedFileUrl: null,
}

// Add a new action to upload a file and get the URL
export const uploadFile = createAsyncThunk("document/uploadFile", async (filePath: string, thunkAPI) => {
  try {
    // Get the state to access the auth token
    const state = thunkAPI.getState() as { auth: { token: string | null } }
    const token = state.auth.token

    if (!token) {
      return thunkAPI.rejectWithValue("No authentication token available")
    }

    // Create a FormData object to send the file
    const formData = new FormData()

    // Get the file name from the path
    const fileName = filePath.split("/").pop() || "document.pdf"

    // Append the file to the FormData
    formData.append("files", {
      uri: filePath,
      name: fileName,
      type: "application/pdf",
    } as any)

    // Upload the file to the server
    const uploadResponse = await fetch(`${BASE_URL}/storage/upload/`, {
      method: "POST",
      body: formData,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "multipart/form-data",
      },
    })

    if (!uploadResponse.ok) {
      throw new Error("File upload failed")
    }

    const result = await uploadResponse.json()

    // Get the file URL from the response
    const fileUrl = result.uploadedFiles?.[0]?.url || result.uploadedFiles?.[0]?.fileName

    if (!fileUrl) {
      throw new Error("File upload response does not contain a URL")
    }

    // Return the file URL
    return fileUrl
  } catch (error: unknown) {
    const axiosError = error as AxiosError
    return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to upload file.")
  }
})

// New thunk for the simplified document upload
export const saveSimpleDocument = createAsyncThunk(
  "document/saveSimpleDocument",
  async (payload: { filePath: string; documentType: string; name?: string; userId?: number }, thunkAPI) => {
    try {
      // Get the state to access the auth token
      const state = thunkAPI.getState() as { auth: { token: string | null; user: any } }
      const token = state.auth.token
      const user = state.auth.user

      if (!token) {
        return thunkAPI.rejectWithValue("No authentication token available")
      }

      // First upload the file
      const fileUrl = await thunkAPI.dispatch(uploadFile(payload.filePath)).unwrap()

      // Create the document payload
      const documentPayload: SimpleDocumentPayload = {
        name: payload.name || "Scanned Document",
        files: [
          {
            url: fileUrl,
            type: payload.documentType || "Receipt",
          },
        ],
        transaction_type: payload.documentType.includes("sale") ? "Sales" : "Purchase",
        user_id: payload.userId || user?.id || 1,
      }

      // Send the document to the server
      const response = await axios.post(`${BASE_URL}/documents/simple`, documentPayload, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      })

      return { response: response.data, fileUrl }
    } catch (error: unknown) {
      const axiosError = error as AxiosError
      return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to save document.")
    }
  },
)

// Update the saveDocument thunk to include the authentication token
export const saveDocument = createAsyncThunk(
  "document/saveDocument",
  async (documentData: DocumentPayload, thunkAPI) => {
    try {
      // Get the state to access the auth token
      const state = thunkAPI.getState() as { auth: { token: string | null } }
      const token = state.auth.token

      if (!token) {
        return thunkAPI.rejectWithValue("No authentication token available")
      }

      const response = await axios.post(`${BASE_URL}/documents/`, documentData, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      })
      return response.data
    } catch (error: unknown) {
      const axiosError = error as AxiosError
      return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to save document.")
    }
  },
)

const documentSlice = createSlice({
  name: "document",
  initialState,
  reducers: {
    clearDocumentState: (state) => {
      state.loading = false
      state.error = null
      state.success = false
      state.uploadedFileUrl = null
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(saveDocument.pending, (state) => {
        state.loading = true
        state.error = null
        state.success = false
      })
      .addCase(saveDocument.fulfilled, (state, action) => {
        state.loading = false
        state.success = true
        state.lastSavedDocument = action.meta.arg
        state.error = null
      })
      .addCase(saveDocument.rejected, (state, action) => {
        state.loading = false
        state.success = false
        state.error = action.payload as string
      })
      .addCase(uploadFile.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(uploadFile.fulfilled, (state, action) => {
        state.loading = false
        state.uploadedFileUrl = action.payload as string
      })
      .addCase(uploadFile.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload as string
      })
      .addCase(saveSimpleDocument.pending, (state) => {
        state.loading = true
        state.error = null
        state.success = false
      })
      .addCase(saveSimpleDocument.fulfilled, (state, action) => {
        state.loading = false
        state.success = true
        state.uploadedFileUrl = action.payload.fileUrl
        state.error = null
      })
      .addCase(saveSimpleDocument.rejected, (state, action) => {
        state.loading = false
        state.success = false
        state.error = action.payload as string
      })
  },
})

export const { clearDocumentState } = documentSlice.actions
export default documentSlice.reducer
