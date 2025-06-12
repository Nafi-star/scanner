import { useState, useEffect } from 'react';
import { subscribeToNetworkState,checkNetworkConnectivity ,NetworkState } from '@/app/utils/networkUtils';

export const useNetworkStatus = () => {
  const [networkState, setNetworkState] = useState<NetworkState>({
    isConnected: true,
    isInternetReachable: true,
    type: 'unknown'
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check initial network state
    const checkInitialState = async () => {
      const initialState = await checkNetworkConnectivity();
      setNetworkState(initialState);
      setIsLoading(false);
    };

    checkInitialState();

    // Subscribe to network changes
    const unsubscribe = subscribeToNetworkState((state) => {
      setNetworkState(state);
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const isOnline = networkState.isConnected && networkState.isInternetReachable;

  return {
    isOnline,
    isConnected: networkState.isConnected,
    isInternetReachable: networkState.isInternetReachable,
    connectionType: networkState.type,
    isLoading
  };
};