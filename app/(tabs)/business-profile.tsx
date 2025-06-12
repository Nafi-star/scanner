import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Switch, 
  Image, 
  ActivityIndicator,
  Dimensions,
  ScrollView
} from 'react-native';
import { useState, useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '@/store/store';
import { logoutUser } from '@/store/slices/authSlice';
import { fetchBusinessProfile,loadBusinessProfile } from '@/store/slices/bussiness';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

export default function BusinessProfileScreen() {
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();
  const [darkMode, setDarkMode] = useState(false);
  const [notifications, setNotifications] = useState(true);

  const { businessProfile, profileLoading } = useSelector(
    (state: RootState) => state.bussiness
  );

  useEffect(() => {
    // Load business profile from storage first, then fetch fresh data
    dispatch(loadBusinessProfile());
    const res = dispatch(fetchBusinessProfile());
    console.log('TTRTR',res)
  }, [dispatch]);

  const handleLogout = async () => {
    await dispatch(logoutUser());
    router.replace('/auth');
  };

  const renderBusinessHeader = () => {
    if (profileLoading && !businessProfile) {
      return (
        <View style={styles.businessHeaderContainer}>
          <LinearGradient
            colors={['#667eea', '#764ba2']}
            style={styles.businessHeader}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#fff" />
              <Text style={styles.loadingText}>Loading business info...</Text>
            </View>
          </LinearGradient>
        </View>
      );
    }

    if (!businessProfile) {
      return (
        <View style={styles.businessHeaderContainer}>
          <LinearGradient
            colors={['#667eea', '#764ba2']}
            style={styles.businessHeader}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.businessContent}>
              <View style={styles.placeholderLogo}>
                <Ionicons name="business" size={40} color="#fff" />
              </View>
              <View style={styles.businessInfo}>
                <Text style={styles.businessName}>Business Name</Text>
                <Text style={styles.businessSubtitle}>Tap to refresh</Text>
              </View>
            </View>
          </LinearGradient>
        </View>
      );
    }

    return (
      <View style={styles.businessHeaderContainer}>
        <LinearGradient
          colors={['#667eea', '#764ba2']}
          style={styles.businessHeader}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.businessContent}>
            <View style={styles.logoContainer}>
              {businessProfile.logo ? (
                <Image 
                  source={{ uri: businessProfile.logo }} 
                  style={styles.businessLogo}
                  defaultSource={require('@/assets/images/scanner.png')}
                />
              ) : (
                <View style={styles.placeholderLogo}>
                  <Ionicons name="business" size={40} color="#fff" />
                </View>
              )}
              {profileLoading && (
                <View style={styles.refreshIndicator}>
                  <ActivityIndicator size="small" color="#fff" />
                </View>
              )}
            </View>
            <View style={styles.businessInfo}>
              <Text style={styles.businessName} numberOfLines={2}>
                {businessProfile.business_name}
              </Text>
              <Text style={styles.businessSubtitle}>Business Information</Text>
            </View>
          </View>
          
          {/* Decorative elements */}
          <View style={styles.decorativeCircle1} />
          <View style={styles.decorativeCircle2} />
        </LinearGradient>
      </View>
    );
  };

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {renderBusinessHeader()}
      
      <View style={styles.settingsContainer}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Business Settings</Text>
          
          <TouchableOpacity 
            style={styles.settingCard}
            onPress={() => dispatch(fetchBusinessProfile())}
          >
            <View style={styles.setting}>
              <View style={styles.settingLeft}>
                <Ionicons name="refresh-outline" size={24} color="#007AFF" />
                <Text style={styles.settingText}>Refresh Business Info</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#C7C7CC" />
            </View>
          </TouchableOpacity>
        </View>

        {/* <View style={styles.section}>
          <Text style={styles.sectionTitle}>App Preferences</Text>
          
          <View style={styles.settingCard}>
            <View style={styles.setting}>
              <View style={styles.settingLeft}>
                <Ionicons name="notifications-outline" size={24} color="#007AFF" />
                <Text style={styles.settingText}>Notifications</Text>
              </View>
              <Switch
                value={notifications}
                onValueChange={setNotifications}
                trackColor={{ false: '#E5E5EA', true: '#007AFF' }}
                thumbColor={notifications ? '#fff' : '#fff'}
                ios_backgroundColor="#E5E5EA"
              />
            </View>
          </View>
        </View> */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <LinearGradient
            colors={['#FF6B6B', '#FF5252']}
            style={styles.logoutGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Ionicons name="log-out-outline" size={24} color="#fff" />
            <Text style={styles.logoutText}>Log Out</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
  },
  businessHeaderContainer: {
    marginBottom: 20,
  },
  businessHeader: {
    paddingHorizontal: 20,
    paddingVertical: 30,
    paddingTop: 20,
    position: 'relative',
    overflow: 'hidden',
  },
  businessContent: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 2,
  },
  logoContainer: {
    position: 'relative',
    marginRight: 16,
  },
  businessLogo: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  placeholderLogo: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  refreshIndicator: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 4,
  },
  businessInfo: {
    flex: 1,
  },
  businessName: {
    fontSize: 24,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
    marginBottom: 4,
  },
  businessSubtitle: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255, 255, 255, 0.8)',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  loadingText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    marginTop: 12,
  },
  decorativeCircle1: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  decorativeCircle2: {
    position: 'absolute',
    bottom: -30,
    left: -30,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  settingsContainer: {
    paddingHorizontal: 16,
    paddingBottom: 30,
  },
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 22,
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 16,
    color: '#1C1C1E',
    paddingHorizontal: 4,
  },
  settingCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  setting: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  settingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingText: {
    fontSize: 17,
    fontFamily: 'Inter_500Medium',
    marginLeft: 12,
    color: '#1C1C1E',
  },
  settingValue: {
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    color: '#8E8E93',
    marginRight: 8,
  },
  logoutButton: {
    marginTop: 20,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#FF5252',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  logoutGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 20,
  },
  logoutText: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    marginLeft: 8,
  },
});