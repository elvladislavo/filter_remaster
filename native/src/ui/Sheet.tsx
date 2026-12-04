/* Options: the bottom sheet with every setting. The Trace and Effects panes
   are built from SPEC, exactly as the web app builds them. */
import { useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FILTERS, fmt, Row, SPEC } from '../engine/params';
import {
  copyLink, deletePreset, doBurst, doClear, doFreeze, doShot, flipCamera, getPresets, resetAll,
  savePreset, setParam, setSheet, subscribePresets, toggleFilter, useCamera, useDemo, usePreset,
} from '../state/actions';
import { store, Tab, useApp } from '../state/store';
import { Btn, C, Card, Chips, H2, H3, MONO, Note, Rich, SliderRow, T, Tally, useT } from './kit';
import { LangPicker, pickVideo } from './Overlay';

const TABS: [Tab, string][] = [['help', 'Guide'], ['pre', 'Filters'], ['mosh', 'Trace'], ['fx', 'Effects'], ['src', 'Input']];

/* ---------------- Trace / Effects, from SPEC ---------------- */
function SpecPane({ tab }: { tab: 'mosh' | 'fx' }) {
  const P = useApp((s) => s.P);
  return (
    <View>
      {SPEC.filter((g) => g.tab === tab).map((g) => {
        const toggle = g.rows.find((r) => r.type === 'toggle');
        const off = toggle ? !P[toggle.k] : false;
        return (
          <View key={g.head}>
            <H2 k={g.head} />
            {g.note ? <Note k={g.note} /> : null}
            {g.rows.map((r: Row) => {
              if (r.type === 'toggle') {
                return <Tally key={r.k} on={!!P[r.k]} label={r.label} hint={r.hint} onPress={() => setParam(r.k, !P[r.k])} />;
              }
              if (r.type === 'select') {
                return <Chips key={r.k} label={r.label} value={String(P[r.k])} opts={r.opts} dim={off} onChange={(v) => setParam(r.k, v)} />;
              }
              return (
                <SliderRow key={r.k} label={r.label} value={P[r.k]} min={r.min} max={r.max} step={r.step}
                  shown={fmt(r, P[r.k])} dim={off} onChange={(v) => setParam(r.k, v)} />
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

/* ---------------- Filters ---------------- */
function FiltersPane() {
  const t = useT();
  const stack = useApp((s) => s.stack);
  const activePreset = useApp((s) => s.activePreset);
  const plabel = useApp((s) => s.plabel);
  const presets = useSyncExternalStore(subscribePresets, getPresets);
  const [name, setName] = useState('');
  const [note, setNote] = useState<{ k: string; v?: any }>({ k: 'Saved on this device. Copy as a link puts every setting into a URL instead.' });
  const on = stack.length ? stack : activePreset === 'Off' ? ['Off'] : [];
  return (
    <View>
      <Card>
        <H3>
          <T k="Built-in filters" style={{ fontWeight: '600' }} />
          <T k={plabel.key} vars={plabel.vars} style={{ color: C.lime, fontSize: 11, flexShrink: 1, textAlign: 'right' }} />
        </H3>
        <Note k="Here a tap adds a filter to what is on and a second tap takes it off. Up to three motion filters run one after another, each working on the last one’s picture." />
        <View style={s.grid}>
          {FILTERS.map((f) => (
            <Btn key={f.t} on={on.includes(f.t)} style={s.cell} onPress={() => toggleFilter(f.t)}
              accessibilityLabel={t(f.overlay ? '{n} {name}, layer' : '{n} {name}', { n: f.n, name: { t: f.t } })}>
              <Text style={s.cellN}>{f.n}{f.overlay ? ' ◇' : ''}</Text>
              <Text style={s.cellT} numberOfLines={2}>{t(f.t)}</Text>
            </Btn>
          ))}
        </View>
      </Card>
      <Card>
        <T k="Your own filters" style={{ fontWeight: '600', marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
          <TextInput value={name} onChangeText={setName} placeholder={t('Name this filter')} placeholderTextColor={C.muted}
            maxLength={28} autoCapitalize="none" style={s.input} accessibilityLabel={t('Name for the filter you are saving')} />
          <Btn onPress={() => { const n = savePreset(name); setName(''); setNote({ k: 'Saved “{name}” on this device.', v: { name: n } }); }}>
            <T k="Save" />
          </Btn>
        </View>
        {Object.keys(presets).map((n) => (
          <View key={n} style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
            <Btn on={activePreset === n} style={{ flex: 1, alignItems: 'flex-start' }} onPress={() => usePreset(n, presets[n])}>
              <Text style={s.txt}>{n}</Text>
            </Btn>
            <Btn onPress={() => deletePreset(n)} accessibilityLabel={t('Delete {name}', { name: n })}><Text style={s.txt}>×</Text></Btn>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Btn style={{ flex: 1 }} onPress={() => copyLink().then(
            () => setNote({ k: 'Link copied. It carries every setting in this panel.' }),
            () => setNote({ k: 'Could not copy the link.' }))}>
            <T k="Copy as a link" />
          </Btn>
          <Btn style={{ flex: 1 }} onPress={resetAll}><T k="Reset everything" /></Btn>
        </View>
        <Note k={note.k} vars={note.v} style={{ marginTop: 8 }} />
      </Card>
    </View>
  );
}

/* ---------------- Input ---------------- */
function InputPane() {
  const mode = useApp((s) => s.mode);
  const torch = useApp((s) => s.torch);
  const hasTorch = useApp((s) => s.hasTorch);
  const mirror = useApp((s) => s.mirror);
  const maxDim = useApp((s) => s.maxDim);
  const fast = useApp((s) => s.fastMotion);
  const srcNote = useApp((s) => s.srcNote);
  const perf = useApp((s) => s.perf);
  return (
    <View>
      <H2 k="Where the picture comes from" />
      <View style={s.grid2}>
        <Btn on={mode === 'demo'} style={s.half} onPress={useDemo}><T k="No camera" /></Btn>
        <Btn on={mode === 'file'} style={s.half} onPress={pickVideo}><T k="Video file" /></Btn>
        <Btn on={mode === 'cam'} style={s.half} onPress={() => useCamera()}><T k="Camera" /></Btn>
        <Btn style={s.half} onPress={flipCamera}><T k="Front / rear" /></Btn>
        <Btn on={torch} style={s.half} disabled={!(mode === 'cam' && hasTorch)} onPress={() => store.set({ torch: !torch })}>
          <T k="Flashlight" />
        </Btn>
      </View>
      <Note k={srcNote.key} vars={srcNote.vars} style={{ marginTop: 6 }} />
      <H2 k="Video file playback" />
      <Tally on={mirror > 0} label="Mirror" onPress={() => store.set({ mirror: mirror ? 0 : 1 })} />
      <H2 k="Performance" />
      <Note k="Turn these down if the picture stutters." />
      <SliderRow label="Detail" value={maxDim} min={360} max={1440} step={60} shown={String(maxDim)}
        onChange={(v) => store.set({ maxDim: v })} />
      <Chips label="Motion" value={fast ? '1' : '0'} opts={[['0', 'Accurate, slower'], ['1', 'Fast, rougher']]}
        onChange={(v) => store.set({ fastMotion: v === '1' })} />
      <Text style={[s.txt, { color: C.muted, fontSize: 11 }]}>{perf}</Text>
    </View>
  );
}

/* ---------------- Guide ---------------- */
function GuidePane() {
  return (
    <View>
      <Card><T k="Language" style={{ fontWeight: '600', marginBottom: 8 }} /><LangPicker /></Card>
      <Card>
        <T k="Start here" style={{ fontWeight: '600', marginBottom: 8 }} />
        {[
          '<b>Point the camera at something moving.</b> A still scene gives the effect nothing to work with — wave a hand in front of it and you will see it immediately.',
          '<b>Pick a filter</b> from the row just above the shutter. <b>0 Off</b> gives you the plain picture back. To layer ASCII, Negative or Thermal on top, open <b>Options</b> and use <b>Filters</b>.',
          '<b>Zoom</b> with two fingers on the picture, or tap <b>1×</b> above the filters for 2× and 3×.',
          '<b>Tap Freeze</b> on the right. The picture stops refreshing but the motion keeps dragging it. Tap again to release.',
          'The big button <b>saves a still</b> of the filtered picture to your photos.',
        ].map((k, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 8, marginBottom: 7 }}>
            <Text style={[s.txt, { color: C.lime }]}>{i + 1}.</Text>
            <Rich k={k} style={{ flex: 1, fontSize: 12.5 }} />
          </View>
        ))}
      </Card>
      <Card>
        <T k="The three buttons on the right" style={{ fontWeight: '600', marginBottom: 8 }} />
        <Note k="<b>Freeze</b> holds the current picture as the reference, and everything after it is painted with that frozen frame, dragged by live motion. It is the strongest single control in the app." />
        <Note k="<b>Burst</b> throws two seconds of violent breakage and releases on its own. Good on a beat." />
        <Note k="<b>Clear</b> wipes the mess that has built up and starts again from the live picture." />
      </Card>
      <Card>
        <T k="What is actually happening" style={{ fontWeight: '600', marginBottom: 8 }} />
        <Note k="Compressed video stores a few whole pictures and describes everything between them as motion. Damage the whole pictures and the motion keeps playing over a frame it was never meant for — that is a datamosh." />
        <Note k="This app estimates the motion itself, then withholds the refresh. Pixels stay where they are while the motion drags them around, which is the melting you see." />
      </Card>
      <Card>
        <T k="If something looks wrong" style={{ fontWeight: '600', marginBottom: 8 }} />
        <Note k="<b>Nothing is tracing.</b> The filter may be set to 0 Off, or the scene is too static. Wave your hand at the camera." />
        <Note k="<b>It stutters.</b> Lower <b>Detail</b> under Input, or set <b>Motion</b> to the fast setting." />
        <Note k="<b>The flashlight button is missing.</b> It only appears once a camera with a lamp is running — front cameras usually have none." />
      </Card>
      <Card>
        <T k="Keeping a filter" style={{ fontWeight: '600', marginBottom: 8 }} />
        <Note k="Under <b>Filters</b> you can name and save whatever you have dialled in, and <b>Copy as a link</b> packs every setting into a URL you can send to someone or keep as a bookmark." />
      </Card>
    </View>
  );
}

export function Sheet() {
  const open = useApp((x) => x.sheet);
  const tab = useApp((x) => x.tab);
  const frozen = useApp((x) => x.frozen);
  const ins = useSafeAreaInsets();
  if (!open) return null;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: C.scrim }]} onPress={() => setSheet(false)} />
      <View style={[s.sheet, { paddingBottom: ins.bottom }]}>
        <Pressable style={s.handle} onPress={() => setSheet(false)} accessibilityLabel="Close options"><View style={s.handleBar} /></Pressable>
        <View style={s.acts}>
          <Btn on={frozen} tone="red" style={s.act} onPress={doFreeze}><T k={frozen ? 'Unfreeze' : 'Freeze'} /></Btn>
          <Btn style={s.act} onPress={doBurst}><T k="Burst" /></Btn>
          <Btn style={s.act} onPress={doClear}><T k="Clear" /></Btn>
          <Btn style={s.act} onPress={doShot}><T k="Save a frame" /></Btn>
        </View>
        <View style={s.tabs}>
          {TABS.map(([k, label]) => (
            <Pressable key={k} onPress={() => store.set({ tab: k })} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={[s.tab, tab === k && s.tabOn]}>
              <T k={label} style={{ fontSize: 12, color: tab === k ? C.bone : C.muted }} numberOfLines={1} />
            </Pressable>
          ))}
        </View>
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 12, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          {tab === 'help' ? <GuidePane /> : tab === 'pre' ? <FiltersPane /> : tab === 'src' ? <InputPane /> : <SpecPane tab={tab} />}
        </ScrollView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  txt: { color: C.bone, fontFamily: MONO, fontSize: 13 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '78%', backgroundColor: C.sheet,
    borderTopWidth: 1, borderColor: C.hairLit, borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  handle: { alignItems: 'center', paddingTop: 9, paddingBottom: 5 },
  handleBar: { width: 38, height: 4, borderRadius: 2, backgroundColor: 'rgba(239,234,225,0.22)' },
  acts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 8, borderBottomWidth: 1, borderBottomColor: C.hair },
  act: { flexGrow: 1, flexBasis: '22%' },
  tabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.hair },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: C.lime },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  cell: { width: '31.5%', minHeight: 52, alignItems: 'flex-start', paddingHorizontal: 7 },
  cellN: { color: C.lime, fontFamily: MONO, fontSize: 11, fontWeight: '700' },
  cellT: { color: C.bone, fontFamily: MONO, fontSize: 11.5 },
  input: { flex: 1, color: C.bone, fontFamily: MONO, borderWidth: 1, borderColor: C.hair, borderRadius: 2, paddingHorizontal: 9, minHeight: 36 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  half: { width: '48.5%' },
});
