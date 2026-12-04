/* GLSL from the web app (index.html), unchanged except where marked RN. */
/* eslint-disable */
export const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){
  vUv = aPos;
  gl_Position = vec4(aPos * 2.0 - 1.0, 0.0, 1.0);
}`;

export const COMMON = `
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p){
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
`;

export const FS_SOURCE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex;
uniform float uMode;      // 0 = external video, 1 = no picture (dark)
uniform float uMirror;
uniform float uZoom;
uniform float uSrcAspect;
uniform float uDstAspect;
uniform float uTime;
uniform float uSwapRB;    // RN: camera frames can arrive as BGRA
` + COMMON + `
void main(){
  vec2 uv = vUv;
  if (uMirror > 0.5) uv.x = 1.0 - uv.x;
  uv = (uv - 0.5) / max(uZoom, 1.0) + 0.5;   // digital zoom, centred
  if (uMode < 0.5){
    vec2 sc = (uSrcAspect > uDstAspect)
      ? vec2(uDstAspect / uSrcAspect, 1.0)
      : vec2(1.0, uSrcAspect / uDstAspect);
    uv = (uv - 0.5) * sc + 0.5;
    /* RN: frames are uploaded top row first, so read them upside down */
    uv = clamp(uv, 0.0, 1.0);
    vec3 c = texture(uTex, vec2(uv.x, 1.0 - uv.y)).rgb;
    fragColor = vec4(uSwapRB > 0.5 ? c.bgr : c, 1.0);
  } else {
    fragColor = vec4(0.039, 0.039, 0.043, 1.0);   // no picture: the app's own ink, never a pattern
  }
}`;

export const FS_COPY = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex;
void main(){ fragColor = vec4(texture(uTex, vUv).rgb, 1.0); }`;

export const FS_MOTION = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uCur;
uniform sampler2D uPrev;
uniform vec2  uTexel;     // 1 / source size
uniform float uBlock;     // block size, px
uniform float uSearch;    // search radius, px
uniform float uMode;      // 0 = block search, 1 = gradient
` + COMMON + `
void main(){
  vec2 h = uBlock * uTexel * 0.25;
  vec2 taps[4];
  taps[0] = vec2(-h.x, -h.y);
  taps[1] = vec2( h.x, -h.y);
  taps[2] = vec2(-h.x,  h.y);
  taps[3] = vec2( h.x,  h.y);

  float zero = 0.0;
  for (int k = 0; k < 4; k++){
    zero += abs(luma(texture(uCur, vUv + taps[k]).rgb) - luma(texture(uPrev, vUv + taps[k]).rgb));
  }
  zero *= 0.25;

  vec2 best = vec2(0.0);

  if (uMode < 0.5){
    float bestSad = 1e9;
    float step9 = uSearch * 0.25;
    for (int n = 0; n < 81; n++){
      int i = n / 9;
      int j = n - i * 9;
      vec2 off = (vec2(float(i), float(j)) - 4.0) * step9;
      float sad = 0.0;
      for (int k = 0; k < 4; k++){
        vec3 a = texture(uCur,  vUv + taps[k]).rgb;
        vec3 b = texture(uPrev, vUv + taps[k] + off * uTexel).rgb;
        sad += abs(a.r - b.r) + abs(a.g - b.g) + abs(a.b - b.b);
      }
      sad += length(off) * 0.004;      // bias toward the null vector
      if (sad < bestSad){ bestSad = sad; best = off; }
    }
  } else {
    float dt = luma(texture(uCur, vUv).rgb) - luma(texture(uPrev, vUv).rgb);
    vec2 s = uBlock * uTexel * 0.5;
    float dx = luma(texture(uCur, vUv + vec2(s.x, 0.0)).rgb) - luma(texture(uCur, vUv - vec2(s.x, 0.0)).rgb);
    float dy = luma(texture(uCur, vUv + vec2(0.0, s.y)).rgb) - luma(texture(uCur, vUv - vec2(0.0, s.y)).rgb);
    vec2 g = vec2(dx, dy);
    best = clamp(-dt * g / (dot(g, g) + 0.004) * uBlock * 0.5, -uSearch, uSearch);
  }

  fragColor = vec4(best / (2.0 * uSearch) + 0.5, clamp(zero, 0.0, 1.0), 1.0);
}`;

export const FS_MOSH = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uSrc;
uniform sampler2D uAcc;
uniform sampler2D uMotion;
uniform sampler2D uRef;
uniform sampler2D uPrev;          // the previous camera frame
uniform sampler2D uHist;          // Strata: 24 past frames tiled 6 x 4 in one texture
uniform vec2  uHistPad;
uniform vec2  uMotionSize;        // size of the motion field, in blocks
uniform vec2  uAccSize;           // size of the accumulator, in px
uniform float uHistHead, uHistStep;
uniform vec2  uTexel;
uniform vec2  uResolution;
uniform float uSearch;
uniform float uBlock;
uniform float uMotionScale;
uniform float uPersistence;
uniform float uThreshold;
uniform float uDecay;
uniform float uFrozen;
uniform float uBurst;
uniform float uTime;
uniform float uEnabled;
uniform float uMoshMode;   // 0 classic 1 melt 2 bloom 3 fluid 4 horizontal 5 damage 6 chroma 7 vectors 8 warp
uniform float uChaos;
uniform float uPush;
uniform float uFlicker;
uniform float uSoften;
uniform float uDt;       // seconds since the last frame
` + COMMON + `
/* Mode 8. Every other mode pushes the picture along motion it measured.
   This one pushes it along drifting noise instead, so the image reinvents
   itself rather than following anything: the look of early generated video. */
vec3 warpLook(vec3 cur){
  float asp = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = vUv * vec2(asp, 1.0);

  /* the noise seed only moves in steps, and that step is the flicker */
  float sf = floor(uTime * mix(0.8, 26.0, uFlicker));

  vec2 w1 = vec2(fbm(p * 2.5 + sf * 1.7 + uTime * 0.15),
                 fbm(p * 2.5 + 5.2 - sf * 1.3 - uTime * 0.12)) - 0.5;
  vec2 w2 = vec2(fbm(p * 4.0 + w1 * 3.0 + sf),
                 fbm(p * 4.0 + w1 * 3.0 + 9.1 + sf)) - 0.5;
  vec2 jump = (hash22(vec2(sf + 7.0, sf + 9.0)) - 0.5) * uFlicker * 0.02;
  vec2 off  = (w1 * 0.6 + w2 * 0.4) * uMotionScale * 0.05 + jump;

  /* a soft read: this blur is the whole of the mushy end of the look */
  float r = uSoften * 0.02 + 0.0015;
  vec2 su = clamp(vUv + off, 0.0, 1.0);
  vec3 cam = texture(uSrc, su).rgb * 0.4
           + texture(uSrc, clamp(su + vec2(r, 0.0), 0.0, 1.0)).rgb * 0.15
           + texture(uSrc, clamp(su - vec2(r, 0.0), 0.0, 1.0)).rgb * 0.15
           + texture(uSrc, clamp(su + vec2(0.0, r), 0.0, 1.0)).rgb * 0.15
           + texture(uSrc, clamp(su - vec2(0.0, r), 0.0, 1.0)).rgb * 0.15;

  /* Freeze still means freeze here: hold the reference and let the noise drag it */
  cam = mix(cam, texture(uRef, su).rgb, uFrozen);

  /* per-seed colour jitter: the frame-to-frame instability of the real thing */
  vec3 jit = vec3(hash11(sf), hash11(sf + 1.3), hash11(sf + 2.7)) - 0.5;
  cam = cam * (1.0 + jit * uFlicker * 0.55) + (hash11(sf + 4.0) - 0.5) * uFlicker * 0.14;

  /* hallucination: ridged noise finds seams and paints invented colour into them */
  float l = luma(cam);
  float rid = 1.0 - abs(fbm(p * 9.0 + w2 * 4.0 + sf * 0.5) * 2.0 - 1.0);
  rid = pow(rid, 6.0);
  vec3 pal = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + sf * 0.13 + l * 1.5));
  cam = mix(cam, pal, clamp(rid * uChaos * 0.7, 0.0, 1.0));

  /* trails crawl outward, because the feedback is read from a drifting zoom */
  float a = 0.006 * uPush * sin(uTime * 0.3 + 1.0);
  vec2 q = vUv - 0.5;
  q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
  q *= 1.0 - 0.014 * uPush;
  vec3 prev = texture(uAcc, clamp(q + 0.5 + off * 0.5, 0.0, 1.0)).rgb;

  return clamp(mix(cam, prev, uPersistence * 0.93), 0.0, 1.0);
}
/* one past frame from the Strata ring, which is tiled 6 across, 4 down */
vec3 histAt(float layer){
  float row = floor((layer + 0.5) / 6.0), col = layer - row * 6.0;
  vec2 inner = clamp(vUv, uHistPad, 1.0 - uHistPad);
  return texture(uHist, (vec2(col, row) + inner) / vec2(6.0, 4.0)).rgb;
}
/* Burst: blocks and lines torn sideways, re-rolled many times a second */
vec2 burstTear(){
  vec2 rb = hash22(floor(vUv * uResolution / max(uBlock, 4.0)) + floor(uTime * 18.0) * 7.13);
  vec2 o = (rb - 0.5) * uBurst * vec2(0.16, 0.05);
  o.x += (hash11(floor(vUv.y * uResolution.y / 9.0) + floor(uTime * 11.0)) - 0.5) * uBurst * 0.12;
  return o;
}
void main(){
  vec3 cur = texture(uSrc, vUv).rgb;
  if (uEnabled < 0.5){ fragColor = vec4(cur, 1.0); return; }

  float md = uMoshMode;
  /* the styles from Flicker on do not drag blocks by motion, so Burst would
     only hold them still: shred the held picture through the feedback instead,
     the way it shreds Trace, with the same slight pull back to the frozen frame */
  if (md > 7.5 && uBurst > 0.001){
    vec3 torn = texture(uAcc, clamp(vUv + burstTear(), 0.0, 1.0)).rgb;
    fragColor = vec4(mix(torn, texture(uRef, vUv).rgb, 0.05), 1.0); return;
  }
  /* light paint: anything brighter than the live picture stays and fades
     slowly, so a moving light draws a line. Freeze stops the fading. */
  if (md > 8.5 && md < 9.5){
    vec3 prev = texture(uAcc, vUv).rgb * mix(mix(0.90, 0.995, uPersistence), 1.0, uFrozen);
    fragColor = vec4(mix(cur, prev, step(luma(cur) + 0.02, luma(prev))), 1.0); return;
  }
  /* codec view, the way ffmpeg draws it (codecview=mv, debug vis_mb_type):
     every macroblock gets an arrow for the vector the estimator found, and
     blocks that changed too much to predict are flagged as intra */
  if (md > 18.5 && md < 19.5){
    vec3 c = mix(cur, texture(uRef, vUv).rgb, uFrozen);
    vec2 px = vUv * uResolution;
    float B = max(uBlock, 4.0);
    vec2 ms = uMotionSize;
    vec2 cell = floor(px / B);
    vec4 mc = texture(uMotion, (clamp(cell, vec2(0.0), ms - 1.0) + 0.5) / ms);
    float intra = step(max(uThreshold, 0.02) * 2.0, mc.b);
    vec2 f = px - cell * B;
    float edge = step(min(min(f.x, f.y), min(B - f.x, B - f.y)), 0.75);
    c = mix(c, vec3(1.0, 0.18, 0.12), intra * (0.18 + 0.5 * edge));
    c = mix(c, c * 0.6, edge * 0.35);
    float ink = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
      vec2 n = cell + vec2(float(i), float(j));
      vec4 mn = texture(uMotion, (clamp(n, vec2(0.0), ms - 1.0) + 0.5) / ms);
      vec2 v = -(mn.rg - 0.5) * 2.0 * uSearch * uMotionScale;   // where the block went, px
      float lv = length(v);
      if (lv < 0.75 || mn.b < 0.012) continue;   // skipped block: nothing to draw
      vec2 a = (n + 0.5) * B, b = a + v;
      vec2 pa = px - a, ba = b - a;
      float dl = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
      /* arrowhead: two short barbs folded back from the tip */
      vec2 u = ba / lv, w = vec2(-u.y, u.x);
      float hb = min(4.0, lv * 0.5);
      vec2 h1 = -u * hb + w * hb * 0.6, h2 = -u * hb - w * hb * 0.6, pb = px - b;
      float d1 = length(pb - h1 * clamp(dot(pb, h1) / dot(h1, h1), 0.0, 1.0));
      float d2 = length(pb - h2 * clamp(dot(pb, h2) / dot(h2, h2), 0.0, 1.0));
      ink = max(ink, 1.0 - smoothstep(0.5, 1.4, min(dl, min(d1, d2))));
    }
    c = mix(c, vec3(0.78, 1.0, 0.24), ink);
    fragColor = vec4(c, 1.0); return;
  }
  /* 21 mildew: each pixel keeps a freshness in alpha (1 = fresh, so a cleared
     buffer starts clean). Stillness lowers it a step at a time, stochastically
     so 8 bits can count slowly; motion resets it. Rot is the room drawn as
     posterised olive blocks with mould specks. */
  if (md > 20.5 && md < 21.5){
    vec4 prev = texture(uAcc, vUv);
    vec3 base = mix(cur, texture(uRef, vUv).rgb, uFrozen);
    float fr = prev.a;
    float rate = uDt / mix(0.6, 5.0, uPersistence) * 255.0;
    if (hash12(vUv * uResolution + fract(uTime * 7.31) * 913.0) < rate * (1.0 - uFrozen)) fr -= 1.0 / 255.0;
    if (texture(uMotion, vUv).b > max(uThreshold, 0.02)) fr = 1.0;
    float B = max(uBlock, 4.0);
    vec2 cell = floor(vUv * uResolution / B);
    float L = floor(luma(texture(uSrc, (cell + 0.5) * B / uResolution).rgb) * 4.0 + 0.5) / 4.0;
    vec3 rot = vec3(L * 0.59 + 0.16, L * 0.65 + 0.19, L * 0.37 + 0.09);
    float amt = smoothstep(0.05, 0.7, 1.0 - fr);
    rot *= 1.0 - 0.45 * step(hash12(floor(vUv * uResolution / 2.0) + floor(uTime * 0.5)), amt * 0.12);
    vec2 f = fract(vUv * uResolution / B);
    rot *= 1.0 - 0.3 * amt * step(min(f.x, f.y), 1.0 / B);
    fragColor = vec4(mix(base, rot, amt), clamp(fr, 0.0, 1.0)); return;
  }
  /* 24 strata: six bands, each read from a further slot of the frame ring */
  if (md > 23.5 && md < 24.5){
    float yb = (1.0 - vUv.y) * 6.0, band = floor(yb);
    vec3 c = band < 0.5 ? mix(cur, texture(uRef, vUv).rgb, uFrozen)
           : histAt(mod(uHistHead - band * uHistStep + 96.0, 24.0));
    if (band > 0.5 && fract(yb) * uResolution.y / 6.0 < 1.0) c = vec3(0.04);
    fragColor = vec4(c, 1.0); return;
  }
  /* 25 contour ink: moving edges are stamped in a hue that cycles, and fade.
     Ink strength lives in alpha (inverted, so a clear means no ink); its
     colour is recovered from last frame's composite */
  if (md > 24.5 && md < 25.5){
    vec4 prev = texture(uAcc, vUv);
    float dim = 0.36;
    vec3 base = mix(cur, texture(uRef, vUv).rgb, uFrozen) * dim;
    vec3 pbase = mix(texture(uPrev, vUv).rgb, texture(uRef, vUv).rgb, uFrozen) * dim;
    float ia = 1.0 - prev.a;
    vec3 ink = ia > 0.04 ? clamp((prev.rgb - pbase * (1.0 - ia)) / ia, 0.0, 1.0) : vec3(0.0);
    ia = ia > 0.04 ? ia * mix(1.0, pow(mix(0.95, 0.995, uPersistence), uDt * 60.0), 1.0 - uFrozen) : 0.0;
    /* edges are looked for around the pixel too, so lines come out a few
       pixels thick and read at phone size */
    float e = 0.0, mo = 0.0;
    for (int k = 0; k < 5; k++){
      vec2 o = k == 0 ? vec2(0.0) : (k == 1 ? vec2(2.0, 0.0) : (k == 2 ? vec2(-2.0, 0.0) : (k == 3 ? vec2(0.0, 2.0) : vec2(0.0, -2.0))));
      vec2 q = vUv + o * uTexel;
      vec2 tx = uTexel * 1.5;
      float gx = luma(texture(uSrc, q + vec2(tx.x, 0.0)).rgb) - luma(texture(uSrc, q - vec2(tx.x, 0.0)).rgb);
      float gy = luma(texture(uSrc, q + vec2(0.0, tx.y)).rgb) - luma(texture(uSrc, q - vec2(0.0, tx.y)).rgb);
      e = max(e, abs(gx) + abs(gy));
      mo = max(mo, texture(uMotion, q).b);
    }
    if (uFrozen < 0.5 && e > mix(0.3, 0.07, uChaos) && mo > 0.025){
      ink = 0.55 + 0.55 * cos(6.2831853 * (uTime * 0.08 + vec3(0.0, 0.33, 0.67)));
      ia = 1.0;
    }
    /* a soft glow around fresh ink */
    ink = clamp(ink * 1.15, 0.0, 1.0);
    fragColor = vec4(mix(base, ink, ia), 1.0 - ia); return;
  }
  /* 28 codec tide: the block size swells and shrinks on a slow wave; a block
     only refreshes when its content moved on, so stale blocks linger */
  if (md > 27.5 && md < 28.5){
    vec3 prev = texture(uAcc, vUv).rgb;
    if (uFrozen > 0.5){ fragColor = vec4(prev, 1.0); return; }
    float per = mix(18.0, 4.0, uPush * 0.5 + 0.5);
    float B = floor(mix(2.0, max(uBlock, 4.0) + 0.99, 0.5 - 0.5 * cos(6.2831853 * uTime / per)));
    vec2 c0 = floor(vUv * uResolution / B) * B;
    vec3 avg = (texture(uSrc, (c0 + B * vec2(0.25, 0.25)) / uResolution).rgb
              + texture(uSrc, (c0 + B * vec2(0.75, 0.25)) / uResolution).rgb
              + texture(uSrc, (c0 + B * vec2(0.25, 0.75)) / uResolution).rgb
              + texture(uSrc, (c0 + B * vec2(0.75, 0.75)) / uResolution).rgb) * 0.25;
    vec3 pb = texture(uAcc, (c0 + 0.5 * B) / uResolution).rgb;
    bool fresh = dot(abs(avg - pb), vec3(0.3333)) > mix(0.02, 0.12, uChaos) || B < 3.5 || dot(prev, vec3(1.0)) < 0.004;
    fragColor = vec4(fresh ? avg : prev, 1.0); return;
  }
  /* 29 psychedelic: the picture breathes and crawls, folds into a slowly
     turning kaleidoscope, its colour flows along brightness, faint lattices
     surface on it, movement leaves rainbow halos, and everything pours out
     through a feedback tunnel. Style amount is the depth of the trip, Drift
     the kaleidoscope, Drag distance the breathing, Flicker the colour speed */
  if (md > 28.5 && md < 29.5){
    float asp = uResolution.x / max(uResolution.y, 1.0);
    vec2 A = vec2(asp, 1.0);
    vec2 p = (vUv - 0.5) * A;
    float r = length(p), a = atan(p.y, p.x);
    float seg = 6.2831853 / 6.0;
    float af = abs(mod(a + uTime * 0.05, seg) - seg * 0.5);
    float kal = clamp(uPush, 0.0, 1.0) * (0.55 + 0.45 * sin(uTime * 0.17));
    vec2 q = mix(p, vec2(cos(af), sin(af)) * r, kal);
    q *= 1.0 - sin(uTime * 1.1) * 0.035 * uMotionScale * (1.0 - smoothstep(0.0, 0.9, r));
    vec2 w1 = vec2(fbm(q * 3.0 + uTime * 0.12), fbm(q * 3.0 + 7.3 - uTime * 0.1)) - 0.5;
    vec2 w2 = vec2(fbm(q * 7.0 + w1 * 2.0 + uTime * 0.3), fbm(q * 7.0 + w1 * 2.0 + 3.1)) - 0.5;
    q += (w1 * 0.03 + w2 * 0.012) * (0.15 + uChaos);
    vec2 su = clamp(q / A + 0.5, 0.0, 1.0);
    vec2 ca = normalize(p + 1e-4) * 0.004 * (0.3 + uChaos * 2.5);
    vec3 cam = vec3(texture(uSrc, clamp(su + ca, 0.0, 1.0)).r, texture(uSrc, su).g, texture(uSrc, clamp(su - ca, 0.0, 1.0)).b);
    cam = mix(cam, texture(uRef, su).rgb, uFrozen);
    float l = luma(cam);
    vec3 hue = 0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + l * 1.6 + uTime * mix(0.03, 0.25, uFlicker) + r * 0.6));
    cam = mix(cam, hue * (0.35 + 0.9 * l), 0.12 + 0.75 * uChaos);
    cam = mix(vec3(luma(cam)), cam, 1.0 + 0.5 * uChaos);
    float ang = uTime * 0.04;
    vec2 g = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * q * 14.0;
    float lat = abs(sin(g.x) * sin(g.y) + 0.5 * sin(g.x * 0.5 + g.y * 0.866 + uTime));
    float rid = pow(1.0 - abs(fbm(q * 8.0 + w2 * 3.0 + uTime * 0.2) * 2.0 - 1.0), 5.0);
    cam += hue.gbr * (smoothstep(0.85, 1.0, lat) * 0.25 + rid * 0.35) * uChaos;
    float mv = texture(uMotion, vUv).b;
    cam += (0.5 + 0.5 * cos(6.2831853 * (vec3(0.0, 0.33, 0.67) + uTime * 0.5 + r * 3.0))) * smoothstep(0.03, 0.2, mv) * (0.15 + 0.5 * uChaos);
    float tr = 0.004 * sin(uTime * 0.21) + 0.003;
    vec2 pq = mat2(cos(tr), -sin(tr), sin(tr), cos(tr)) * p * 0.985;
    vec3 prev = texture(uAcc, clamp(pq / A + 0.5, 0.0, 1.0)).rgb;
    if (dot(prev, vec3(1.0)) < 0.004) prev = cam;
    fragColor = vec4(clamp(mix(cam, prev, uPersistence * 0.9), 0.0, 1.0), 1.0); return;
  }
  /* marble: paper marbling, after Jaffer's mathematical marbling. The
     accumulator is the bath. Each frame it is pulled back through three exact
     inverse maps: the hand is the stylus (measured motion drags the ink), a
     comb of tine lines rakes it, z*lambda/(d+lambda) along the stroke, and ink
     drops land and spread, pushing everything out by
     P' = C + (P-C)*sqrt(1 + r^2/|P-C|^2). The ink is the room's own colour.
     Freeze stops the drops and the comb; the stylus keeps working. */
  if (md > 16.5 && md < 17.5){
    float asp = uResolution.x / max(uResolution.y, 1.0);
    vec2 A = vec2(asp, 1.0);
    vec2 p = vUv * A;
    float run = 1.0 - uFrozen;

    /* stylus: smoothed motion, so a hand pulls a ribbon rather than blocks */
    vec2 ms = 2.0 / uMotionSize;
    vec4 m = (texture(uMotion, vUv)
       + texture(uMotion, vUv + vec2(ms.x, 0.0)) + texture(uMotion, vUv - vec2(ms.x, 0.0))
       + texture(uMotion, vUv + vec2(0.0, ms.y)) + texture(uMotion, vUv - vec2(0.0, ms.y))) * 0.2;
    p += (m.rg - 0.5) * 2.0 * uSearch * uMotionScale * uTexel * A;

    /* comb: strokes alternate across and down, and turn back every second
       pass, which is what folds drops into chevrons and nonpareil */
    float sk = floor(uTime / 2.5);
    float across = 1.0 - mod(sk, 2.0);
    float dir = mod(floor(sk * 0.5), 2.0) < 0.5 ? 1.0 : -1.0;
    float spacing = 0.14, lam = 0.018;
    float coord = across > 0.5 ? p.y : p.x;
    float d = abs(fract(coord / spacing + 0.5) - 0.5) * spacing;
    float z = uChaos * 0.36 * uDt * run * dir * lam / (d + lam);
    p -= across > 0.5 ? vec2(z, 0.0) : vec2(0.0, z);
    /* drift: a slow wavy comb on top */
    p.x -= uPush * 0.18 * uDt * run * sin(p.y * 25.0 + uTime * 0.7);

    /* ink drop: three drops share each centre, so they stack into rings.
       Growing by r each frame adds area, so the drop reaches R by the end of
       its slot whatever the frame rate */
    float T = 1.1;
    float di = floor(uTime / T);
    vec2 C = (0.12 + 0.76 * hash22(vec2(floor(di / 3.0), 4.1))) * A;
    float R = 0.04 + 0.05 * hash11(di * 1.7 + 0.3);
    float r = R * sqrt(uDt / T) * run;
    vec2 q = p - C;
    float L = length(q);
    vec3 c;
    if (L < r){
      vec3 ink = texture(uSrc, 0.1 + 0.8 * hash22(vec2(di * 3.3 + 1.0, 2.2))).rgb;
      /* translucent ink: the drop is tinted picture, not a flat disc */
      c = mix(cur, clamp(mix(vec3(luma(ink)), ink, 1.6), 0.0, 1.0), 0.6);
    } else {
      if (r > 0.0) p = C + q * sqrt(1.0 - r * r / (L * L));
      vec2 su = clamp(p / A, 0.0, 1.0);
      c = texture(uAcc, su).rgb;
      /* after a clear the bath is black: float the live picture on it first */
      if (dot(c, vec3(1.0)) < 0.004) c = texture(uSrc, su).rgb;
    }
    /* the room keeps surfacing through the pattern, at a rate in seconds,
       so marbling reads as a skin on the picture rather than replacing it */
    c = mix(c, cur, (1.0 - exp(-mix(0.6, 4.0, 1.0 - uPersistence) * uDt)) * run);
    fragColor = vec4(c, 1.0); return;
  }
  /* modes 11-16 all keep time in the accumulator; Freeze holds each one still */
  if (md > 10.5){
    vec4 prev = texture(uAcc, vUv);
    if (uFrozen > 0.5){ fragColor = prev; return; }
    float moving = smoothstep(0.06, 0.25, texture(uMotion, vUv).b);
    vec4 c = vec4(cur, 1.0);
    if (md < 11.5){
      /* echo: whatever moves is stamped as a copy every 0.4 s. Alpha below 0.5
         marks a copy (a cleared buffer reads 1 = live), so the copy survives
         the subject walking away, then ages back into the live picture */
      c = prev.a < 0.5 ? vec4(mix(prev.rgb, cur, 0.015), prev.a + 0.006) : vec4(cur, 1.0);
      if (fract(uTime / 0.4) < 0.3 && moving > 0.5) c = vec4(cur, 0.0);
    } else if (md < 13.5){
      /* ghost: the room sinks to a dim, cold monochrome you can still read;
         whatever moves shows in full colour and leaves a fading trail. The
         movement mask is widened so whole shapes light up, not just edges */
      vec2 ms = 1.0 / uMotionSize;
      float mv = max(max(texture(uMotion, vUv).b,
                         max(texture(uMotion, vUv + vec2(ms.x, 0.0)).b, texture(uMotion, vUv - vec2(ms.x, 0.0)).b)),
                     max(texture(uMotion, vUv + vec2(0.0, ms.y)).b, texture(uMotion, vUv - vec2(0.0, ms.y)).b));
      float lit = smoothstep(0.04, 0.2, mv);
      vec3 room = vec3(0.62, 0.70, 0.80) * pow(luma(cur), 1.1) * 0.55;
      c = vec4(max(max(room, prev.rgb * mix(0.85, 0.98, uPersistence)), cur * lit * 1.15), 1.0);
    } else if (md < 14.5){
      /* drip: light falls, each pixel taking the brighter of itself and what
         was just above it, so bright things run down in streaks */
      float ts = uAccSize.y;
      vec3 above = texture(uAcc, vUv + vec2(0.0, 1.5 * (1.0 + uMotionScale) / ts)).rgb * mix(0.95, 0.995, uPersistence);
      c = vec4(mix(cur, above, step(0.3, luma(above)) * step(luma(cur) + 0.03, luma(above))), 1.0);
    } else {
      /* long exposure starts from the live picture, not the black of a cleared buffer */
      if (dot(prev.rgb, vec3(1.0)) < 0.004) prev.rgb = cur;
    }
    if (md > 15.5){
      /* long exposure: a running average, like a slow shutter */
      c = vec4(mix(prev.rgb, cur, mix(0.2, 0.01, uPersistence)), 1.0);
    }
    fragColor = c; return;
  }
  /* slit-scan: the picture scrolls left and only the centre column of the
     camera is written at the right edge, so time runs across the frame.
     Drag distance sets the speed; Freeze stops the scroll. */
  if (md > 9.5){
    float st = (1.0 + uMotionScale * 1.5) / uAccSize.x * (1.0 - uFrozen);
    vec3 c = vUv.x > 1.0 - max(st, 1e-4) ? texture(uSrc, vec2(0.5, vUv.y)).rgb
                                         : texture(uAcc, vUv + vec2(st, 0.0)).rgb;
    /* after a clear the buffer is black: show the live picture until the scan arrives */
    if (dot(c, vec3(1.0)) < 0.004) c = cur;
    fragColor = vec4(c, 1.0); return;
  }
  if (md > 7.5){ fragColor = vec4(warpLook(cur), 1.0); return; }

  /* fluid: average the vector field so the flow turns liquid */
  vec4 m;
  if (md > 2.5 && md < 3.5){
    vec2 ms = (1.0 + uChaos * 2.0) / uMotionSize;
    m = (texture(uMotion, vUv)
       + texture(uMotion, vUv + vec2(ms.x, 0.0)) + texture(uMotion, vUv - vec2(ms.x, 0.0))
       + texture(uMotion, vUv + vec2(0.0, ms.y)) + texture(uMotion, vUv - vec2(0.0, ms.y))) * 0.2;
  } else {
    m = texture(uMotion, vUv);
  }

  vec2 mv = (m.rg - 0.5) * 2.0 * uSearch;
  float diff = m.b;

  /* horizontal: drop the vertical component, the way the ffglitch tutorial does */
  if (md > 3.5 && md < 4.5) mv.y = 0.0;

  /* damage: feed the decoder vectors that were never there */
  if (md > 4.5 && md < 5.5){
    vec2 cell = floor(vUv * uResolution / max(uBlock, 4.0));
    vec2 r = hash22(cell + floor(uTime * (1.0 + uChaos * 8.0)) * 3.77);
    mv += (r - 0.5) * uSearch * 6.0 * uChaos;
  }

  mv.x += uPush * uSearch * 3.0;

  vec2 duv = vUv + mv * uTexel * uMotionScale;

  if (uBurst > 0.001) duv += burstTear();

  vec3 fed  = texture(uAcc, clamp(duv, 0.0, 1.0)).rgb;
  vec3 ref  = texture(uRef, vUv).rgb;
  vec3 live = mix(cur, ref, uFrozen);

  float upd = step(uThreshold, diff) * (1.0 - uFrozen);
  /* melt and bloom never let a block refresh: that is the missing I-frame */
  if (md > 0.5 && md < 2.5) upd = 0.0;

  vec3 c = mix(fed, live, upd * (1.0 - uPersistence));
  c = mix(c, live, uDecay);

  /* chroma lag: luma stays live, colour keeps smearing */
  if (md > 5.5 && md < 6.5){
    c = vec3(luma(live)) + (c - vec3(luma(c))) * (1.0 + uChaos * 2.0);
  }

  /* vector view */
  if (md > 6.5){
    vec2 n = mv / uSearch;
    c = vec3(0.5 + n.x * 0.5, 0.5 + n.y * 0.5, clamp(diff * 6.0 * (0.3 + uChaos), 0.0, 1.0));
  }

  fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export const FS_POST = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 fragColor;
uniform sampler2D uTex;
uniform sampler2D uAtlas;
uniform vec2  uResolution;
uniform float uTime;
uniform float uBurst, uBurstTear;
uniform float uShiftOn, uShiftAmount, uShiftAngle;
uniform float uDispOn, uDispIntensity, uDispSize, uDispSpeed;
uniform float uScanOn, uScanDensity, uScanOpacity;
uniform float uNoiseOn, uNoiseAmount;
uniform float uPostOn, uPostLevels;
uniform float uAsciiOn, uCell, uCharCount, uAsciiMode;
uniform float uVigOn, uVigAmount;
uniform float uColorOn, uSat, uHue;
uniform float uNegOn, uNegAmount;
uniform float uThermOn, uThermAmount;
uniform float uCellsOn, uCellsAmount, uCellsSize;
` + COMMON + `
/* Bayer 4x4, built analytically so no array indexing is needed */
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a){ return bayer2(a * 0.5) * 0.25 + bayer2(a); }

/* Lit cells that cling to contours: a fixed six-colour set, so the result
   reads as a signal fault rather than as a rainbow gradient. */
vec3 cellPal(float i){
  i = mod(floor(i), 6.0);
  if (i < 0.5) return vec3(0.48, 0.36, 1.00);
  if (i < 1.5) return vec3(0.25, 0.94, 0.88);
  if (i < 2.5) return vec3(1.00, 0.89, 0.23);
  if (i < 3.5) return vec3(1.00, 0.25, 0.69);
  if (i < 4.5) return vec3(1.00, 0.18, 0.20);
  return vec3(0.30, 0.95, 0.40);
}

vec2 blockDisplace(vec2 uv){
  float rows = max(3.0, uResolution.y / max(uDispSize, 2.0));
  float t = floor(uTime * (uDispSpeed * 24.0 + 1.0));
  float band = floor(uv.y * rows);
  float tall = floor(band * (0.35 + 0.65 * hash12(vec2(floor(band * 0.25), t))));
  float r  = hash12(vec2(tall, t));
  float r2 = hash12(vec2(tall * 1.73 + 9.0, t * 0.61 + 3.0));
  float tear = step(0.70 - uBurst * 0.4, r2);
  uv.x += (r - 0.5) * uDispIntensity * (1.0 + uBurst * 2.0) * tear;
  return uv;
}

vec3 rotateHue(vec3 c, float h){
  const vec3 k = vec3(0.57735);
  float ca = cos(h);
  return c * ca + cross(k, c) * sin(h) + k * dot(k, c) * (1.0 - ca);
}

/* heat-camera ramp: cold is near black and indigo, warm runs through magenta,
   red and orange to a pale hot yellow. Brightness is stretched first, so a
   dim room still uses the whole ramp. */
vec3 thermal(float l){
  float h = smoothstep(0.04, 0.85, l);
  vec3 c = mix(vec3(0.00, 0.00, 0.04), vec3(0.12, 0.00, 0.40), smoothstep(0.00, 0.18, h));
  c = mix(c, vec3(0.62, 0.05, 0.45), smoothstep(0.18, 0.38, h));
  c = mix(c, vec3(0.95, 0.25, 0.12), smoothstep(0.38, 0.58, h));
  c = mix(c, vec3(1.00, 0.70, 0.05), smoothstep(0.58, 0.78, h));
  return mix(c, vec3(1.00, 1.00, 0.80), smoothstep(0.78, 1.00, h));
}

vec3 sampleShift(vec2 uv){
  float s = (uShiftOn > 0.5 ? uShiftAmount * 0.04 * (1.0 + uBurst * 3.0) : 0.0) + uBurstTear * 0.012;
  if (s <= 0.0) return texture(uTex, uv).rgb;
  vec2 d = vec2(cos(uShiftAngle), sin(uShiftAngle)) * s;
  return vec3(texture(uTex, uv + d).r, texture(uTex, uv).g, texture(uTex, uv - d).b);
}

vec3 shade(vec2 uv){
  vec3 c = sampleShift(uv);
  if (uColorOn > 0.5){
    c = rotateHue(c, uHue);
    c = mix(vec3(luma(c)), c, uSat);
  }
  if (uNegOn > 0.5)   c = mix(c, 1.0 - c, uNegAmount);
  if (uThermOn > 0.5) c = mix(c, thermal(luma(c)), uThermAmount);
  if (uScanOn > 0.5){
    float s = 0.5 + 0.5 * sin(uv.y * uScanDensity * 6.2831853);
    c *= 1.0 - uScanOpacity * s;
  }
  if (uNoiseOn > 0.5){
    float n = hash12(uv * uResolution + vec2(fract(uTime) * 443.0, fract(uTime * 1.7) * 331.0));
    c += (n - 0.5) * uNoiseAmount * (1.0 + uBurst * 2.0);
  }
  if (uPostOn > 0.5){
    vec2 px = floor(uv * uResolution);
    float b = bayer4(px) + 1.0 / 32.0;
    float lv = max(2.0, uPostLevels);
    c = floor(clamp(c, 0.0, 1.0) * (lv - 1.0) + b) / (lv - 1.0);
  }
  return c;
}

/* Burst for the styles that keep running through it (Flicker, Mush, Drip,
   Long exposure): tear the view, not the picture underneath, so the look
   carries on under the breakage and nothing is left behind when it ends */
vec2 burstTear(vec2 uv){
  vec2 cell = floor(uv * uResolution / 16.0) + floor(uTime * 18.0) * 7.13;
  vec2 rb = hash22(cell);
  vec2 o = (rb - 0.5) * vec2(0.16, 0.05) * step(1.0 - 0.65 * uBurstTear, hash12(cell + 3.3));
  o.x += (hash11(floor(uv.y * uResolution.y / 9.0) + floor(uTime * 11.0)) - 0.5) * 0.12;
  return o * uBurstTear;
}

void main(){
  vec2 uv = vUv;
  if (uBurstTear > 0.001) uv = clamp(uv + burstTear(uv), 0.0, 1.0);
  if (uDispOn > 0.5) uv = blockDisplace(uv);
  vec3 col;

  if (uAsciiOn > 0.5){
    vec2 cells = max(vec2(4.0), floor(uResolution / max(uCell, 4.0)));
    vec2 inv = 1.0 / cells;
    vec2 id = floor(uv * cells);
    vec2 f  = fract(uv * cells);
    vec2 ctr = (id + 0.5) * inv;
    vec3 avg = shade(ctr + inv * vec2(-0.25, -0.25))
             + shade(ctr + inv * vec2( 0.25, -0.25))
             + shade(ctr + inv * vec2(-0.25,  0.25))
             + shade(ctr + inv * vec2( 0.25,  0.25));
    avg *= 0.25;
    /* lifted shadows, so dark parts of the picture still get characters */
    float lum = pow(clamp(luma(avg), 0.0, 0.9999), 0.75);
    float idx = floor(lum * uCharCount);
    vec2 auv = vec2((idx + clamp(f.x, 0.04, 0.96)) / uCharCount, clamp(f.y, 0.04, 0.96));
    float g = texture(uAtlas, auv).r;
    vec3 ink;
    if      (uAsciiMode < 0.5) ink = vec3(1.0);
    else if (uAsciiMode < 1.5) ink = avg / max(max(avg.r, max(avg.g, avg.b)), 0.08);   // full-strength source colour
    else if (uAsciiMode < 2.5) ink = vec3(0.10, 1.00, 0.42);
    else                       ink = vec3(1.00, 0.62, 0.12);
    /* each cell is faintly filled with its own colour, so the picture still
       reads as a mosaic behind the characters; the characters sit bright on top */
    col = mix(ink * (0.06 + lum * 0.34), ink * (0.5 + 0.7 * lum), g);
  } else {
    col = shade(uv);
  }

  if (uCellsOn > 0.5){
    vec2 px = vUv * uResolution;
    vec2 cs = vec2(2.7, 1.0) * max(uCellsSize, 2.0);
    vec2 cell = floor(px / cs);
    vec2 cc = (cell + 0.5) * cs / uResolution;
    float lc = luma(texture(uTex, cc).rgb);

    /* only where the picture has an edge, and only inside a drifting region */
    vec2 e2 = max(uCellsSize, 2.0) * 0.5 / uResolution;
    float e = abs(luma(texture(uTex, cc + vec2(e2.x, 0.0)).rgb) - luma(texture(uTex, cc - vec2(e2.x, 0.0)).rgb))
            + abs(luma(texture(uTex, cc + vec2(0.0, e2.y)).rgb) - luma(texture(uTex, cc - vec2(0.0, e2.y)).rgb));
    float region = smoothstep(0.5, 0.75, vnoise(cc * vec2(1.8, 2.4) + vec2(uTime * 0.13, uTime * 0.21)));
    float stripe = fract(lc * 6.0 - uTime * 0.6);
    float band = smoothstep(0.0, 0.05, stripe) * (1.0 - smoothstep(0.26, 0.32, stripe));

    float amt = uCellsAmount * (1.0 + uBurst);
    float prob = region * (band * 0.95 + smoothstep(0.12, 0.35, e) * 0.3) * amt;
    float lit = step(1.0 - prob, hash12(cell + floor(uTime * 12.0) * vec2(3.1, 7.7)));
    float inside = step(fract(px.y / cs.y), 0.66) * step(fract(px.x / cs.x), 0.85);

    col *= 1.0 - region * band * 0.6 * amt;
    col = mix(col, cellPal(lc * 4.0 + hash12(cell) * 2.0 + floor(uTime * 2.0)) * (0.75 + 0.45 * lc),
              lit * inside);
  }

  if (uVigOn > 0.5){
    vec2 p = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
    float v = smoothstep(1.05, 0.28, length(p));
    col *= mix(1.0, v, uVigAmount);
  }
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

