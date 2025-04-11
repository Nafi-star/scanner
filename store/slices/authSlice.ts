import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios, { AxiosError } from 'axios';
import { BASE_URL } from '../../constants/config';

export interface AuthState {
  user: any | null;
  loading: boolean;
  error: string | null;
  token: string | null;
  isAuthenticated: boolean;
}

const initialState: AuthState = {
  user: null,
  loading: false,
  error: null,
  token: null,
  isAuthenticated: false,
};

// Load token and user from AsyncStorage
export const loadToken = createAsyncThunk(
  'auth/loadToken',
  async (_, thunkAPI) => {
    try {
      const token = await AsyncStorage.getItem('token');
      if (!token) return null;
      return { token, user: null };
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

      const { token, user } = response.data.data;

      if (token) await AsyncStorage.setItem('token', token);
      if (user) await AsyncStorage.setItem('user', JSON.stringify(user));

      return { token, user };
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to login. Please try again.'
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

      const { token, user } = response.data.data;

      if (token) await AsyncStorage.setItem('token', token);
      return { token, user };
    } catch (error: unknown) {
      const axiosError = error as AxiosError;
      return thunkAPI.rejectWithValue(
        axiosError.response?.data || 'Failed to sign up. Please try again.'
      );
    }
  }
);

// Logout User
export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  await AsyncStorage.removeItem('token');
  await AsyncStorage.removeItem('user');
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
          state.user = action.payload.user;
          state.isAuthenticated = true;
        } else {
          state.token = null;
          state.user = null;
          state.isAuthenticated = false;
        }
      })
      .addCase(loadToken.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
        state.token = null;
        state.user = null;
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
        state.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(signupUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signupUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.isAuthenticated = true;
      })
      .addCase(signupUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
        state.error = null;
      });
  },
});

export default authSlice.reducer;
