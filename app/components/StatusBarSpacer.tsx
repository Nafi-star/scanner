import { Platform, StatusBar, View } from 'react-native';

export const StatusBarSpacer = () => {
  return (
    <View style={{ height: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }} />
  );
};
