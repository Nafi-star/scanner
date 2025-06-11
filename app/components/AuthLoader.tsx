'use client';

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';

export default function AuthLoader() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  const isAuthenticatedViaRedux = useSelector(
    (state: RootState) => !!state.auth.user
  );

  useEffect(() => {
    let navigationTimer: number | undefined;

    const checkAuthenticationAndNavigate = async () => {
      let isAuthenticated = false;

      try {
        const directToken = await AsyncStorage.getItem('token');
        if (directToken) {
          isAuthenticated = true;
          console.log(
            'AuthLoader: Found token directly in AsyncStorage.',
            directToken
          );
        }
      } catch (error) {
        console.error(
          'AuthLoader: Error reading token directly from AsyncStorage:',
          error
        );
      }

      if (!isAuthenticated && isAuthenticatedViaRedux) {
        isAuthenticated = true;
        console.log('AuthLoader: Redux state indicates authenticated.');
      }

      navigationTimer = setTimeout(() => {
        if (isAuthenticated) {
          console.log('AuthLoader: Final decision - Navigating to main tabs.');
          router.replace('/(tabs)');
        } else {
          console.log(
            'AuthLoader: Final decision - Navigating to auth screen.'
          );
          router.replace('/auth');
        }
        setLoading(false);
      }, 100);
    };

    checkAuthenticationAndNavigate();

    return () => {
      if (navigationTimer) {
        clearTimeout(navigationTimer);
      }
    };
  }, [isAuthenticatedViaRedux, router]);

  return null;
}
