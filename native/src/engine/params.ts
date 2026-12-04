/* Parameters and built-in filters, ported from the web app (index.html).
   SPEC drives both the engine uniforms and the Trace / Effects panels. */

export type Row =
  | { k: string; type: 'toggle'; label: string; hint?: string; val: boolean }
  | { k: string; type: 'select'; label: string; val: string; opts: [string, string][] }
  | { k: string; type?: undefined; label: string; min: number; max: number; step: number; val: number; unit?: string; rebuild?: boolean };

export type SpecGroup = { tab: 'mosh' | 'fx'; head: string; note?: string; rows: Row[] };
export type Params = Record<string, any>;
export type Filter = { n: string; t: string; overlay?: boolean; cfg: Params };

export const SPEC: SpecGroup[] = [
  {tab:'mosh', head:'The trace', note:'The main effect. Blocks of the picture stop refreshing while the motion the app has measured keeps dragging them around.', rows:[
    {k:'moshOn', type:'toggle', label:'Trace', hint:'datamosh', val:false},
    {k:'moshMode', type:'select', label:'Style', val:'0', opts:[
      ['0','Classic'], ['1','No refresh'], ['2','Bloom'], ['3','Fluid'],
      ['4','Sideways only'], ['5','Damage'], ['6','Colour lag'], ['7','Show the motion'],
      ['8','Warp (generated)'], ['9','Light paint'], ['10','Slit-scan'],
      ['11','Echo'], ['13','Ghost'], ['14','Drip'], ['16','Long exposure'], ['17','Marble'],
      ['19','Codec view'], ['21','Mildew'], ['24','Strata'], ['25','Contour Ink'], ['28','Codec Tide'], ['29','Psychedelic']]},
    {k:'chaos', label:'Style amount', min:0, max:1, step:0.01, val:0.35},
    {k:'push', label:'Drift', min:-1, max:1, step:0.01, val:0},
    {k:'persistence', label:'Trace length', min:0, max:0.99, step:0.01, val:0.86},
    {k:'motionScale', label:'Drag distance', min:0, max:6, step:0.05, val:1.4},
    {k:'blockSize', label:'Block size', min:4, max:32, step:4, val:16, unit:'px', rebuild:true},
    {k:'threshold', label:'Refresh above', min:0, max:0.5, step:0.005, val:0.045},
    {k:'decay', label:'Recovery', min:0, max:0.3, step:0.005, val:0.015},
    {k:'flicker', label:'Flicker', min:0, max:1, step:0.01, val:0},
    {k:'soften', label:'Softness', min:0, max:1, step:0.01, val:0}
  ]},
  {tab:'mosh', head:'Auto freeze', note:'Freezes and releases on its own, so you can shoot with both hands.', rows:[
    {k:'autoOn', type:'toggle', label:'Auto freeze', hint:'drops a keyframe on a timer', val:false},
    {k:'autoEvery', label:'Every', min:0.5, max:12, step:0.1, val:4, unit:'s'},
    {k:'autoHold', label:'Hold for', min:0.2, max:6, step:0.1, val:1.4, unit:'s'}
  ]},
  {tab:'fx', head:'Colour', note:'Ordinary picture treatment, applied after the trace. Each block switches on independently.', rows:[
    {k:'colorOn', type:'toggle', label:'Colour', hint:'hue and saturation', val:false},
    {k:'sat', label:'Saturation', min:0, max:2.5, step:0.01, val:1},
    {k:'hue', label:'Hue', min:0, max:6.283, step:0.01, val:0, unit:'rad'}
  ]},
  {tab:'fx', head:'RGB shift', rows:[
    {k:'shiftOn', type:'toggle', label:'RGB shift', hint:'channel separation', val:false},
    {k:'shiftAmount', label:'Amount', min:0, max:1, step:0.01, val:0.14},
    {k:'shiftAngle', label:'Angle', min:0, max:6.283, step:0.01, val:0, unit:'rad'}
  ]},
  {tab:'fx', head:'Block displace', rows:[
    {k:'dispOn', type:'toggle', label:'Block displace', hint:'torn scan bands', val:false},
    {k:'dispIntensity', label:'Intensity', min:0, max:0.5, step:0.005, val:0.08},
    {k:'dispSize', label:'Band', min:2, max:120, step:1, val:24, unit:'px'},
    {k:'dispSpeed', label:'Rate', min:0, max:1, step:0.01, val:0.4}
  ]},
  {tab:'fx', head:'Scanlines', rows:[
    {k:'scanOn', type:'toggle', label:'Scanlines', hint:'CRT raster', val:false},
    {k:'scanDensity', label:'Density', min:50, max:900, step:10, val:320},
    {k:'scanOpacity', label:'Opacity', min:0, max:1, step:0.01, val:0.18}
  ]},
  {tab:'fx', head:'Noise', rows:[
    {k:'noiseOn', type:'toggle', label:'Noise', hint:'sensor grain', val:false},
    {k:'noiseAmount', label:'Amount', min:0, max:1, step:0.01, val:0.07}
  ]},
  {tab:'fx', head:'Posterize', rows:[
    {k:'postOn', type:'toggle', label:'Posterize', hint:'Bayer 4\u00d74 dither', val:false},
    {k:'postLevels', label:'Levels', min:2, max:16, step:1, val:5}
  ]},
  {tab:'fx', head:'ASCII', rows:[
    {k:'asciiOn', type:'toggle', label:'ASCII', hint:'glyph remap', val:false},
    {k:'cell', label:'Cell', min:4, max:40, step:1, val:16, unit:'px'},
    {k:'charset', type:'select', label:'Glyphs', val:'dense',
      opts:[['dense','Ramp .:-=+*#%@'],['block','Blocks \u2591\u2592\u2593\u2588']]},
    {k:'asciiMode', type:'select', label:'Color', val:'0',
      opts:[['0','Mono'],['1','From source'],['2','Phosphor green'],['3','Amber']]}
  ]},
  {tab:'fx', head:'Colour cells', rows:[
    {k:'cellsOn', type:'toggle', label:'Colour cells', hint:'lit blocks on contours', val:false},
    {k:'cellsAmount', label:'Amount', min:0, max:1, step:0.01, val:0.6},
    {k:'cellsSize', label:'Cell', min:2, max:24, step:1, val:7, unit:'px'}
  ]},
  {tab:'fx', head:'Negative', rows:[
    {k:'negOn', type:'toggle', label:'Negative', hint:'inverted colours', val:false},
    {k:'negAmount', label:'Amount', min:0, max:1, step:0.01, val:1}
  ]},
  {tab:'fx', head:'Thermal', rows:[
    {k:'thermOn', type:'toggle', label:'Thermal', hint:'heat-camera colours', val:false},
    {k:'thermAmount', label:'Amount', min:0, max:1, step:0.01, val:1}
  ]},
  {tab:'fx', head:'Vignette', rows:[
    {k:'vigOn', type:'toggle', label:'Vignette', hint:'edge falloff', val:false},
    {k:'vigAmount', label:'Amount', min:0, max:1, step:0.01, val:0.45}
  ]}
];

export const FILTERS: Filter[] = [
  { n:'0', t:'Off', cfg:{ moshOn:false, colorOn:false, shiftOn:false, dispOn:false, scanOn:false,
      noiseOn:false, postOn:false, asciiOn:false, cellsOn:false, negOn:false, thermOn:false, vigOn:false, autoOn:false } },
  { n:'1', t:'Trace', cfg:{ moshOn:true,  moshMode:'0', persistence:0.45, motionScale:0.7, blockSize:16, threshold:0.12,
      decay:0.05, chaos:0.2, push:0, shiftOn:true, shiftAmount:0.07, scanOn:true, scanOpacity:0.12,
      noiseOn:true, noiseAmount:0.04, vigOn:true, vigAmount:0.3 } },
  { n:'2', t:'Flicker', cfg:{ moshOn:true,  moshMode:'8', persistence:0.08, motionScale:0.55, chaos:0.2, push:0,
      flicker:0.92, soften:0.1, colorOn:true, sat:1.25, postOn:true, postLevels:5,
      shiftOn:true, shiftAmount:0.08, noiseOn:true, noiseAmount:0.06, vigOn:true, vigAmount:0.4 } },
  { n:'3', t:'Light paint', cfg:{ moshOn:true, moshMode:'9', persistence:0.9,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'4', t:'Mush', cfg:{ moshOn:true,  moshMode:'8', persistence:0.55, motionScale:0.95, chaos:0.1, push:0.15,
      flicker:0.38, soften:0.9, colorOn:true, sat:0.9,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.5 } },
  { n:'5', t:'Smear', cfg:{ moshOn:true,  moshMode:'0', persistence:0.84, motionScale:1.6, blockSize:16, threshold:0.055,
      decay:0.02, shiftOn:true, shiftAmount:0.14, scanOn:true, scanOpacity:0.15,
      noiseOn:true, noiseAmount:0.06, vigOn:true, vigAmount:0.4 } },
  { n:'6', t:'Lags', cfg:{ moshOn:true,  moshMode:'4', persistence:0.5, motionScale:0.8, threshold:0.06, chaos:0.25,
      colorOn:true, sat:0.6, hue:0, cellsOn:true, cellsAmount:0.35, cellsSize:7,
      dispOn:true, dispIntensity:0.025, dispSize:26, dispSpeed:0.3,
      noiseOn:true, noiseAmount:0.04, vigOn:true, vigAmount:0.3 } },
  { n:'7', t:'ASCII', overlay:true, cfg:{ moshOn:true,  moshMode:'0', persistence:0.6, motionScale:1.2, threshold:0.06,
      noiseOn:true, noiseAmount:0.03, asciiOn:true, cell:16, charset:'dense', asciiMode:'1', vigOn:true, vigAmount:0.3 } },
  { n:'8', t:'Slit-scan', cfg:{ moshOn:true, moshMode:'10', motionScale:1.4,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'9', t:'Negative', overlay:true, cfg:{ moshOn:true, moshMode:'0', persistence:0.3, motionScale:0.5, threshold:0.12,
      decay:0.05, chaos:0.2, negOn:true, negAmount:1, noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'10', t:'Thermal', overlay:true, cfg:{ moshOn:true, moshMode:'0', persistence:0.3, motionScale:0.5, threshold:0.12,
      decay:0.05, chaos:0.2, thermOn:true, thermAmount:1, noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'11', t:'Drip', cfg:{ moshOn:true, moshMode:'14', persistence:0.6, motionScale:1.0,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'12', t:'Long exposure', cfg:{ moshOn:true, moshMode:'16', persistence:0.85,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'13', t:'Echo', cfg:{ moshOn:true, moshMode:'11',
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'14', t:'Ghost', cfg:{ moshOn:true, moshMode:'13', persistence:0.6,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'15', t:'Marble', cfg:{ moshOn:true, moshMode:'17', persistence:0.75, motionScale:1.0,
      chaos:0.3, push:0.15, noiseOn:true, noiseAmount:0.025, vigOn:true, vigAmount:0.3 } },
  { n:'16', t:'Codec view', cfg:{ moshOn:true, moshMode:'19', blockSize:16, motionScale:1.6, threshold:0.06,
      noiseOn:true, noiseAmount:0.02 } },
  { n:'17', t:'Mildew', cfg:{ moshOn:true, moshMode:'21', persistence:0.35, blockSize:12, threshold:0.04,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.35 } },
  { n:'18', t:'Strata', cfg:{ moshOn:true, moshMode:'24', persistence:0.5,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.3 } },
  { n:'19', t:'Contour Ink', cfg:{ moshOn:true, moshMode:'25', persistence:0.75, chaos:0.6,
      noiseOn:true, noiseAmount:0.02, vigOn:true, vigAmount:0.3 } },
  { n:'20', t:'Codec Tide', cfg:{ moshOn:true, moshMode:'28', blockSize:24, chaos:0.4, push:0,
      noiseOn:true, noiseAmount:0.02 } },
  { n:'21', t:'Psychedelic light', cfg:{ moshOn:true, moshMode:'29', persistence:0.35, motionScale:0.6,
      chaos:0.15, push:0, flicker:0.15, vigOn:true, vigAmount:0.25 } },
  { n:'22', t:'Psychedelic medium', cfg:{ moshOn:true, moshMode:'29', persistence:0.6, motionScale:1.1,
      chaos:0.5, push:0.3, flicker:0.3, noiseOn:true, noiseAmount:0.02, vigOn:true, vigAmount:0.35 } },
  { n:'23', t:'Psychedelic hard', cfg:{ moshOn:true, moshMode:'29', persistence:0.85, motionScale:2.2,
      chaos:1, push:0.9, flicker:0.6, colorOn:true, sat:1.4, shiftOn:true, shiftAmount:0.12,
      noiseOn:true, noiseAmount:0.03, vigOn:true, vigAmount:0.45 } }
];
export const BYNAME: Record<string, Filter> = {};
FILTERS.forEach((f) => { BYNAME[f.t] = f; });

export const MAX_STAGES = 3;

/* the defaults every row starts from, plus the Input settings the web app kept in P */
export const DEFAULTS: Params = (() => {
  const o: Params = {};
  SPEC.forEach((g) => g.rows.forEach((r) => { o[r.k] = r.val; }));
  return o;
})();

export const ROWS: Record<string, Row> = {};
SPEC.forEach((g) => g.rows.forEach((r) => { ROWS[r.k] = r; }));

export const MOSH_KEYS = SPEC[0].rows.map((r) => r.k);

export function fmt(row: Row, v: number): string {
  if (row.type) return String(v);
  if (row.step >= 1) return v + (row.unit ? ' ' + row.unit : '');
  const s = (+v).toFixed(row.step >= 0.1 ? 1 : row.step >= 0.01 ? 2 : 3);
  return s + (row.unit ? ' ' + row.unit : '');
}

/* Stacking. Every SPEC group is one switchable effect, so the merge works per
   group: the motion comes from the newest filter that moves the picture, and
   every other group comes from the newest filter that switches it on. One
   filter alone gives exactly its own settings. */
export function stackConfig(names: string[]): Params {
  const fs = names.map((n) => BYNAME[n]);
  const movers = fs.filter((f) => !f.overlay);
  const pool = movers.length ? movers : fs;
  const motion = pool[pool.length - 1];
  const out: Params = {};
  SPEC.forEach((g, gi) => {
    const keys = g.rows.map((r) => r.k);
    let src: Filter | null = null;
    if (gi === 0) src = motion;
    else for (let i = fs.length - 1; i >= 0; i--) { if (fs[i].cfg[keys[0]] === true) { src = fs[i]; break; } }
    if (!src) return;
    keys.forEach((k) => { if (k in src!.cfg) out[k] = src!.cfg[k]; });
  });
  return out;
}

/* the motion filters in the stack, in the order they were added. The newest
   one follows the panel (P); the ones under it keep their own preset values */
export function moshStages(stack: string[], P: Params): Params[] {
  const movers = stack.filter((n) => BYNAME[n] && !BYNAME[n].overlay);
  if (movers.length < 2) return [P];
  return movers.slice(-MAX_STAGES).map((n, i, all) => {
    if (i === all.length - 1) return P;
    const o: Params = {}, c = BYNAME[n].cfg;
    MOSH_KEYS.forEach((key) => { o[key] = key in c ? c[key] : DEFAULTS[key]; });
    return o;
  });
}

/* Flicker, Mush, Drip and Long exposure keep running under a Burst */
export function liveBurst(P: Params): boolean {
  const m = P.moshOn ? parseFloat(P.moshMode) : -1;
  return m === 8 || m === 14 || m === 16;
}
export function burstRuns(m: number): boolean { return m === 8 || m === 14 || m === 16; }
