import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import * as SecureStore from 'expo-secure-store';
import * as ExpoLinking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { TRACKER_DEEP_LINK_SCHEME } from './src/config';
import { consumeActivation, getTrackerRelease } from './src/api';
import { getDeviceIdentifier } from './src/device';

const PENDING_HANDOFF_KEY = 'ativador:pending_handoff';
const PENDING_DEVICE_KEY = 'ativador:pending_device';

type ScreenState = 'waiting' | 'validating' | 'downloading' | 'installing' | 'ready' | 'error';

function extractCode(url: string) {
  try {
    const parsed = ExpoLinking.parse(url);
    const queryCode = parsed.queryParams?.code;
    if (typeof queryCode === 'string' && queryCode.length > 0) return queryCode;
  } catch {
    // Fallback below handles links received before Expo Linking is fully ready.
  }
  const marker = '/a/';
  const index = url.indexOf(marker);
  return index < 0 ? null : decodeURIComponent(url.slice(index + marker.length).split(/[?#]/)[0]);
}

const steps: Array<{ key: ScreenState; label: string }> = [
  { key: 'validating', label: 'Validar' },
  { key: 'downloading', label: 'Liberar' },
  { key: 'installing', label: 'Instalar' },
  { key: 'ready', label: 'Abrir Tracker' },
];

function stepIndex(state: ScreenState) {
  if (state === 'waiting' || state === 'error') return -1;
  return steps.findIndex((step) => step.key === state);
}

export default function App() {
  const [state, setState] = useState<ScreenState>('waiting');
  const [message, setMessage] = useState('Aguardando o link de ativação...');
  const [trip, setTrip] = useState<{ origin: string; destination: string } | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const running = useRef(false);

  useEffect(() => {
    const subscription = Linking.addEventListener('url', ({ url }) => {
      const code = extractCode(url);
      if (code) void activate(code);
    });
    void Linking.getInitialURL().then((url) => {
      const code = url ? extractCode(url) : null;
      if (code) void activate(code);
    });
    return () => subscription.remove();
  }, []);

  async function activate(code: string) {
    if (running.current) return;
    running.current = true;
    setPendingCode(code);
    setTrip(null);
    try {
      setState('validating');
      setMessage('Validando o link com o servidor...');
      const deviceIdentifier = await getDeviceIdentifier();
      const activation = await consumeActivation(code, deviceIdentifier);
      setTrip({ origin: activation.origin, destination: activation.destination });
      await SecureStore.setItemAsync(PENDING_HANDOFF_KEY, activation.handoff_token);
      await SecureStore.setItemAsync(PENDING_DEVICE_KEY, deviceIdentifier);

      setState('downloading');
      setMessage('Link confirmado. Liberando uma versão verificável do Tracker...');
      const release = await getTrackerRelease(activation.handoff_token, deviceIdentifier);
      const destination = `${FileSystem.cacheDirectory}tracker-tms-${release.version}.apk`;
      const download = await FileSystem.downloadAsync(release.download_url, destination);

      setState('installing');
      setMessage('Release baixado. Confirme a instalação do Tracker no Android.');
      const contentUri = await FileSystem.getContentUriAsync(download.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        type: 'application/vnd.android.package-archive',
        flags: 1 | 2,
      });
      setState('ready');
      setMessage('O Tracker está pronto. Abra-o para iniciar a operação.');
    } catch (error: any) {
      setState('error');
      setMessage(error?.response?.data?.detail || error?.message || 'Não foi possível ativar o dispositivo.');
    } finally {
      running.current = false;
    }
  }

  async function openTracker() {
    const handoff = await SecureStore.getItemAsync(PENDING_HANDOFF_KEY);
    const device = await SecureStore.getItemAsync(PENDING_DEVICE_KEY);
    if (!handoff || !device) {
      Alert.alert('Ativação não encontrada', 'Abra novamente o link enviado pela transportadora.');
      return;
    }
    const url = `${TRACKER_DEEP_LINK_SCHEME}://activate?handoff=${encodeURIComponent(handoff)}&device=${encodeURIComponent(device)}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Tracker não encontrado', 'Instale o Tracker e tente abrir novamente.');
    }
  }

  const busy = state === 'validating' || state === 'downloading' || state === 'installing';
  const currentStep = stepIndex(state);
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.topline}><View style={styles.brandLockup}><View style={styles.brandMark}><Text style={styles.brandMarkText}>T</Text></View><View><Text style={styles.brand}>Tracker<span>TMS</span></Text><Text style={styles.kicker}>SECURE ACTIVATOR</Text></View></View><Text style={styles.version}>ANDROID / SETUP</Text></View>
        <View style={styles.hero}><Text style={styles.eyebrow}>GATE DE ATIVAÇÃO</Text><Text style={styles.title}>{state === 'ready' ? 'O dispositivo está pronto.' : state === 'error' ? 'Vamos recuperar a ativação.' : 'Entre na operação com segurança.'}</Text><Text style={styles.subtitle}>{message}</Text></View>
        <View style={styles.stepRail} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: steps.length - 1, now: Math.max(currentStep, 0) }}><View style={styles.stepLine} />{steps.map((step, index) => { const done = currentStep > index || state === 'ready' && index === steps.length - 1; const active = currentStep === index; return <View key={step.key} style={styles.step}><View style={[styles.stepDot, done && styles.stepDone, active && styles.stepActive]}><Text style={styles.stepNumber}>{done ? '✓' : String(index + 1)}</Text></View><Text style={[styles.stepLabel, (active || done) && styles.stepLabelActive]}>{step.label}</Text></View>; })}</View>
        <View style={styles.card}><View style={styles.cardHeader}><View><Text style={styles.cardKicker}>CONTEXTO DA VIAGEM</Text><Text style={styles.cardTitle}>{trip ? 'Handoff confirmado' : 'Aguardando handoff'}</Text></View><View style={[styles.stateMark, state === 'error' ? styles.stateMarkError : state === 'ready' ? styles.stateMarkReady : styles.stateMarkNeutral]}><Text style={styles.stateMarkText}>{state === 'error' ? '!' : state === 'ready' ? '✓' : 'T'}</Text></View></View>{trip ? <><Text style={styles.tripLabel}>ROTA SOB CONTROLE</Text><Text style={styles.trip}>{trip.origin}  →  {trip.destination}</Text></> : <Text style={styles.message}>Abra o link enviado pela transportadora para validar este dispositivo e liberar somente o Tracker autorizado para a viagem.</Text>}{busy && <ActivityIndicator color="#B7F36B" size="small" style={styles.loader} />}</View>
        {(state === 'waiting' || state === 'error') && <Text style={styles.waitingHint}>O aplicativo não instala nada sem um link válido. Isso protege o dispositivo contra releases inesperados.</Text>}
        {(state === 'ready' || state === 'error') && pendingCode && <Pressable accessibilityRole="button" accessibilityLabel={state === 'ready' ? 'Abrir Tracker' : 'Tentar ativação novamente'} style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]} onPress={state === 'ready' ? openTracker : () => activate(pendingCode)}><Text style={styles.buttonText}>{state === 'ready' ? 'Abrir Tracker' : 'Tentar novamente'}</Text><Text style={styles.buttonArrow}>→</Text></Pressable>}
        <Text style={styles.footer}>A transportadora controla a viagem. Este app apenas valida, libera e entrega o Tracker autorizado.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#101615' },
  container: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 22, paddingBottom: 35 },
  topline: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 52 },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: { width: 38, height: 38, borderRadius: 2, backgroundColor: '#B7F36B', alignItems: 'center', justifyContent: 'center' },
  brandMarkText: { color: '#101615', fontSize: 24 },
  brand: { color: '#F5F1E8', fontSize: 17, fontWeight: '700' },
  kicker: { color: '#7C8B81', fontSize: 8, letterSpacing: 1.8, marginTop: 3 },
  version: { color: '#748279', fontSize: 8, letterSpacing: 1.1 },
  hero: { marginBottom: 35 },
  eyebrow: { color: '#B7F36B', fontSize: 9, letterSpacing: 2, fontWeight: '700', marginBottom: 12 },
  title: { color: '#F5F1E8', fontSize: 41, lineHeight: 46, fontWeight: '300', letterSpacing: -1.5 },
  subtitle: { color: '#A1AEA5', fontSize: 14, lineHeight: 21, marginTop: 15 },
  stepRail: { position: 'relative', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 29 },
  stepLine: { position: 'absolute', top: 12, left: 14, right: 14, height: 1, backgroundColor: 'rgba(245,241,232,.18)' },
  step: { alignItems: 'center', width: '25%', gap: 8 },
  stepDot: { width: 25, height: 25, borderRadius: 2, backgroundColor: '#27342F', borderWidth: 1, borderColor: '#506259', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  stepActive: { backgroundColor: '#B7F36B', borderColor: '#B7F36B' },
  stepDone: { backgroundColor: '#567C4A', borderColor: '#B7F36B' },
  stepNumber: { color: '#D4DED3', fontSize: 9, fontWeight: '800' },
  stepLabel: { color: '#748279', fontSize: 8, textTransform: 'uppercase', letterSpacing: .3 },
  stepLabelActive: { color: '#B7F36B' },
  card: { backgroundColor: '#17201E', borderWidth: 1, borderColor: 'rgba(245,241,232,.16)', borderRadius: 2, padding: 19 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 25 },
  cardKicker: { color: '#7D8B82', fontSize: 8, letterSpacing: 1.4, fontWeight: '700' },
  cardTitle: { color: '#F5F1E8', fontSize: 20, marginTop: 8, fontWeight: '400' },
  stateMark: { width: 30, height: 30, borderRadius: 2, alignItems: 'center', justifyContent: 'center' },
  stateMarkReady: { backgroundColor: 'rgba(183,243,107,.12)' },
  stateMarkError: { backgroundColor: 'rgba(248,117,107,.13)' },
  stateMarkNeutral: { backgroundColor: 'rgba(245,241,232,.08)' },
  stateMarkText: { color: '#B7F36B', fontSize: 15, fontWeight: '800' },
  tripLabel: { color: '#7D8B82', fontSize: 8, letterSpacing: 1.2, fontWeight: '700' },
  trip: { color: '#D8F7AD', fontSize: 16, lineHeight: 24, marginTop: 8 },
  message: { color: '#AAB7AE', fontSize: 13, lineHeight: 20 },
  loader: { alignSelf: 'flex-start', marginTop: 24 },
  waitingHint: { color: '#7D8B82', fontSize: 10, lineHeight: 16, marginTop: 18, textAlign: 'center' },
  button: { minHeight: 49, marginTop: 22, paddingHorizontal: 16, borderRadius: 2, backgroundColor: '#B7F36B', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttonPressed: { backgroundColor: '#D1FF9A' },
  buttonText: { color: '#101615', fontSize: 10, fontWeight: '800', letterSpacing: .7, textTransform: 'uppercase' },
  buttonArrow: { color: '#101615', fontSize: 22 },
  footer: { color: '#78867D', fontSize: 10, lineHeight: 16, textAlign: 'center', marginTop: 27, paddingHorizontal: 7 },
});
