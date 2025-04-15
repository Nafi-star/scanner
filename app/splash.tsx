"use client"

import React, { useEffect } from "react"
import { View, Text, StyleSheet, Image, Animated } from "react-native"
import { useRouter } from "expo-router"

export default function SplashScreen() {
  const router = useRouter()
  const fadeAnim = React.useRef(new Animated.Value(0)).current
  const scaleAnim = React.useRef(new Animated.Value(0.8)).current

  useEffect(() => {
    // Start animations
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start()

    // Navigate to get started screen after 4 seconds (increased from 2.5)
    const timer = setTimeout(() => {
      router.replace("/get-started")
    }, 4000)

    return () => clearTimeout(timer)
  }, [])

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.logoContainer,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <Image
          source={{ uri: "https://images.unsplash.com/photo-1586769852044-692d6e3703f0?w=500" }}
          style={styles.logo}
        />
        <Text style={styles.appName}>Document Scanner</Text>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  logoContainer: {
    alignItems: "center",
  },
  logo: {
    width: 150,
    height: 150,
    borderRadius: 20,
  },
  appName: {
    marginTop: 20,
    fontSize: 24,
    fontWeight: "700",
    color: "#007AFF",
  },
})
