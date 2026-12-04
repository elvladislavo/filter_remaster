/* A video file from the library. Skia decodes it on the UI thread; each new
   frame is drawn upright into a small offscreen surface (large videos are
   shrunk to 1280 px first, as in the web app), read back as RGBA and passed to
   the GL engine on the JS thread. */
import { useCallback, useEffect } from 'react';
import { AlphaType, ColorType, Skia, useVideo } from '@shopify/react-native-skia';
import type { SkSurface } from '@shopify/react-native-skia';
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getEngine } from '../state/actions';
import { store, useApp } from '../state/store';

const VIDEO_MAX = 1280;

export function VideoFileFeed({ uri }: { uri: string }) {
  const paused = useApp((s) => s.filePaused);
  const seekTo = useApp((s) => s.seekTo);
  const pausedSV = useSharedValue(paused);
  const seekSV = useSharedValue<number | null>(null);
  const surf = useSharedValue<SkSurface | null>(null);

  const { currentFrame, currentTime, duration, rotation } = useVideo(uri, {
    paused: pausedSV, seek: seekSV, looping: true, volume: 0,
  });

  useEffect(() => { pausedSV.value = paused; }, [paused, pausedSV]);
  useEffect(() => {
    if (seekTo == null) return;
    seekSV.value = seekTo;
    store.set({ seekTo: null });
  }, [seekTo, seekSV]);
  useEffect(() => { store.set({ fileDuration: duration || 0 }); }, [duration]);

  const deliver = useCallback((px: Uint8Array, w: number, h: number, t: number) => {
    getEngine()?.pushFrame({ data: px, w, h, swapRB: false });
    store.set({ fileTime: t });
  }, []);

  useAnimatedReaction(
    () => currentFrame.value,
    (img) => {
      if (!img) return;
      const iw = img.width(), ih = img.height();
      const turn = rotation === 90 || rotation === 270;
      const vw = turn ? ih : iw, vh = turn ? iw : ih;
      const k = Math.min(1, VIDEO_MAX / Math.max(vw, vh));
      const w = Math.max(2, Math.round(vw * k)), h = Math.max(2, Math.round(vh * k));
      let s = surf.value;
      if (!s || s.width() !== w || s.height() !== h) {
        s = Skia.Surface.MakeOffscreen(w, h);
        surf.value = s;
      }
      if (!s) return;
      const c = s.getCanvas();
      c.save();
      /* turn the decoded picture upright about the centre */
      c.translate(w / 2, h / 2);
      c.rotate(rotation, 0, 0);
      const dw = turn ? h : w, dh = turn ? w : h;
      c.drawImageRect(img, Skia.XYWHRect(0, 0, iw, ih), Skia.XYWHRect(-dw / 2, -dh / 2, dw, dh), Skia.Paint());
      c.restore();
      s.flush();
      const snap = s.makeImageSnapshot();
      const px = snap.readPixels(0, 0, { width: w, height: h, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
      if (px && px instanceof Uint8Array) scheduleOnRN(deliver, px, w, h, currentTime.value);
    },
    [rotation],
  );

  return null;
}
