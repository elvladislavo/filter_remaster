/* The render pipeline from the web app, on an expo-gl (OpenGL ES 3) context.
   Same passes, same shaders, same buffers:
     0 source  -> 1 motion estimate -> 2 trace (up to three stacked stages) -> 3 effects to screen
   The only real difference is where pictures come from: instead of a <video>
   element, frames arrive as RGBA byte buffers (camera or video file) and are
   uploaded when they are new. */
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { VERT, FS_SOURCE, FS_COPY, FS_MOTION, FS_MOSH, FS_POST } from './shaders';
import { ATLASES } from './atlas';
import { Params, moshStages, liveBurst, burstRuns } from './params';

type GL = ExpoWebGLRenderingContext;
type Target = { __tex: true; tex: WebGLTexture; fbo: WebGLFramebuffer | null; w: number; h: number; tw?: number; th?: number };
type TexRef = { __tex: true; tex: WebGLTexture; w?: number; h?: number };
type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Stage = { a: Target; b: Target; ref: Target; prevIn: Target; gen: number; flip: number };

export type SourceMode = 'demo' | 'file' | 'cam';

/* a frame handed in by a source: top row first, RGBA or BGRA */
export type InputFrame = { data: Uint8Array; w: number; h: number; swapRB: boolean };

/* everything the engine reads from the app each frame */
export type EngineInputs = {
  P: Params;
  stack: string[];
  mode: SourceMode;
  mirror: number;
  zoomDigital: number;
  maxDim: number;
  fastMotion: boolean;
  filePaused: boolean;
};

export type EngineEvents = {
  onFrozen?: (v: boolean) => void;
  onPerf?: (info: { w: number; h: number; fps: number; mw: number; mh: number }) => void;
};

export class Engine {
  private gl: GL;
  private ev: EngineEvents;
  private pSource: Prog; private pCopy: Prog; private pMotion: Prog; private pMosh: Prog; private pPost: Prog;
  private atlasTex: WebGLTexture; private atlasRef: TexRef; private atlasCount = 10; private atlasName = '';
  private videoTex: WebGLTexture; private videoRef: TexRef;
  private vidW = 0; private vidH = 0; private vidSwap = false; private haveFrame = false;
  private pending: InputFrame | null = null;

  private T: Record<'src' | 'prev' | 'ref' | 'accA' | 'accB' | 'motion' | 'mref', Target | null> =
    { src: null, prev: null, ref: null, accA: null, accB: null, motion: null, mref: null };
  private hist: Target | null = null; private histHead = 0; private histSeed = true; private histLast = 0;
  private histDummy: Target;
  private STAGES: Stage[] = [];
  private RW = 0; private RH = 0;
  private vecHoldPending = true; private lastMoshMode = '';
  private lastBlock = 0;

  frozen = false;
  private seedRef = true; private seedGen = 0;
  private burst = 0; private burstAt = 0; private burstHeld = false;
  private lastAuto = 0; private autoState = false;

  private t0 = Date.now(); private tProc = 0;
  private acc = 0; private shownAcc: Target | null = null;
  private epoch = 0; private clearedFor = -1;
  private frames = 0; private fpsAt = Date.now(); private fps = 0;

  constructor(gl: GL, ev: EngineEvents = {}) {
    this.gl = gl; this.ev = ev;
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    this.pSource = this.makeProgram(FS_SOURCE);
    this.pCopy = this.makeProgram(FS_COPY);
    this.pMotion = this.makeProgram(FS_MOTION);
    this.pMosh = this.makeProgram(FS_MOSH);
    this.pPost = this.makeProgram(FS_POST);

    this.atlasTex = this.blankTex();
    this.atlasRef = { __tex: true, tex: this.atlasTex };
    this.buildAtlas('dense');

    this.videoTex = this.blankTex();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.videoRef = { __tex: true, tex: this.videoTex };

    this.histDummy = this.makeTarget(1, 1);
  }

  /* ---------------- gl helpers ---------------- */
  private compile(type: number, src: string) {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || 'unknown';
      throw new Error('Shader did not compile — ' + log);
    }
    return s;
  }
  private makeProgram(fs: string): Prog {
    const gl = this.gl;
    const p = gl.createProgram()!;
    gl.attachShader(p, this.compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, this.compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('program link failed: ' + gl.getProgramInfoLog(p));
    const u: Prog['u'] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name.replace('[0]', '');
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }
  private blankTex() {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  private makeTarget(w: number, h: number): Target {
    const gl = this.gl;
    const tex = this.blankTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { __tex: true, tex, fbo, w, h };
  }
  private freeTarget(t: Target | null) {
    if (!t) return;
    this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fbo);
  }
  private bindTarget(t: Target | null) {
    const gl = this.gl;
    if (t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); }
    else { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); }
  }
  private run(prog: Prog, vals: Record<string, any>) {
    const gl = this.gl;
    gl.useProgram(prog.p);
    let unit = 0;
    for (const k in vals) {
      const loc = prog.u[k];
      if (loc == null) continue;
      const v = vals[k];
      if (v && v.__tex) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, v.tex);
        gl.uniform1i(loc, unit); unit++;
      } else if (Array.isArray(v) && v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (Array.isArray(v) && v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
      else gl.uniform1f(loc, +v);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  private copyInto(target: Target, tex: TexRef | Target) {
    this.bindTarget(target);
    this.run(this.pCopy, { uTex: tex });
  }

  /* ---------------- ASCII atlas ---------------- */
  private buildAtlas(name: string) {
    const a = ATLASES[name] || ATLASES.dense;
    const bin = atob(a.b64);
    const px = new Uint8Array(a.w * a.h * 4);
    for (let i = 0; i < a.w * a.h; i++) {
      const v = bin.charCodeAt(i);
      px[i * 4] = v; px[i * 4 + 1] = v; px[i * 4 + 2] = v; px[i * 4 + 3] = 255;
    }
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, a.w, a.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    this.atlasCount = a.n;
    this.atlasName = name;
  }

  /* ---------------- sizes ---------------- */
  private sizeMotionTarget(P: Params) {
    const bs = Math.max(4, P.blockSize | 0);
    const mw = Math.max(2, Math.ceil(this.RW / bs));
    const mh = Math.max(2, Math.ceil(this.RH / bs));
    if (this.T.motion && this.T.motion.w === mw && this.T.motion.h === mh) return;
    this.freeTarget(this.T.motion); this.freeTarget(this.T.mref);
    this.T.motion = this.makeTarget(mw, mh);
    this.T.mref = this.makeTarget(mw, mh);
    this.vecHoldPending = true;
  }
  private resize(maxDim: number, P: Params) {
    const gl = this.gl;
    let w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const m = Math.max(w, h);
    if (m > maxDim) { const s = maxDim / m; w = Math.max(2, Math.round(w * s)); h = Math.max(2, Math.round(h * s)); }
    if (w === this.RW && h === this.RH) return;
    this.RW = w; this.RH = h;
    (['src', 'prev', 'ref', 'accA', 'accB'] as const).forEach((k) => { this.freeTarget(this.T[k]); this.T[k] = this.makeTarget(w, h); });
    this.freeTarget(this.T.motion); this.freeTarget(this.T.mref);
    this.T.motion = null; this.T.mref = null; this.sizeMotionTarget(P);
    this.dropStages();
    this.shownAcc = null;
    this.clearBuffers();
  }

  /* Strata keeps 24 past frames as tiles of one texture, 6 across and 4 down */
  private histEnsure() {
    const k = Math.min(0.5, 4000 / (6 * this.RW), 4000 / (4 * this.RH));
    const w = Math.max(2, Math.floor(this.RW * k)), h = Math.max(2, Math.floor(this.RH * k));
    if (this.hist && this.hist.tw === w && this.hist.th === h) return;
    this.freeTarget(this.hist);
    this.hist = this.makeTarget(w * 6, h * 4);
    this.hist.tw = w; this.hist.th = h;
    this.histSeed = true;
  }
  private histWrite(layer: number, input: Target) {
    const gl = this.gl, hist = this.hist!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, hist.fbo);
    gl.viewport((layer % 6) * hist.tw!, Math.floor(layer / 6) * hist.th!, hist.tw!, hist.th!);
    this.run(this.pCopy, { uTex: input });
  }
  private histStep(input: Target, prm: Params, t: number) {
    this.histEnsure();
    const every = (0.4 + 2.1 * prm.persistence) / 20;
    if (this.histSeed) {
      for (let l = 0; l < 24; l++) this.histWrite(l, input);
      this.histHead = 0; this.histSeed = false; this.histLast = t;
    } else if (!this.frozen && t - this.histLast >= every) {
      this.histHead = (this.histHead + 1) % 24; this.histWrite(this.histHead, input); this.histLast = t;
    }
  }

  private stageAt(k: number): Stage {
    if (!this.STAGES[k - 1]) {
      const { RW, RH } = this;
      this.STAGES[k - 1] = { a: this.makeTarget(RW, RH), b: this.makeTarget(RW, RH), ref: this.makeTarget(RW, RH),
        prevIn: this.makeTarget(RW, RH), gen: -1, flip: 0 };
    }
    return this.STAGES[k - 1];
  }
  private dropStages() {
    this.STAGES.forEach((S) => [S.a, S.b, S.ref, S.prevIn].forEach((t) => this.freeTarget(t)));
    this.STAGES = [];
  }

  /* ---------------- actions ---------------- */
  clearBuffers() {
    const gl = this.gl;
    const wipe = (t: Target | null) => {
      if (!t) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    };
    [this.T.prev, this.T.ref, this.T.accA, this.T.accB, this.T.motion, this.T.mref].forEach(wipe);
    this.STAGES.forEach((S) => [S.a, S.b, S.ref, S.prevIn].forEach(wipe));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.seedRef = true;
    this.seedGen++;
    this.histSeed = true;
  }
  setFrozen(v: boolean) {
    this.frozen = v;
    if (v) { this.seedRef = true; this.seedGen++; this.vecHoldPending = true; }
    this.ev.onFrozen?.(v);
  }
  toggleFreeze() { this.setFrozen(!this.frozen); }
  doBurst(P: Params) {
    this.burstAt = Date.now(); this.burst = 1;
    this.burstHeld = !liveBurst(P);
    if (this.burstHeld) this.setFrozen(true);
  }
  doClear() { this.clearBuffers(); this.setFrozen(false); }

  /* a new source: the next frame from it wipes the trails */
  newSource() { this.epoch++; this.haveFrame = false; this.pending = null; }

  /* called by a source whenever it has a picture; only the newest is kept */
  pushFrame(f: InputFrame) { this.pending = f; }

  /* ---------------- the loop ---------------- */
  private runStage(prm: Params, sm: number, input: Target, srcAcc: Target, dstAcc: Target, ref: Target, prevIn: Target, t: number, dt: number) {
    const burst = this.burst;
    const dripless = sm === 14 ? 0 : burst;
    const mo = (prm.moshMode === '2' ? this.T.mref : this.T.motion)!;
    this.bindTarget(dstAcc);
    this.run(this.pMosh, {
      uSrc: input, uAcc: srcAcc, uMotion: mo, uRef: ref,
      uTexel: [1 / this.RW, 1 / this.RH],
      uResolution: [this.RW, this.RH],
      uSearch: 8,
      uBlock: prm.blockSize,
      uMotionScale: prm.motionScale * (1 + dripless * 2.5),
      uPersistence: Math.min(0.995, prm.persistence + dripless * 0.12),
      uThreshold: prm.threshold,
      uDecay: prm.decay,
      uFrozen: this.frozen ? 1 : 0,
      uBurst: burstRuns(sm) ? 0 : burst,
      uTime: t,
      uEnabled: prm.moshOn ? 1 : 0,
      uMoshMode: parseFloat(prm.moshMode),
      uChaos: prm.chaos,
      uPush: prm.push,
      uFlicker: prm.flicker,
      uSoften: prm.soften,
      uDt: dt,
      uPrev: prevIn,
      uHist: this.hist || this.histDummy, uHistHead: this.histHead, uHistStep: 4,
      uHistPad: this.hist ? [0.5 / this.hist.tw!, 0.5 / this.hist.th!] : [0, 0],
      uMotionSize: [mo.w, mo.h],
      uAccSize: [this.RW, this.RH],
    });
  }

  /* draw one frame into the default framebuffer; the caller ends the frame */
  render(I: EngineInputs) {
    const gl = this.gl;
    const P = I.P;
    this.resize(I.maxDim, P);
    if (P.blockSize !== this.lastBlock) { this.lastBlock = P.blockSize; this.sizeMotionTarget(P); }
    if (P.charset !== this.atlasName) this.buildAtlas(P.charset);
    if (P.moshMode !== this.lastMoshMode) { this.lastMoshMode = P.moshMode; this.vecHoldPending = true; }

    const now = Date.now();
    const t = (now - this.t0) / 1000;

    /* burst envelope */
    if (this.burst > 0) {
      const e = (now - this.burstAt) / 2000;
      if (e >= 1) { this.burst = 0; if (this.burstHeld) this.setFrozen(false); this.burstHeld = false; }
      else this.burst = Math.sin(Math.min(1, e) * Math.PI);
    }

    /* automatic keyframe drops */
    if (P.autoOn) {
      const period = P.autoEvery + P.autoHold;
      const phase = (t - this.lastAuto) % period;
      const want = phase > P.autoEvery;
      if (want !== this.autoState) { this.autoState = want; this.setFrozen(want); }
    } else if (this.autoState) { this.autoState = false; this.setFrozen(false); }

    const usingVideo = I.mode !== 'demo';

    /* upload a new picture if one arrived */
    let fresh = false;
    if (usingVideo && this.pending) {
      const f = this.pending; this.pending = null;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      if (f.w === this.vidW && f.h === this.vidH) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, f.w, f.h, gl.RGBA, gl.UNSIGNED_BYTE, f.data);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, f.w, f.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, f.data);
        this.vidW = f.w; this.vidH = f.h;
      }
      this.vidSwap = f.swapRB;
      this.haveFrame = true;
      fresh = true;
    }
    const ready = usingVideo && this.haveFrame;

    /* A source is only processed when it has a new frame: running the filters
       on a repeated frame doubles the work and shows them no movement at all.
       No camera and a paused file are processed every time. */
    let newFrame = true;
    if (ready && !(I.mode === 'file' && I.filePaused)) newFrame = fresh;
    if (!this.shownAcc) newFrame = true;
    const dtP = Math.min(0.25, Math.max(0.001, t - this.tProc));
    if (newFrame) this.tProc = t;

    let dstAcc = this.shownAcc;
    const T = this.T as Record<string, Target>;
    if (newFrame) {
      if (usingVideo && ready && this.clearedFor !== this.epoch) { this.clearBuffers(); this.clearedFor = this.epoch; }
      if (!usingVideo || ready) {
        this.bindTarget(T.src);
        this.run(this.pSource, {
          uTex: this.videoRef,
          uMode: usingVideo && ready ? 0 : 1,
          uMirror: I.mirror,
          uZoom: I.zoomDigital,
          uSrcAspect: ready ? this.vidW / this.vidH : 1,
          uDstAspect: this.RW / this.RH,
          uTime: t,
          uSwapRB: this.vidSwap ? 1 : 0,
        });
      }

      const stagePrms = moshStages(I.stack, P);
      if (this.seedRef) {
        this.copyInto(T.ref, T.src);
        if (+stagePrms[0].moshMode < 9) { this.copyInto(T.accA, T.src); this.copyInto(T.accB, T.src); }
        this.seedRef = false;
      }

      /* 1 — motion */
      this.bindTarget(T.motion);
      this.run(this.pMotion, {
        uCur: T.src, uPrev: T.prev,
        uTexel: [1 / this.RW, 1 / this.RH],
        uBlock: P.blockSize,
        uSearch: 8,
        uMode: I.fastMotion ? 1 : 0,
      });

      /* bloom holds the field it was given and keeps re-applying it */
      const bloom = stagePrms.some((q) => q.moshOn && q.moshMode === '2');
      if (bloom && this.vecHoldPending) { this.copyInto(T.mref, T.motion); this.vecHoldPending = false; }

      /* 2 — the trace: one pass per motion filter in the stack */
      let input: Target = T.src;
      for (let k = 0; k < stagePrms.length; k++) {
        const prm = stagePrms[k], sm = prm.moshOn ? parseFloat(prm.moshMode) : -1;
        let sA: Target, sB: Target, sRef: Target, sPrev: Target;
        if (k === 0) {
          sA = this.acc % 2 === 0 ? T.accA : T.accB; sB = this.acc % 2 === 0 ? T.accB : T.accA; this.acc++;
          sRef = T.ref; sPrev = T.prev;
        } else {
          const S = this.stageAt(k);
          if (S.gen !== this.seedGen) {
            this.copyInto(S.ref, input);
            if (sm < 9) { this.copyInto(S.a, input); this.copyInto(S.b, input); }
            S.gen = this.seedGen;
          }
          sA = S.flip ? S.b : S.a; sB = S.flip ? S.a : S.b; S.flip ^= 1;
          sRef = S.ref; sPrev = S.prevIn;
        }
        if (sm === 24) this.histStep(input, prm, t);
        this.runStage(prm, sm, input, sA, sB, sRef, sPrev, t, dtP);
        if (k > 0) this.copyInto(this.STAGES[k - 1].prevIn, input);
        input = sB; dstAcc = sB;
      }
      this.shownAcc = dstAcc;
    }

    /* 3 — effect chain to screen */
    this.bindTarget(null);
    this.run(this.pPost, {
      uTex: dstAcc, uAtlas: this.atlasRef,
      uResolution: [this.RW, this.RH], uTime: t, uBurst: this.burst, uBurstTear: liveBurst(P) ? this.burst : 0,
      uShiftOn: P.shiftOn ? 1 : 0, uShiftAmount: P.shiftAmount, uShiftAngle: P.shiftAngle,
      uDispOn: P.dispOn ? 1 : 0, uDispIntensity: P.dispIntensity, uDispSize: P.dispSize, uDispSpeed: P.dispSpeed,
      uScanOn: P.scanOn ? 1 : 0, uScanDensity: P.scanDensity, uScanOpacity: P.scanOpacity,
      uNoiseOn: P.noiseOn ? 1 : 0, uNoiseAmount: P.noiseAmount,
      uPostOn: P.postOn ? 1 : 0, uPostLevels: P.postLevels,
      uAsciiOn: P.asciiOn ? 1 : 0, uCell: P.cell, uCharCount: this.atlasCount, uAsciiMode: parseFloat(P.asciiMode),
      uVigOn: P.vigOn ? 1 : 0, uVigAmount: P.vigAmount,
      uCellsOn: P.cellsOn ? 1 : 0, uCellsAmount: P.cellsAmount, uCellsSize: P.cellsSize,
      uColorOn: P.colorOn ? 1 : 0, uSat: P.sat, uHue: P.hue,
      uNegOn: P.negOn ? 1 : 0, uNegAmount: P.negAmount,
      uThermOn: P.thermOn ? 1 : 0, uThermAmount: P.thermAmount,
    });

    /* 4 — current frame becomes the reference for the next motion pass */
    if (newFrame) this.copyInto(T.prev, T.src);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

    /* readouts */
    this.frames++;
    if (now - this.fpsAt > 500) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsAt));
      this.frames = 0; this.fpsAt = now;
      this.ev.onPerf?.({ w: this.RW, h: this.RH, fps: this.fps, mw: T.motion.w, mh: T.motion.h });
    }
  }
}
