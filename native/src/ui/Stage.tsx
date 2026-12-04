/* The picture: a full-screen GL view running the engine every frame, with
   pinch to zoom on top of it. */
import { useEffect, useRef } from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';
import { ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { Engine } from '../engine/Engine';
import { attachEngine, setZoom, showToast, takeShotRequest } from '../state/actions';
import { store } from '../state/store';
import { tr } from '../i18n';

async function keepPhoto(uri: string) {
  try {
    const p = await MediaLibrary.requestPermissionsAsync(true);
    if (p.granted) {
      await MediaLibrary.saveToLibraryAsync(uri);
      showToast(tr('Frame saved to Photos.'), tr('Save or share'), () => { Sharing.shareAsync(uri).catch(() => {}); });
      return;
    }
  } catch {}
  showToast(tr('Frame ready.'), tr('Save or share'), () => { Sharing.shareAsync(uri).catch(() => {}); });
}

export function Stage() {
  const raf = useRef(0);

  useEffect(() => () => { cancelAnimationFrame(raf.current); attachEngine(null); }, []);

  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    let engine: Engine;
    try {
      engine = new Engine(gl, {
        onFrozen: (v) => store.set({ frozen: v }),
        onPerf: ({ w, h, fps, mw, mh }) => store.set({ fps, perf: `${w}×${h}  ${fps} fps  motion ${mw}×${mh}` }),
      });
    } catch (err: any) {
      showToast(String(err?.message || err));
      return;
    }
    attachEngine(engine);

    const loop = () => {
      raf.current = requestAnimationFrame(loop);
      const s = store.get();
      const hw = s.mode === 'cam' && s.zoomHw ? Math.min(s.zoomHw.max, Math.max(s.zoomHw.min, s.zoom)) : 1;
      engine.render({
        P: s.P, stack: s.stack, mode: s.mode, mirror: s.mirror,
        zoomDigital: s.zoom / hw, maxDim: s.maxDim, fastMotion: s.fastMotion, filePaused: s.filePaused,
      });
      if (takeShotRequest()) {
        GLView.takeSnapshotAsync(gl, { format: 'png' })
          .then((snap) => keepPhoto(typeof snap.uri === 'string' ? snap.uri : String(snap.localUri)))
          .catch((e) => showToast(tr('Could not save the frame: {err}', { err: String(e?.message || e) })));
      }
      gl.endFrameEXP();
    };
    loop();
  };

  /* two fingers zoom, as in the web app */
  const pinch = useRef({ start: 0, from: 1 });
  const spread = (e: GestureResponderEvent) => {
    const t = e.nativeEvent.touches;
    if (t.length < 2) return 0;
    return Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
  };

  return (
    <View
      style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={(e) => e.nativeEvent.touches.length >= 2}
      onMoveShouldSetResponder={(e) => e.nativeEvent.touches.length >= 2}
      onResponderGrant={(e) => { pinch.current = { start: spread(e), from: store.get().zoom }; }}
      onResponderMove={(e) => {
        const d = spread(e);
        if (!d) return;
        if (!pinch.current.start) { pinch.current = { start: d, from: store.get().zoom }; return; }
        setZoom(pinch.current.from * d / pinch.current.start);
      }}
      onResponderRelease={() => { pinch.current.start = 0; }}
      onResponderTerminate={() => { pinch.current.start = 0; }}
    >
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
    </View>
  );
}
