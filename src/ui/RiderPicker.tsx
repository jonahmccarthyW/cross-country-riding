// Rider picker: ready-made riders, and every part to change by hand (colours, pattern, skin, hair, body).
// The horse preview next to it shows the rider.
import {
  BUILDS,
  COLOUR_IDS,
  HAIR_COLOUR_IDS,
  HAIR_COLOURS,
  HAIR_STYLE_NAMES,
  HAIR_STYLES,
  HEIGHTS,
  PATTERN_NAMES,
  PATTERNS,
  RIDER_COLOURS,
  RIDER_PRESETS,
  sameRider,
  SKIN_IDS,
  SKINS,
  type RiderChoice,
} from '../../shared/riders';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function Swatches<K extends string>({ ids, colours, value, onPick, label }: { ids: readonly K[]; colours: Record<K, string>; value: K; onPick: (id: K) => void; label: string }) {
  return (
    <div className="rider-row">
      <span className="rider-label">{label}</span>
      <div className="swatches">
        {ids.map((id) => (
          <button
            key={id}
            className={id === value ? 'swatch active' : 'swatch'}
            style={{ background: colours[id] }}
            onClick={() => onPick(id)}
            aria-label={`${label}: ${cap(id)}`}
            title={cap(id)}
          />
        ))}
      </div>
    </div>
  );
}

function Choices<K extends string>({ ids, names, value, onPick, label }: { ids: readonly K[]; names?: Record<K, string>; value: K; onPick: (id: K) => void; label: string }) {
  return (
    <div className="rider-row">
      <span className="rider-label">{label}</span>
      <div className="segmented rider-choices">
        {ids.map((id) => (
          <button key={id} className={id === value ? 'active' : undefined} onClick={() => onPick(id)}>
            {names ? names[id] : cap(id)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function RiderPicker({ rider, onChange }: { rider: RiderChoice; onChange: (r: RiderChoice) => void }) {
  const set = <K extends keyof RiderChoice>(k: K) => (v: RiderChoice[K]) => onChange({ ...rider, [k]: v });
  return (
    <div className="rider-picker">
      <h3>Rider</h3>
      <div className="segmented rider-presets">
        {RIDER_PRESETS.map((p) => (
          <button key={p.name} className={sameRider(p.rider, rider) ? 'active' : undefined} onClick={() => onChange(p.rider)}>
            <span className="preset-dot" style={{ background: RIDER_COLOURS[p.rider.silks], borderColor: RIDER_COLOURS[p.rider.accent] }} />
            {p.name}
          </button>
        ))}
      </div>
      <details className="rider-custom">
        <summary>Customise</summary>
        <Swatches label="Silks" ids={COLOUR_IDS} colours={RIDER_COLOURS} value={rider.silks} onPick={set('silks')} />
        <Choices label="Pattern" ids={PATTERNS} names={PATTERN_NAMES} value={rider.pattern} onPick={set('pattern')} />
        {rider.pattern !== 'plain' && <Swatches label="Pattern colour" ids={COLOUR_IDS} colours={RIDER_COLOURS} value={rider.accent} onPick={set('accent')} />}
        <Swatches label="Helmet" ids={COLOUR_IDS} colours={RIDER_COLOURS} value={rider.helmet} onPick={set('helmet')} />
        <Swatches label="Breeches" ids={COLOUR_IDS} colours={RIDER_COLOURS} value={rider.breeches} onPick={set('breeches')} />
        <Swatches label="Saddle cloth" ids={COLOUR_IDS} colours={RIDER_COLOURS} value={rider.cloth} onPick={set('cloth')} />
        <Swatches label="Skin" ids={SKIN_IDS} colours={SKINS} value={rider.skin} onPick={set('skin')} />
        <Swatches label="Hair" ids={HAIR_COLOUR_IDS} colours={HAIR_COLOURS} value={rider.hair} onPick={set('hair')} />
        <Choices label="Hair style" ids={HAIR_STYLES} names={HAIR_STYLE_NAMES} value={rider.hairStyle} onPick={set('hairStyle')} />
        <Choices label="Height" ids={HEIGHTS} value={rider.height} onPick={set('height')} />
        <Choices label="Build" ids={BUILDS} value={rider.build} onPick={set('build')} />
      </details>
    </div>
  );
}
