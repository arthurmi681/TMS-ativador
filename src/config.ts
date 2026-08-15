import Constants from 'expo-constants';

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiBaseUrl || ''
).replace(/\/$/, '');

export const TRACKER_PACKAGE = 'com.trackertms.tracker';
export const TRACKER_DEEP_LINK_SCHEME = 'trackertms-tracker';
