# eltrace — React Native

A React Native (Expo) rewrite of the eltrace web app in `../index.html`.

## What carried over unchanged

- **The whole render pipeline.** Source → motion estimate → trace (up to three stacked stages) → effects. Every GLSL shader is copied from the web app (`src/engine/shaders.ts`) and runs on `expo-gl` (OpenGL ES 3, the same GLSL ES 3.00 as WebGL2). There are two small edits, both marked `RN:`: frames arrive top row first, and camera frames may be BGRA.
- **All 24 built-in filters**, stacking rules, every Trace and Effects setting, auto freeze, Freeze / Burst / Clear (`src/engine/params.ts`, `src/engine/Engine.ts`).
- **The 12 languages**: the translation table is the web app's, word for word (`src/i18n/strings.json`).
- **Your own filters** (saved on the device) and **Copy as a link**, in the same `#c=` format.

## What is native now

| Web app | Here |
|---|---|
| `getUserMedia` + `<video>` | `react-native-vision-camera` v5. A frame output delivers upright RGB frames to a worklet, and the worklet hands them to the GL engine |
| `<video>` file playback | `@shopify/react-native-skia` `useVideo`. Each frame is drawn upright, shrunk to 1280 px at most, and read back |
| Canvas text for the ASCII glyphs | Pre-rendered atlas (`src/engine/atlas.ts`) |
| DOM UI | React Native components (`src/ui/`) |
| Download / share sheet | Saved to Photos with `expo-media-library`, or shared with `expo-sharing` |
| Pinch / wheel zoom | Pinch on the picture. The lens's optical zoom is used where the camera has it, and the picture is cropped for the rest |

## Not ported yet

- **Video recording of the filtered picture.** The web app used `MediaRecorder` on the canvas, and React Native has no equivalent. Recording needs a native encoder fed from the GL output, so the shutter takes **stills only**.
- **Playback speed for video files.** Skia's video player has no rate control.
- Sound recording and keyboard shortcuts both go with the two items above.

## Run it

VisionCamera, Skia and expo-gl are native modules, so this needs a **development build**. Expo Go will not run it.

```sh
cd native
npm install
npx expo prebuild          # generates ios/ and android/ (git-ignored)
npx expo run:ios --device  # or: npx expo run:android --device
```

The camera needs a physical device. A simulator has no camera, but "Continue without camera" and video files work there.

## Layout

```
App.tsx                    root: GL stage, picture sources, overlays, options sheet
src/engine/                shaders, parameters/filters, the GL engine, glyph atlas
src/sources/               CameraFeed (VisionCamera), VideoFileFeed (Skia)
src/state/                 store + every action a control can take
src/ui/                    Stage (GLView + pinch), Overlay (HUD, rail, dock, gate), Sheet (Options)
src/i18n/                  tr() and the translation table
```
