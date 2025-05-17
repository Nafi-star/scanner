import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError } from 'axios';
import { BASE_URL } from '../../constants/config';

export interface AuthState {
  user: any | null;
  loading: boolean;
  error: string | null;
  token: string | null;
  refreshToken: string | null;
  role: string | null;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  user: null,
  loading: false,
  error: null,
  token: null,
  refreshToken: null,
  role: null,
  isAuthenticated: false,
};

// Load token and user from AsyncStorage
export const loadToken = createAsyncThunk(
  'auth/loadToken',
  async (_, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem('token');
      console.log('TOKENENENNE',token)
      const refreshToken = await AsyncStorage.getItem('refreshToken');
      const userStr = await AsyncStorage.getItem('user');
      const role = await AsyncStorage.getItem('role');
      
      const user = userStr ? JSON.parse(userStr) : null;
      
      if (!token) return null;
      return { token, refreshToken, user, role };
    } catch (error) {
      return thunkAPI.rejectWithValue('Failed to load token');
    }
  }
);

// Login User (with username)
export const loginUser = createAsyncThunk(
  'auth/loginUser',
  async (credentials: { username: string; password: string }, thunkAPI) => {
    try {
      const response = await axios.post(`${BASE_URL}/users/auth/login/`, credentials, {
        headers: { 'Content-Type': 'application/json' },
      });
      
      // The data is directly in response.data, not in response.data.data
      const { access, refresh, profile, role } = response.data;
      
      // Store tokens and user data in AsyncStorage
      await AsyncStorage.setItem('token', access);
      await AsyncStorage.setItem('refreshToken', refresh);
      await AsyncStorage.setItem('user', JSON.stringify(profile));
      await AsyncStorage.setItem('role', role);

      return { 
        token: access, 
        refreshToken: refresh, 
        user: profile,
        role
      };
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data?.detail || 'Failed to login. Please try again.'
      );
    }
  }
);

// Signup User (with username)
export const signupUser = createAsyncThunk(
  'auth/signupUser',
  async (newUser: { username: string; password: string }, thunkAPI) => {
    try {
      const response = await axios.post(`${BASE_URL}/signup`, newUser, {
        headers: { 'Content-Type': 'application/json' },
      });

      // Update this based on your signup API response structure
      const { access, refresh, profile, role } = response.data;

      await AsyncStorage.setItem('token', access);
      await AsyncStorage.setItem('refreshToken', refresh);
      await AsyncStorage.setItem('user', JSON.stringify(profile));
      await AsyncStorage.setItem('role', role);

      return { 
        token: access, 
        refreshToken: refresh, 
        user: profile,
        role
      };
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data?.detail || 'Failed to sign up. Please try again.'
      );
    }
  }
);

// Logout User
export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  await AsyncStorage.removeItem('token');
  await AsyncStorage.removeItem('refreshToken');
  await AsyncStorage.removeItem('user');
  await AsyncStorage.removeItem('role');
  return null;
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadToken.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loadToken.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) {
          state.token = action.payload.token;
          state.refreshToken = action.payload.refreshToken;
          state.user = action.payload.user;
          state.role = action.payload.role;
          state.isAuthenticated = true;
        } else {
          state.token = null;
          state.refreshToken = null;
          state.user = null;
          state.role = null;
          state.isAuthenticated = false;
        }
      })
      .addCase(loadToken.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        state.token = null;
        state.refreshToken = null;
        state.user = null;
        state.role = null;
        state.isAuthenticated = false;
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.role = action.payload.role;
        state.isAuthenticated = true;
        state.error = null; // Clear any previous errors
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      })
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.refreshToken = action.payload.refreshToken;
        state.role = action.payload.role;
        state.isAuthenticated = true;
        state.error = null; // Clear any previous errors
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        state.isAuthenticated = false;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.refreshToken = null;
        state.role = null;
        state.isAuthenticated = false;
        state.error = null;
      });
  },
});

export default authSlice.reducer;