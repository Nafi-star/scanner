import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios, { type AxiosError } from 'axios';
import { BASE_URL } from '../../constants/config';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Company {
  id: number;
  name: string;
  tin?: string;
  email?: string;
  phone_number1?: string;
  phone_number2?: string;
  business_sector?: string;
  tax_type?: string;
  region?: string | null;
  zone?: string | null;
  wereda?: string | null;
  kebele?: string | null;
  city?: string | null;
  verified?: boolean;
  created?: string;
  updated?: string;
  user?: number;
}

export interface TaxPeriod {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
  business: number;
}

// Add business profile interface
export interface BusinessProfile {
  business_name: string;
  logo: string;
}

interface ApiResponse {
  data: Company[];
  message: string;
  status_code: number;
  success: boolean;
}

interface BusinessProfileResponse {
  success: boolean;
  status_code: number;
  message: string;
  data: BusinessProfile;
}

// Update the BusinessState interface to include business profile
export interface BusinessState {
  companies: Company[];
  selectedCompany: Company | null;
  activeTaxPeriods: TaxPeriod[];
  selectedTaxPeriod: TaxPeriod | null;
  businessProfile: BusinessProfile | null;
  loading: boolean;
  profileLoading: boolean;
  error: string | null;
}

// Async thunk for fetching business profile (name and logo)
export const fetchBusinessProfile = createAsyncThunk(
  'business/fetchBusinessProfile',
  async (_, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        return thunkAPI.rejectWithValue('No authentication token available');
      }

      const response = await axios.get<BusinessProfileResponse>(
        `${BASE_URL}/users/my-business-name/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log('Business profile response:', JSON.stringify(response.data));
      
      // Save to AsyncStorage for offline access
      await AsyncStorage.setItem('businessProfile', JSON.stringify(response.data.data));
      
      return response.data.data;
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to fetch business profile'
      );
    }
  }
);

// Load business profile from AsyncStorage
export const loadBusinessProfile = createAsyncThunk(
  'business/loadBusinessProfile',
  async (_, thunkAPI) => {
    try {
      const businessProfile = await AsyncStorage.getItem('businessProfile');
      
      if (businessProfile) {
        return JSON.parse(businessProfile) as BusinessProfile;
      }
      
      return null;
    } catch (error) {
      return thunkAPI.rejectWithValue('Failed to load business profile');
    }
  }
);

// Async thunk for fetching companies
export const fetchCompanies = createAsyncThunk(
  'business/fetchCompanies',
  async (_, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        return thunkAPI.rejectWithValue('No authentication token available');
      }

      const response = await axios.get<ApiResponse>(
        `${BASE_URL}/users/get-my-businesses/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log('Business API response:', JSON.stringify(response.data.data));
      return response.data.data;
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to fetch companies'
      );
    }
  }
);

// Async thunk for selecting a company
export const selectCompany = createAsyncThunk(
  'business/selectCompany',
  async (companyId: number, thunkAPI) => {
    try {
      const state = thunkAPI.getState() as { business: BusinessState };
      const company = state.business.companies.find((c) => c.id === companyId);

      if (!company) {
        return thunkAPI.rejectWithValue('Company not found');
      }

      await AsyncStorage.setItem('selectedCompany', JSON.stringify(company));
      return company;
    } catch (error) {
      return thunkAPI.rejectWithValue('Failed to select company');
    }
  }
);

// Async thunk for loading the selected company from AsyncStorage
export const loadSelectedCompany = createAsyncThunk(
  'business/loadSelectedCompany',
  async (_, thunkAPI) => {
    try {
      const selectedCompany = await AsyncStorage.getItem('selectedCompany');

      if (selectedCompany) {
        return JSON.parse(selectedCompany) as Company;
      }

      return null;
    } catch (error) {
      return thunkAPI.rejectWithValue('Failed to load selected company');
    }
  }
);

// Fetch active tax periods for a business
export const fetchActiveTaxPeriods = createAsyncThunk(
  'business/fetchActiveTaxPeriods',
  async (businessId: number, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) {
        return thunkAPI.rejectWithValue('No authentication token available');
      }

      const response = await axios.get<{ data: TaxPeriod[] }>(
        `${BASE_URL}/report/tax-periods/?business=${businessId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log('Tax periods response:', JSON.stringify(response.data));
      return response.data.data;
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to fetch tax periods'
      );
    }
  }
);

// Add a reducer to select a tax period
export const selectTaxPeriod = createAsyncThunk(
  'business/selectTaxPeriod',
  async (taxPeriodId: number, thunkAPI) => {
    try {
      const state = thunkAPI.getState() as { business: BusinessState };
      const taxPeriod = state.business.activeTaxPeriods.find(
        (t) => t.id === taxPeriodId
      );

      if (!taxPeriod) {
        return thunkAPI.rejectWithValue('Tax period not found');
      }

      await AsyncStorage.setItem('selectedTaxPeriod', JSON.stringify(taxPeriod));
      return taxPeriod;
    } catch (error) {
      return thunkAPI.rejectWithValue('Failed to select tax period');
    }
  }
);

// Update the initial state
const initialState: BusinessState = {
  companies: [],
  selectedCompany: null,
  activeTaxPeriods: [],
  selectedTaxPeriod: null,
  businessProfile: null,
  loading: false,
  profileLoading: false,
  error: null,
};

const businessSlice = createSlice({
  name: 'business',
  initialState,
  reducers: {
    clearTaxPeriods: (state) => {
      state.activeTaxPeriods = [];
      state.selectedTaxPeriod = null;
    },
    clearBusinessProfile: (state) => {
      state.businessProfile = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch business profile
      .addCase(fetchBusinessProfile.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(fetchBusinessProfile.fulfilled, (state, action) => {
        state.profileLoading = false;
        state.businessProfile = action.payload;
        state.error = null;
      })
      .addCase(fetchBusinessProfile.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.payload as string;
      })

      // Load business profile
      .addCase(loadBusinessProfile.fulfilled, (state, action) => {
        state.businessProfile = action.payload;
      })

      // Fetch companies
      .addCase(fetchCompanies.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchCompanies.fulfilled, (state, action) => {
        state.loading = false;
        state.companies = action.payload;
        state.error = null;
        AsyncStorage.setItem('companies', JSON.stringify(action.payload)).catch(
          (error) =>
            console.error('Failed to save companies to storage:', error)
        );
      })
      .addCase(fetchCompanies.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      // Select company
      .addCase(selectCompany.fulfilled, (state, action) => {
        state.selectedCompany = action.payload;
      })

      // Load selected company
      .addCase(loadSelectedCompany.fulfilled, (state, action) => {
        state.selectedCompany = action.payload;
      })

      // Fetch active tax periods
      .addCase(fetchActiveTaxPeriods.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchActiveTaxPeriods.fulfilled, (state, action) => {
        state.loading = false;
        state.activeTaxPeriods = action.payload;
        state.error = null;
      })
      .addCase(fetchActiveTaxPeriods.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })

      // Select tax period
      .addCase(selectTaxPeriod.fulfilled, (state, action) => {
        state.selectedTaxPeriod = action.payload;
      });
  },
});

export const { clearTaxPeriods, clearBusinessProfile } = businessSlice.actions;
export default businessSlice.reducer;