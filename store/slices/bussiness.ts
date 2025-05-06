import { createSlice, createAsyncThunk } from "@reduxjs/toolkit"
import axios, { type AxiosError } from "axios"
import { BASE_URL } from "../../constants/config"
import AsyncStorage from "@react-native-async-storage/async-storage"

export interface Company {
  id: number
  name: string
  tin?: string
  email?: string
  phone_number1?: string
  phone_number2?: string
  business_sector?: string
  tax_type?: string
  region?: string | null
  zone?: string | null
  wereda?: string | null
  kebele?: string | null
  city?: string | null
  verified?: boolean
  created?: string
  updated?: string
  user?: number
}

interface ApiResponse {
  data: Company[]
  message: string
  status_code: number
  success: boolean
}

export interface BusinessState {
  companies: Company[]
  selectedCompany: Company | null
  loading: boolean
  error: string | null
}

const initialState: BusinessState = {
  companies: [],
  selectedCompany: null,
  loading: false,
  error: null,
}

// Fetch companies from the API
export const fetchCompanies = createAsyncThunk("business/fetchCompanies", async (_, thunkAPI) => {
  try {
    // Get the auth token
    const token = await AsyncStorage.getItem("token")
    if (!token) {
      return thunkAPI.rejectWithValue("No authentication token available")
    }

    const response = await axios.get<ApiResponse>(`${BASE_URL}/users/kyc/business/`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    console.log("Business API response:", JSON.stringify(response.data.data))

    // Return just the data array from the response
    return response.data.data
  } catch (error: unknown) {
    const axiosError = error as AxiosError
    return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch companies")
  }
})

// Select a company and save it to AsyncStorage
export const selectCompany = createAsyncThunk("business/selectCompany", async (companyId: number, thunkAPI) => {
  try {
    const state = thunkAPI.getState() as { business: BusinessState }
    const company = state.business.companies.find((c) => c.id === companyId)

    if (!company) {
      return thunkAPI.rejectWithValue("Company not found")
    }

    // Save the selected company to AsyncStorage
    await AsyncStorage.setItem("selectedCompany", JSON.stringify(company))

    return company
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to select company")
  }
})

// Load the selected company from AsyncStorage
export const loadSelectedCompany = createAsyncThunk("business/loadSelectedCompany", async (_, thunkAPI) => {
  try {
    const companyStr = await AsyncStorage.getItem("selectedCompany")
    if (!companyStr) return null

    return JSON.parse(companyStr) as Company
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to load selected company")
  }
})

const businessSlice = createSlice({
  name: "business",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      // Fetch companies
      .addCase(fetchCompanies.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchCompanies.fulfilled, (state, action) => {
        state.loading = false
        state.companies = action.payload
        state.error = null
      })
      .addCase(fetchCompanies.rejected, (state, action) => {
        state.loading = false
        state.error = action.payload as string
      })

      // Select company
      .addCase(selectCompany.fulfilled, (state, action) => {
        state.selectedCompany = action.payload
      })

      // Load selected company
      .addCase(loadSelectedCompany.fulfilled, (state, action) => {
        state.selectedCompany = action.payload
      })
  },
})

export default businessSlice.reducer
