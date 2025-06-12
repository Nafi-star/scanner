'use client';

import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  SafeAreaView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { loginUser } from '@/store/slices/authSlice';
import type { AppDispatch } from '@/store/store';
import { StatusBar } from 'expo-status-bar';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { isOnline } from '../utils/networkUtils';

export default function AuthScreen() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  const { isOnline: isNetworkOnline } = useNetworkStatus();

  const showOfflineAlert = () => {
    Alert.alert(
      'No Internet Connection',
      'You are currently offline. Please check your internet connection and try again.',
      [
        {
          text: 'OK',
          style: 'default'
        }
      ]
    );
  };

  const handleLogin = async () => {
    if (!username || !password) {
      Alert.alert(
        'Missing Information',
        'Please enter both username and password'
      );
      return;
    }

    // Check network connectivity before attempting login
    const networkOnline = await isOnline();
    if (!networkOnline) {
      showOfflineAlert();
      return;
    }

    setIsLoading(true);
    try {
      const resultAction = await dispatch(loginUser({ username, password }));
      console.log('Login result:', resultAction);

      if (loginUser.fulfilled.match(resultAction)) {
        router.push('/(tabs)');
      } else if (loginUser.rejected.match(resultAction)) {
        // Check network status again in case connection was lost during request
        const stillOnline = await isOnline();
        if (!stillOnline) {
          showOfflineAlert();
        } else {
          // Handle other login errors
          Alert.alert(
            'Login Failed',
            'Invalid username or password. Please try again.'
          );
        }
      }
    } catch (error) {
      // Check if it's a network error
      const networkOnline = await isOnline();
      if (!networkOnline) {
        showOfflineAlert();
      } else {
        Alert.alert('Error', 'An unexpected error occurred');
      }
      console.error('Login error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        style="dark" 
        backgroundColor="#fff" 
        translucent={false}
        hidden={false}
      />
      
      {/* Network Status Indicator */}
      {!isNetworkOnline && (
        <View style={styles.offlineIndicator}>
          <Ionicons name="wifi-outline" size={16} color="#fff" />
          <Text style={styles.offlineText}>No Internet Connection</Text>
        </View>
      )}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.contentWrapper}>
            <View style={styles.content}>
              <View style={styles.titleContainer}>
                <Text style={styles.title}>Welcome Back</Text>
                <Text style={styles.subtitle}>Sign in to continue</Text>
              </View>

              <View style={styles.form}>
                <TextInput
                  style={styles.input}
                  placeholder="Username"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  editable={!isLoading}
                />
                <View style={styles.passwordInputContainer}>
                  <TextInput
                    style={[styles.input, { flex: 1, paddingRight: 0 }]}
                    placeholder="Password"
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    editable={!isLoading}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(!showPassword)}
                    style={styles.passwordToggle}
                    disabled={isLoading}
                  >
                    {showPassword ? (
                      <Ionicons name="eye-outline" size={24} color="#666" />
                    ) : (
                      <Ionicons name="eye-off-outline" size={24} color="#666" />
                    )}
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={[
                    styles.button,
                    (!username || !password || isLoading) &&
                      styles.buttonDisabled,
                  ]}
                  onPress={handleLogin}
                  disabled={!username || !password || isLoading}
                >
                  <Text style={styles.buttonText}>
                    {isLoading ? 'Signing In...' : 'Sign In'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  keyboardAvoidingView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
  },
  offlineIndicator: {
    backgroundColor: '#FF3B30',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  offlineText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    marginLeft: 8,
  },
  header: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },
  backButton: {
    padding: 8,
    alignSelf: 'flex-start',
  },
  contentWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    width: '85%',
    maxWidth: 400,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    marginBottom: 30,
  },
  titleContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 40,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  form: {
    width: '100%',
    gap: 16,
    alignItems: 'center',
  },
  input: {
    backgroundColor: '#f5f5f5',
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    width: '100%',
  },
  passwordInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    width: '100%',
    paddingRight: 10,
  },
  passwordToggle: {
    padding: 8,
  },
  button: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 16,
    alignItems: 'center',
    width: '100%',
  },
  buttonDisabled: {
    backgroundColor: '#ccc',
  },
  buttonText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
  },
});