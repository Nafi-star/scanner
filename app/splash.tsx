"use client"

import React, { useEffect } from "react"
import { View, Text, StyleSheet, Image } from "react-native"
import { useRouter } from "expo-router"

export default function SplashScreen() {
  const router = useRouter()

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace("/auth")
    }, 10000)

    return () => clearTimeout(timer)
  }, [])

  return (
    <View style={styles.container}>
      <View style={styles.logoContainer}>
        <Image
          source={require('@/assets/images/scanner.png')}
          style={styles.logo}
        />
        <Text style={styles.appName}>Document Scanner</Text>
      </View>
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
    fontFamily: "Inter_700Bold",
  },
})
