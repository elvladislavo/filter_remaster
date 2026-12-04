/* The camera, with no preview of its own: VisionCamera hands every frame to a
   worklet as RGB bytes, already turned upright, and the worklet passes them to
   the JS thread where the GL engine uploads the newest one. */
import { useCallback, useEffect, useRef } from 'react';
import {
  CommonResolutions,
  useCamera,
  useCameraDevice,
  useCameraPermission,
  useFrameOutput,
} from 'react-native-vision-camera';
import { scheduleOnRN } from 'react-native-worklets';
import { cameraFailed, getEngine } from '../state/actions';
import { store, useApp } from '../state/store';
import { tr } from '../i18n';

/* a frame row can be padded past width * 4; the GL upload wants it packed */
function packRows(buf: ArrayBuffer, w: number, h: number, bpr: number): Uint8Array {
  const src = new Uint8Array(buf);
  if (bpr === w * 4) return src;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) out.set(src.subarray(y * bpr, y * bpr + w * 4), y * w * 4);
  return out;
}

export function CameraFeed() {
  const facing = useApp((s) => s.facing);
  const zoom = useApp((s) => s.zoom);
  const torch = useApp((s) => s.torch);
  const maxDim = useApp((s) => s.maxDim);
  const hw = useApp((s) => s.zoomHw);
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice(facing, { physicalDevices: ['wide-angle'] });
  const asked = useRef(false);

  useEffect(() => {
    if (hasPermission || asked.current) return;
    asked.current = true;
    if (!canRequestPermission) {
      cameraFailed(tr('Camera access was refused. Allow the camera for eltrace in Settings, then try again.'));
      return;
    }
    requestPermission().then((ok) => {
      if (!ok) cameraFailed(tr('Camera access was refused. Allow the camera for eltrace in Settings, then try again.'));
    });
  }, [hasPermission, canRequestPermission, requestPermission]);

  /* the lamp and the optical zoom only exist on some lenses */
  useEffect(() => {
    if (!device) return;
    store.set({
      hasTorch: !!device.hasTorch,
      zoomHw: device.maxZoom > 1 ? { min: Math.max(1, device.minZoom), max: device.maxZoom } : null,
      srcNote: { key: device.hasTorch
        ? 'Front / rear swaps the lens. Flashlight switches the camera lamp on and off.'
        : 'Front / rear swaps the lens. This camera has no lamp, so the flashlight button stays hidden.' },
    });
    return () => store.set({ hasTorch: false, torch: false, zoomHw: null });
  }, [device]);

  const deliver = useCallback((buf: ArrayBuffer, w: number, h: number, bpr: number, bgra: boolean) => {
    getEngine()?.pushFrame({ data: packRows(buf, w, h, bpr), w, h, swapRB: bgra });
  }, []);

  const frameOutput = useFrameOutput({
    targetResolution: maxDim <= 540 ? CommonResolutions.VGA_16_9 : CommonResolutions.HD_16_9,
    pixelFormat: 'rgb',
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame(frame) {
      'worklet';
      try {
        if (frame.isValid && frame.hasPixelBuffer) {
          /* copy out before the frame is handed back to the camera */
          const bytes = frame.getPixelBuffer().slice(0);
          scheduleOnRN(deliver, bytes, frame.width, frame.height, frame.bytesPerRow, frame.pixelFormat === 'rgb-bgra-8-bit');
        }
      } finally {
        frame.dispose();
      }
    },
  });

  const hwZoom = hw ? Math.min(hw.max, Math.max(hw.min, zoom)) : undefined;

  useCamera({
    isActive: hasPermission && !!device,
    device: device ?? facing,
    outputs: [frameOutput],
    mirrorMode: 'off',            // the source pass mirrors the front camera, as in the web app
    orientationSource: 'interface',
    zoom: hwZoom,
    torchMode: torch ? 'on' : 'off',
    onError: (e) => cameraFailed(tr('The camera did not start ({name}).', { name: e?.message || 'error' })),
  });

  return null;
}
