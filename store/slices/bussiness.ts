import { createSlice, createAsyncThunk } from "@reduxjs/toolkit"
import axios, { type AxiosError } from "axios"
import { BASE_URL } from "../../constants/config"
import AsyncStorage from "@react-native-async-storage/async-storage"

// Replace the Company interface with the new Organization structure
export interface Organization {
  id: number
  org_name: string
  business_base: BusinessBase
  businesses: Business[]
  general_manager: GeneralManager | null
}

export interface GeneralManager {
  id: number
  photo?: string
  full_name?: string
  personal_tin_certificate?: string
  id_card?: string
  appointment_letter?: string
}

export interface BusinessBase {
  id: number
  tin: string
  org_name: string
  org_name_amharic: string | null
  phone_number1: string
}

export interface Business {
  id: number
  phone_number2: string
  trade_license: string | null
  trade_registration: string | null
  region: any | null
  zone: any | null
  wereda: string | null
  kebele: string | null
  house_number: string
  box_number: string
  fax_number: string
  business_type: any
  account_number: string
  friendly_business_address: string
  tax_type: "VAT" | "TOTAL" | "EXEMPTION" | "OTHER"
}

export interface TaxPeriod {
  id: number
  name: string
  start_date: string
  end_date: string
  status: string
  business: number
}

// New TaxYear interface
export interface TaxYear {
  id: number
  year: number
  is_active: boolean
  created_at: string
  updated_at: string
}

// Add business profile interface
export interface BusinessProfile {
  business_name: string
  logo: string
}

// Update the API response interface
interface ApiResponse {
  data: Organization[]
  message: string
  status_code: number
  success: boolean
}

interface BusinessProfileResponse {
  success: boolean
  status_code: number
  message: string
  data: BusinessProfile
}

// New TaxYears API response
interface TaxYearsApiResponse {
  success: boolean
  status_code: number
  message: string
  data: TaxYear[]
}

// Update the BusinessState interface to use Organization instead of Company
export interface BusinessState {
  companies: Organization[]
  selectedCompany: Organization | null
  taxYears: TaxYear[] // New state for tax years
  selectedTaxYear: TaxYear | null // New state for selected tax year
  activeTaxPeriods: TaxPeriod[]
  selectedTaxPeriod: TaxPeriod | null
  businessProfile: BusinessProfile | null
  loading: boolean
  profileLoading: boolean
  taxYearsLoading: boolean // New loading state for tax years
  taxPeriodsLoading: boolean // New loading state for tax periods
  error: string | null
}

// Async thunk for fetching business profile (name and logo)
export const fetchBusinessProfile = createAsyncThunk("business/fetchBusinessProfile", async (_, thunkAPI) => {
  try {
    const token = await AsyncStorage.getItem("token")
    if (!token) {
      return thunkAPI.rejectWithValue("No authentication token available")
    }

    const response = await axios.get<BusinessProfileResponse>(`${BASE_URL}/users/my-business-name/`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    console.log("Business profile response:", JSON.stringify(response.data))

    // Save to AsyncStorage for offline access
    await AsyncStorage.setItem("businessProfile", JSON.stringify(response.data.data))

    return response.data.data
  } catch (error: unknown) {
    const axiosError = error as AxiosError
    return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch business profile")
  }
})

// Load business profile from AsyncStorage
export const loadBusinessProfile = createAsyncThunk("business/loadBusinessProfile", async (_, thunkAPI) => {
  try {
    const businessProfile = await AsyncStorage.getItem("businessProfile")

    if (businessProfile) {
      return JSON.parse(businessProfile) as BusinessProfile
    }

    return null
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to load business profile")
  }
})

// Async thunk for fetching companies
export const fetchCompanies = createAsyncThunk("business/fetchCompanies", async (_, thunkAPI) => {
  try {
    const token = await AsyncStorage.getItem("token")
    if (!token) {
      return thunkAPI.rejectWithValue("No authentication token available")
    }

    const response = await axios.get<ApiResponse>(`${BASE_URL}/users/get-my-businesses/`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    console.log("Business API response:", JSON.stringify(response.data.data))
    return response.data.data
  } catch (error: unknown) {
    const axiosError = error as AxiosError
    return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch companies")
  }
})

// Update the selectCompany thunk to handle the new structure and store both organization and business ID
export const selectCompany = createAsyncThunk("business/selectCompany", async (organizationId: number, thunkAPI) => {
  try {
    const state = thunkAPI.getState() as { business: BusinessState }
    const organization = state.business.companies.find((org) => org.id === organizationId)

    if (!organization) {
      return thunkAPI.rejectWithValue("Organization not found")
    }

    // Store the entire organization object which includes businesses array
    await AsyncStorage.setItem("selectedCompany", JSON.stringify(organization))

    // If there's a business, also store the business ID separately for easy access
    if (organization.businesses && organization.businesses.length > 0) {
      await AsyncStorage.setItem("selectedBusinessId", String(organization.businesses[0].id))
    }

    return organization
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to select company")
  }
})

// Update the loadSelectedCompany thunk
export const loadSelectedCompany = createAsyncThunk("business/loadSelectedCompany", async (_, thunkAPI) => {
  try {
    const selectedCompany = await AsyncStorage.getItem("selectedCompany")

    if (selectedCompany) {
      return JSON.parse(selectedCompany) as Organization
    }

    return null
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to load selected company")
  }
})

// ORIGINAL: Fetch active tax periods for a business (without specific year)
export const fetchActiveTaxPeriods = createAsyncThunk(
  "business/fetchActiveTaxPeriods",
  async (businessId: number, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem("token")
      if (!token) {
        return thunkAPI.rejectWithValue("No authentication token available")
      }

      const response = await axios.get<{ data: TaxPeriod[] }>(
        `${BASE_URL}/report/tax-periods/?business=${businessId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      console.log("Original Tax periods response (all for business):", JSON.stringify(response.data))
      return response.data.data
    } catch (error: unknown) {
      const axiosError = error as AxiosError
      return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch active tax periods")
    }
  },
)

// NEW: Async thunk for fetching tax years
export const fetchTaxYears = createAsyncThunk("business/fetchTaxYears", async (_, thunkAPI) => {
  try {
    const token = await AsyncStorage.getItem("token")
    if (!token) {
      return thunkAPI.rejectWithValue("No authentication token available")
    }

    const response = await axios.get<TaxYearsApiResponse>(`${BASE_URL}/settings/tax-years/`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    console.log("Tax years response:", JSON.stringify(response.data.data))
    return response.data.data
  } catch (error: unknown) {
    const axiosError = error as AxiosError
    return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch tax years")
  }
})

// NEW: Async thunk for selecting a tax year
export const selectTaxYear = createAsyncThunk("business/selectTaxYear", async (taxYearId: number, thunkAPI) => {
  try {
    const state = thunkAPI.getState() as { business: BusinessState }
    const taxYear = state.business.taxYears.find((ty) => ty.id === taxYearId)

    if (!taxYear) {
      return thunkAPI.rejectWithValue("Tax year not found")
    }

    await AsyncStorage.setItem("selectedTaxYear", JSON.stringify(taxYear))
    return taxYear
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to select tax year")
  }
})

// NEW: Async thunk for loading the selected tax year from AsyncStorage
export const loadSelectedTaxYear = createAsyncThunk("business/loadSelectedTaxYear", async (_, thunkAPI) => {
  try {
    const selectedTaxYear = await AsyncStorage.getItem("selectedTaxYear")

    if (selectedTaxYear) {
      return JSON.parse(selectedTaxYear) as TaxYear
    }

    return null
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to load selected tax year")
  }
})

// NEW: Fetch tax periods for a business and a specific tax year
export const fetchTaxPeriodsByTaxYear = createAsyncThunk(
  "business/fetchTaxPeriodsByTaxYear",
  async ({ businessId, taxYear }: { businessId: number; taxYear: number }, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem("token")
      if (!token) {
        return thunkAPI.rejectWithValue("No authentication token available")
      }

      // Ensure businessId and taxYear are valid numbers
      if (isNaN(businessId) || isNaN(taxYear)) {
        return thunkAPI.rejectWithValue("Invalid business ID or tax year provided.")
      }

      const response = await axios.get<{ data: TaxPeriod[] }>(
        `${BASE_URL}/report/tax-periods/?status=Active&tax_year=${taxYear}&business=${businessId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      console.log(`Tax periods for year ${taxYear} (business ${businessId}) response:`, JSON.stringify(response.data.data))
      return response.data.data
    } catch (error: unknown) {
      const axiosError = error as AxiosError
      return thunkAPI.rejectWithValue(axiosError.response?.data || "Failed to fetch tax periods for selected year")
    }
  },
)

// Add a reducer to select a tax period
export const selectTaxPeriod = createAsyncThunk("business/selectTaxPeriod", async (taxPeriodId: number, thunkAPI) => {
  try {
    const state = thunkAPI.getState() as { business: BusinessState }
    const taxPeriod = state.business.activeTaxPeriods.find((t) => t.id === taxPeriodId)

    if (!taxPeriod) {
      return thunkAPI.rejectWithValue("Tax period not found")
    }

    await AsyncStorage.setItem("selectedTaxPeriod", JSON.stringify(taxPeriod))
    return taxPeriod
  } catch (error) {
    return thunkAPI.rejectWithValue("Failed to select tax period")
  }
})

// Add a new function to get the business ID from an organization
export const getBusinessIdFromOrganization = (organization: Organization | null): number | null => {
  if (!organization) return null

  if (organization.businesses && organization.businesses.length > 0) {
    return organization.businesses[0].id
  }

  return null
}

// Update the initial state
const initialState: BusinessState = {
  companies: [],
  selectedCompany: null,
  taxYears: [], // Initialize tax years
  selectedTaxYear: null, // Initialize selected tax year
  activeTaxPeriods: [],
  selectedTaxPeriod: null,
  businessProfile: null,
  loading: false,
  profileLoading: false,
  taxYearsLoading: false, // Initialize loading state for tax years
  taxPeriodsLoading: false, // Initialize loading state for tax periods
  error: null,
}

const businessSlice = createSlice({
  name: "business",
  initialState,
  reducers: {
    clearTaxPeriods: (state) => {
      state.activeTaxPeriods = []
      state.selectedTaxPeriod = null
    },
    clearTaxYears: (state) => {
      state.taxYears = []
      state.selectedTaxYear = null
    },
    clearBusinessProfile: (state) => {
      state.businessProfile = null
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch business profile
      .addCase(fetchBusinessProfile.pending, (state) => {
        state.profileLoading = true
        state.error = null
      })
      .addCase(fetchBusinessProfile.fulfilled, (state, action) => {
        state.profileLoading = false
        state.businessProfile = action.payload
        state.error = null
      })
      .addCase(fetchBusinessProfile.rejected, (state, action) => {
        state.profileLoading = false
        state.error = action.payload as string
      })

      // Load business profile
      .addCase(loadBusinessProfile.fulfilled, (state, action) => {
        state.businessProfile = action.payload
      })

      // Fetch companies
      .addCase(fetchCompanies.pending, (state) => {
        state.loading = true
        state.error = null
      })
      .addCase(fetchCompanies.fulfilled, (state, action) => {
        state.loading = false
        state.companies = action.payload
        state.error = null
        AsyncStorage.setItem("companies", JSON.stringify(action.payload)).catch((error) =>
          console.error("Failed to save companies to storage:", error),
        )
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

      // ORIGINAL: Fetch active tax periods
      .addCase(fetchActiveTaxPeriods.pending, (state) => {
        state.taxPeriodsLoading = true // Reusing taxPeriodsLoading for consistency
        state.error = null
      })
      .addCase(fetchActiveTaxPeriods.fulfilled, (state, action) => {
        state.taxPeriodsLoading = false
        state.activeTaxPeriods = action.payload
        state.error = null
      })
      .addCase(fetchActiveTaxPeriods.rejected, (state, action) => {
        state.taxPeriodsLoading = false
        state.error = action.payload as string
      })

      // NEW: Fetch tax years
      .addCase(fetchTaxYears.pending, (state) => {
        state.taxYearsLoading = true
        state.error = null
      })
      .addCase(fetchTaxYears.fulfilled, (state, action) => {
        state.taxYearsLoading = false
        state.taxYears = action.payload
        state.error = null
      })
      .addCase(fetchTaxYears.rejected, (state, action) => {
        state.taxYearsLoading = false
        state.error = action.payload as string
      })

      // NEW: Select tax year
      .addCase(selectTaxYear.fulfilled, (state, action) => {
        state.selectedTaxYear = action.payload
        // When a new tax year is selected, clear existing tax periods
        state.activeTaxPeriods = []
        state.selectedTaxPeriod = null
      })

      // NEW: Load selected tax year
      .addCase(loadSelectedTaxYear.fulfilled, (state, action) => {
        state.selectedTaxYear = action.payload
      })

      // NEW: Fetch tax periods by tax year (distinct from original)
      .addCase(fetchTaxPeriodsByTaxYear.pending, (state) => {
        state.taxPeriodsLoading = true
        state.error = null
      })
      .addCase(fetchTaxPeriodsByTaxYear.fulfilled, (state, action) => {
        state.taxPeriodsLoading = false
        state.activeTaxPeriods = action.payload
        state.error = null
      })
      .addCase(fetchTaxPeriodsByTaxYear.rejected, (state, action) => {
        state.taxPeriodsLoading = false
        state.error = action.payload as string
      })

      // Select tax period
      .addCase(selectTaxPeriod.fulfilled, (state, action) => {
        state.selectedTaxPeriod = action.payload
      })
  },
})

export const { clearTaxPeriods, clearTaxYears, clearBusinessProfile } = businessSlice.actions
export default businessSlice.reducer