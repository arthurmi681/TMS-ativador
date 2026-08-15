import axios from 'axios';
import { API_BASE_URL } from './config';

export type ActivationResponse = {
  handoff_token: string;
  handoff_expires_at: string;
  trip_id: string;
  driver_id?: string | null;
  origin: string;
  destination: string;
  tracking_mode: string;
};

export type TrackerRelease = {
  package_name: string;
  version: string;
  download_url: string;
  sha256?: string | null;
};

function apiUrl(path: string) {
  if (!API_BASE_URL) throw new Error('URL da API não configurada');
  return `${API_BASE_URL}${path}`;
}

export async function consumeActivation(code: string, deviceIdentifier: string) {
  const { data } = await axios.post<ActivationResponse>(apiUrl('/api/tracker/activation/consume'), {
    activation_code: code,
    device_identifier: deviceIdentifier,
  }, { timeout: 15000 });
  return data;
}

export async function getTrackerRelease(handoffToken: string, deviceIdentifier: string) {
  const { data } = await axios.post<TrackerRelease>(apiUrl('/api/tracker/release'), {
    handoff_token: handoffToken,
    device_identifier: deviceIdentifier,
  }, { timeout: 15000 });
  return data;
}
