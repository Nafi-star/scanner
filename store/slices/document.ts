import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios, { AxiosError } from 'axios';
import { BASE_URL } from '../../constants/config';

interface Vendor {
  name: string;
  tin: string;
  address: string;
  phoneNumber: string;
}

interface DocumentDetail {
  amount: number;
  vat: number;
  reff: string;
  mrc: string;
  status: string;
  mode: string;
  ext: number;
}

interface ExtraItem {
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  tax: number;
  tt: number;
  vd: number;
}

interface DocumentFile {
  name: string;
  url: string;
  description: string;
  document_type: string;
}

export interface DocumentPayload {
  vendor: Vendor;
  type: string;
  details: DocumentDetail;
  extra_items: ExtraItem[];
  documents: DocumentFile[];
}

export interface DocumentState {
  loading: boolean;
  error: string | null;
  success: boolean;
  lastSavedDocument: DocumentPayload | null;
}

const initialState: DocumentState = {
  loading: false,
  error: null,
  success: false,
  lastSavedDocument: null,
};

export const saveDocument = createAsyncThunk(
  'document/saveDocument',
  async (documentData: DocumentPayload, thunkAPI) => {
    try {
      const response = await axios.post(`${BASE_URL}/documents/`, documentData, {
        headers: { 'Content-Type': 'application/json' },
      });
      return response.data;
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to save document.'
      );
    }
  }
);

const documentSlice = createSlice({
  name: 'document',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(saveDocument.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.success = false;
      })
      .addCase(saveDocument.fulfilled, (state, action) => {
        state.loading = false;
        state.success = true;
        state.lastSavedDocument = action.meta.arg;
        state.error = null;
      })
      .addCase(saveDocument.rejected, (state, action) => {
        state.loading = false;
        state.success = false;
        state.error = action.payload as string;
      });
  },
});

export default documentSlice.reducer;
