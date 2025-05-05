"use client"
import { StyleSheet } from "react-native"
import { Redirect } from "expo-router"

export default function InitialScreen() {
  // Instead of programmatic navigation, use Redirect
  return <Redirect href="/splash" />
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
})
