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
  Animated,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useState, useEffect, useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch } from 'react-redux';
import { loginUser } from '@/store/slices/authSlice';
import type { AppDispatch } from '@/store/store';
import { StatusBar } from 'expo-status-bar';
import { isOnline } from '../utils/networkUtils';
// import { isOnline } from '@/utils/networkUtils';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import Svg, { Circle, Line, Path } from 'react-native-svg';

export default function AuthScreen() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  const { isOnline: isNetworkOnline } = useNetworkStatus();
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Create a pulsing animation for the offline icon
  useEffect(() => {
    if (!isNetworkOnline) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isNetworkOnline, pulseAnim]);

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
      Alert.alert(
        'No Internet Connection',
        'You are currently offline. Please check your internet connection and try again.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const resultAction = await dispatch(loginUser({ username, password }));

      if (loginUser.fulfilled.match(resultAction)) {
        router.push('/(tabs)');
      } else if (loginUser.rejected.match(resultAction)) {
        Alert.alert(
          'Login Failed',
          'Invalid username or password. Please try again.'
        );
      }
    } catch (error) {
      Alert.alert('Error', 'An unexpected error occurred');
      console.error('Login error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Render the offline state with WiFi icon
  const renderOfflineState = () => {
    return (
      <View style={styles.offlineContainer}>
        <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
          <View style={styles.wifiIconContainer}>
            <Ionicons name="wifi-outline" size={80} color="#8E8E93" />
            <View style={styles.strokeContainer}>
              <Svg height="120" width="120" viewBox="0 0 120 120">
                <Line
                  x1="30"
                  y1="90"
                  x2="90"
                  y2="30"
                  stroke="#FF3B30"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              </Svg>
            </View>
          </View>
        </Animated.View>
        <Text style={styles.offlineTitle}>No Internet Connection</Text>
        <Text style={styles.offlineMessage}>
          Please check your connection and try again
        </Text>
        
        <TouchableOpacity 
          style={styles.retryButton}
          onPress={() => {
            // Force a re-render to check connection again
            isOnline().then(online => {
              if (!online) {
                Alert.alert(
                  'Still Offline',
                  'You are still offline. Please check your internet connection.'
                );
              }
            });
          }}
        >
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Render the normal login form
  const renderLoginForm = () => {
    return (
      <View style={styles.content}>
        <View style={styles.titleContainer}>
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to continue</Text>
        </View>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="#888"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            editable={!isLoading}
          />
          <View style={styles.passwordInputContainer}>
            <TextInput
              style={[styles.input, { flex: 1, paddingRight: 0 }]}
              placeholder="Password"
              placeholderTextColor="#888"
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
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        style="dark" 
        backgroundColor="#fff" 
        translucent={false}
        hidden={false}
      />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoidingView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.contentWrapper}>
            {isNetworkOnline ? renderLoginForm() : renderOfflineState()}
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
  contentWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  content: {
    width: '85%',
    maxWidth: 400,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: 14,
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
  // Offline state styles
  offlineContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  wifiIconContainer: {
    width: 120,
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    position: 'relative',
  },
  strokeContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  offlineTitle: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: '#1C1C1E',
    marginBottom: 12,
    textAlign: 'center',
  },
  offlineMessage: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: '#8E8E93',
    textAlign: 'center',
    marginBottom: 32,
    paddingHorizontal: 20,
  },
  retryButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    width: '80%',
    maxWidth: 250,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 18,
    textAlign: 'center',
    fontFamily: 'Inter_600SemiBold',
  },
});