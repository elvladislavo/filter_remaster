/* eltrace, React Native edition: the web app's GL pipeline on expo-gl, fed
   by VisionCamera or a video file, with the same filters, panels and words. */
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { boot } from './src/state/actions';
import { useApp } from './src/state/store';
import { Stage } from './src/ui/Stage';
import { Overlay } from './src/ui/Overlay';
import { Sheet } from './src/ui/Sheet';
import { CameraFeed } from './src/sources/CameraFeed';
import { VideoFileFeed } from './src/sources/VideoFileFeed';

function Feeds() {
  const mode = useApp((s) => s.mode);
  const gate = useApp((s) => s.gate);
  const facing = useApp((s) => s.facing);
  const fileUri = useApp((s) => s.fileUri);
  /* the camera lets go while the app is in the background */
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => sub.remove();
  }, []);
  if (gate) return null;
  if (mode === 'cam' && active) return <CameraFeed key={facing} />;
  if (mode === 'file' && fileUri) return <VideoFileFeed key={fileUri} uri={fileUri} />;
  return null;
}

export default function App() {
  useEffect(() => { boot(); }, []);
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="light" hidden />
        <Stage />
        <Feeds />
        <Overlay />
        <Sheet />
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: '#0A0A0B' } });
