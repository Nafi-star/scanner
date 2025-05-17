import { configureStore, combineReducers } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';

import {
  persistStore,
  persistReducer,
  FLUSH,
  REHYDRATE,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
} from 'redux-persist';
import { AuthState } from './slices/authSlice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import bussinessReducer from './slices/bussiness';


const persistConfig = {
  key: 'root',
  storage: AsyncStorage,
  whitelist: ['auth','token'],
  writeFailHandler: (error: Error) => {
    console.error('Persist write failed:', error);
  },
};

const rootReducer = combineReducers({
  auth: persistReducer<AuthState>(persistConfig, authReducer),
  bussiness:bussinessReducer
});

export const store = configureStore({
  reducer: rootReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
      },
    }),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
