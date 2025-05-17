import { useEffect, useState } from "react"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useRouter } from "expo-router"

export default function AuthLoader() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const checkToken = async () => {
      try {
        const token = await AsyncStorage.getItem("token") // your key might differ
        console.log("Loaded token:", token)

        if (token) {
          router.replace("/(tabs)")
        } else {
          router.replace("/auth")
        }
      } catch (error) {
        console.error("Error reading token from AsyncStorage:", error)
        router.replace("/auth")
      } finally {
        setLoading(false)
      }
    }

    checkToken()
  }, [])

  return null
}
