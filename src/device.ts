import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

const DEVICE_ID_KEY = 'ativador:device_identifier';

export async function getDeviceIdentifier(): Promise<string> {
  const stored = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (stored) return stored;

  let androidId: string | null = null;
  try {
    androidId = Application.getAndroidId();
  } catch {
    androidId = null;
  }
  const identifier = androidId || `android-${Crypto.randomUUID()}`;
  await SecureStore.setItemAsync(DEVICE_ID_KEY, identifier);
  return identifier;
}

export async function getDeviceDetails() {
  return {
    device_identifier: await getDeviceIdentifier(),
    platform: 'android',
    manufacturer: Application.applicationName || 'Android',
    model: 'android-device',
  };
}
