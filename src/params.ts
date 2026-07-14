export type Unit = 'cm' | 'in';

export interface Params {
  unit: Unit;
  /** Leg length of the triangle, in the selected unit (cm or in). */
  size: number;
  /** Triangle body thickness, mm. */
  thickness: number;
  /** Fence bar total thickness (Z), mm. Lips protrude beyond the triangle faces. */
  barThickness: number;
  /** Fence bar width in the plane (how far it extends from the triangle edge), mm. */
  barWidth: number;
  /** Lip on both faces (classic) or only on top (flush bottom). */
  lipBothSides: boolean;

  degreeScale: boolean;
  ruler: boolean;
  rafterScales: boolean; // inch mode only
  diamond: boolean;
  scribeNotches: boolean;
  degreeNotches: boolean;
  /** Long narrow slot between the rafter scales, like the classic Swanson. */
  slot: boolean;
  customText: string;

  /** Number of print layers for each text face layer. */
  textLayers: number;
  /** Layer height used to compute text layer thickness, mm. */
  layerHeight: number;
  /** Sliding joint clearance, mm. */
  clearance: number;
  /** Multiplier for all text sizes. */
  textScale: number;
}

export const DEFAULTS: Params = {
  unit: 'cm',
  size: 25,
  thickness: 5,
  barThickness: 11,
  barWidth: 14,
  lipBothSides: true,
  degreeScale: true,
  ruler: true,
  rafterScales: true,
  diamond: true,
  scribeNotches: true,
  degreeNotches: false,
  slot: true,
  customText: 'SPEED SQUARE',
  textLayers: 3,
  layerHeight: 0.2,
  clearance: 0.15,
  textScale: 1,
};

/** Default size when switching unit systems. */
export const DEFAULT_SIZE: Record<Unit, number> = { cm: 25, in: 7 };
export const SIZE_PRESETS: Record<Unit, number[]> = {
  cm: [18, 25, 30],
  in: [7, 12],
};

export function sizeMm(p: Params): number {
  return p.unit === 'cm' ? p.size * 10 : p.size * 25.4;
}

export interface Limit {
  min: number;
  max: number;
}

export function sizeLimits(unit: Unit): Limit {
  return unit === 'cm' ? { min: 8, max: 60 } : { min: 3, max: 24 };
}

/** Returns a list of human-readable problems; empty list = valid. */
export function validate(p: Params): string[] {
  const errs: string[] = [];
  const sl = sizeLimits(p.unit);
  if (!(p.size >= sl.min && p.size <= sl.max))
    errs.push(`Size must be ${sl.min}–${sl.max} ${p.unit}.`);
  if (!(p.thickness >= 2.5 && p.thickness <= 12))
    errs.push('Thickness must be 2.5–12 mm.');
  const minBar = p.lipBothSides ? p.thickness + 2 : p.thickness + 1;
  if (!(p.barThickness >= minBar && p.barThickness <= 30))
    errs.push(`Fence thickness must be ${minBar}–30 mm (must exceed triangle thickness).`);
  if (!(p.barWidth >= 8 && p.barWidth <= 40))
    errs.push('Fence width must be 8–40 mm.');
  if (!(p.textLayers >= 1 && p.textLayers <= 6))
    errs.push('Text layers must be 1–6.');
  if (!(p.layerHeight >= 0.05 && p.layerHeight <= 0.4))
    errs.push('Layer height must be 0.05–0.4 mm.');
  if (2 * p.textLayers * p.layerHeight >= p.thickness - 0.6)
    errs.push('Text layers too thick for the body: leave at least 0.6 mm of core.');
  if (!(p.clearance >= 0 && p.clearance <= 0.5))
    errs.push('Clearance must be 0–0.5 mm.');
  if (!(p.textScale >= 0.5 && p.textScale <= 2))
    errs.push('Text scale must be 0.5–2.');
  return errs;
}

const BOOL_KEYS = [
  'lipBothSides',
  'degreeScale',
  'ruler',
  'rafterScales',
  'diamond',
  'scribeNotches',
  'degreeNotches',
  'slot',
] as const;
const NUM_KEYS = [
  'size',
  'thickness',
  'barThickness',
  'barWidth',
  'textLayers',
  'layerHeight',
  'clearance',
  'textScale',
] as const;

export function toQuery(p: Params): string {
  const q = new URLSearchParams();
  q.set('unit', p.unit);
  for (const k of NUM_KEYS) if (p[k] !== DEFAULTS[k]) q.set(k, String(p[k]));
  for (const k of BOOL_KEYS) if (p[k] !== DEFAULTS[k]) q.set(k, p[k] ? '1' : '0');
  if (p.customText !== DEFAULTS.customText) q.set('customText', p.customText);
  return q.toString();
}

export function fromQuery(qs: string): Params {
  const q = new URLSearchParams(qs);
  const p: Params = { ...DEFAULTS };
  const unit = q.get('unit');
  if (unit === 'cm' || unit === 'in') {
    p.unit = unit;
    p.size = DEFAULT_SIZE[unit];
  }
  for (const k of NUM_KEYS) {
    const v = q.get(k);
    if (v !== null && Number.isFinite(Number(v))) (p as any)[k] = Number(v);
  }
  for (const k of BOOL_KEYS) {
    const v = q.get(k);
    if (v !== null) (p as any)[k] = v === '1';
  }
  const t = q.get('customText');
  if (t !== null) p.customText = t.slice(0, 40);
  return p;
}
