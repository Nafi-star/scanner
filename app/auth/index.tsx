"use client"

import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  SafeAreaView,
  StatusBar,
  Alert,
} from "react-native"
import { useRouter } from "expo-router"
import { useState } from "react"
import { ArrowLeft } from "lucide-react-native"
import { useDispatch } from "react-redux"
import { loginUser } from "@/store/slices/authSlice"
import type { AppDispatch } from "@/store/store"

export default function AuthScreen() {
  const router = useRouter()
  const dispatch = useDispatch<AppDispatch>()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleLogin = async () => {
    if (username && password) {
      setIsLoading(true)
      try {
        // Dispatch the loginUser action from authSlice
        const resultAction = await dispatch(loginUser({ username, password }))
        console.log('REEEEE',resultAction)

        if (loginUser.fulfilled.match(resultAction)) {
          // Login successful
          router.push("/(tabs)")
        } else if (loginUser.rejected.match(resultAction)) {
          // Login failed
          Alert.alert("Login Failed", (resultAction.payload as string) || "Invalid username or password")
        }
      } catch (error) {
        Alert.alert("Error", "An unexpected error occurred")
        console.error("Login error:", error)
      } finally {
        setIsLoading(false)
      }
    } else {
      Alert.alert("Missing Information", "Please enter both username and password")
    }
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={24} color="#333" />
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <Image
          source={{ uri: "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=500" }}
          style={styles.logo}
        />

        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>Sign in to continue</Text>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          <TouchableOpacity
            style={[styles.button, (!username || !password || isLoading) && styles.buttonDisabled]}
            onPress={handleLogin}
            disabled={!username || !password || isLoading}
          >
            <Text style={styles.buttonText}>{isLoading ? "Signing In..." : "Sign In"}</Text>
          </TouchableOpacity>
{/* 
          <TouchableOpacity style={styles.forgotPassword}>
            <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
          </TouchableOpacity> */}
        </View>
      </View>
{/* 
      <View style={styles.footer}>
        <Text style={styles.footerText}>Don't have an account? </Text>
        <TouchableOpacity>
          <Text style={styles.signUpText}>Sign Up</Text>
        </TouchableOpacity>
      </View> */}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  backButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    padding: 20,
    justifyContent: "center",
  },
  logo: {
    width: 80,
    height: 80,
    borderRadius: 15,
    alignSelf: "center",
    marginBottom: 30,
  },
  title: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 40,
    fontFamily: "Inter_400Regular",
  },
  form: {
    gap: 16,
  },
  input: {
    backgroundColor: "#f5f5f5",
    padding: 16,
    borderRadius: 12,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  button: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 16,
    alignItems: "center",
  },
  buttonDisabled: {
    backgroundColor: "#ccc",
  },
  buttonText: {
    color: "#fff",
    fontSize: 18,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
  },
  forgotPassword: {
    alignItems: "center",
    marginTop: 16,
  },
  forgotPasswordText: {
    color: "#007AFF",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    padding: 20,
    paddingBottom: 40,
  },
  footerText: {
    color: "#666",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  signUpText: {
    color: "#007AFF",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
})
