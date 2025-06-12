import NetInfo from '@react-native-community/netinfo';

export interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean;
  type: string;
}

// Check current network connectivity
export const checkNetworkConnectivity = async (): Promise<NetworkState> => {
  try {
    const netInfoState = await NetInfo.fetch();
    
    return {
      isConnected: netInfoState.isConnected ?? false,
      isInternetReachable: netInfoState.isInternetReachable ?? false,
      type: netInfoState.type || 'unknown'
    };
  } catch (error) {
    console.error('Network check failed:', error);
    return {
      isConnected: false,
      isInternetReachable: false,
      type: 'unknown'
    };
  }
};

// Subscribe to network state changes
export const subscribeToNetworkState = (callback: (state: NetworkState) => void) => {
  return NetInfo.addEventListener(state => {
    callback({
      isConnected: state.isConnected ?? false,
      isInternetReachable: state.isInternetReachable ?? false,
      type: state.type || 'unknown'
    });
  });
};

// Simple connectivity check
export const isOnline = async (): Promise<boolean> => {
  const networkState = await checkNetworkConnectivity();
  return networkState.isConnected && networkState.isInternetReachable;
};