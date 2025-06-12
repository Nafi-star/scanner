"use client"

import { useEffect } from "react"
import { Stack } from "expo-router"
import { StatusBar } from "expo-status-bar"
import { useFrameworkReady } from "@/hooks/useFrameworkReady"
import { useFonts, Inter_400Regular, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter"
import * as SplashScreen from "expo-splash-screen"
import { Provider } from "react-redux"
import { PersistGate } from "redux-persist/integration/react"
import { store, persistor } from "@/store/store"
import AuthLoader from "./components/AuthLoader"

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  useFrameworkReady()

  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_600SemiBold,
    Inter_700Bold,
  })

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync()
    }
  }, [fontsLoaded])

  if (!fontsLoaded) {
    return null
  }

  return (
    <Provider store={store}>
      <PersistGate loading={<AuthLoader />} persistor={persistor}>
        <>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            {/* <Stack.Screen name="splash" /> */}
            {/* <Stack.Screen name="get-started" /> */}
            {/* <Stack.Screen name="select-company" /> */}
            {/* <Stack.Screen name="onboarding" /> */}
            {/* <Stack.Screen name="auth" /> */}
            <Stack.Screen name="(tabs)" />
          </Stack>
          <StatusBar style="auto" />
        </>
      </PersistGate>
    </Provider>
  )
}
