import type { CrossSection } from 'manifold-3d';
import { M } from './manifold';
import { textCS, textWidth } from './text';
import { type Params, sizeMm } from '../params';

/**
 * All 2D layout work happens here, in mm, in the triangle's object frame:
 * right-angle corner at (0,0), fence leg along +X (y=0), ruler leg along +Y
 * (x=0), hypotenuse x+y=L. The fence bar attaches below y=0.
 */
export interface Layout {
  /** Triangle outline minus all through-holes. */
  body: CrossSection;
  /** Marking cutters for the top face (readable from above). */
  cutTop: CrossSection;
  /** Marking cutters for the bottom face (glyphs mirrored in place). */
  cutBottom: CrossSection;
  L: number;
  /** Corner rounding radius of the outline. */
  cornerR: number;
}

const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Point at angle theta (degrees from the fence, pivot at origin) on the line x+y=c. */
function onLine(thetaDeg: number, c: number): [number, number] {
  const cos = Math.cos(thetaDeg * DEG);
  const sin = Math.sin(thetaDeg * DEG);
  const k = c / (cos + sin);
  return [k * cos, k * sin];
}

interface Dims {
  L: number;
  strokeW: number;
  degTextH: number;
  rafTextH: number;
  rulTextH: number;
  t1: number;
  t5: number;
  t10: number;
  /** Perpendicular web width reserved along the hypotenuse. */
  mH: number;
  /** Web width along the ruler leg (ruler markings only). */
  mL: number;
  /** Where the central cutout starts; leaves room for the scribing slot. */
  mLCut: number;
  /** Web width along the fence leg. */
  mB: number;
  /** Perpendicular offset of the Common number row (numbers closest to the degree scale). */
  opCommonText: number;
  /** Common tick band: from just past the numbers to the slot's outer edge. */
  cmnTickOps: [number, number];
  /** Hip-Val tick band: from the slot's inner edge to just before its numbers. */
  hipTickOps: [number, number];
  opHipText: number;
  /** Perpendicular offsets of the slot edges (outer = hypotenuse side); NaN if no slot. */
  opSlotLo: number;
  opSlotHi: number;
  slotH: number;
}

function dims(p: Params): Dims {
  const L = sizeMm(p);
  const ts = p.textScale;
  const strokeW = clamp(L * 0.003, 0.55, 0.85);
  const degTextH = clamp(L * 0.026, 2.8, 8) * ts;
  const rafTextH = clamp(L * 0.019, 2.6, 6) * ts;
  const rulTextH = clamp(L * 0.016, 2.6, 5) * ts;
  const t1 = clamp(L * 0.012, 1.8, 4);
  const t5 = t1 * 1.6;
  const t10 = t1 * 2.4;
  const showRafter = p.rafterScales && p.unit === 'in';
  // The slot is the Hip-Val reading window, so it only exists with the scales.
  const showSlot = p.slot && showRafter && L >= 110;
  const slotH = clamp(L * 0.032, 4, 10);
  const tickLen = clamp(rafTextH * 0.9, 2.5, 6);
  const opDeg = p.degreeScale ? t10 + 2.5 + degTextH + 2 : 2;

  // Swanson layout, from the hypotenuse inward: degree scale, Common numbers,
  // Common ticks rising to the slot's outer edge, the slot (reading window),
  // Hip-Val ticks from the slot's inner edge, Hip-Val numbers, central cutout.
  const opCommonText = opDeg + rafTextH / 2;
  const cmnTickStart = opCommonText + rafTextH / 2 + 0.5;
  const opSlotLo = showSlot ? (showRafter ? cmnTickStart + tickLen : opDeg + 2.5) : NaN;
  const opSlotHi = showSlot ? opSlotLo + slotH : NaN;
  const cmnTickOps: [number, number] = [cmnTickStart, showSlot ? opSlotLo + 0.3 : cmnTickStart + tickLen];
  const hipTickStart = showSlot ? opSlotHi - 0.3 : cmnTickOps[1] + 1.5;
  const hipTickOps: [number, number] = [hipTickStart, hipTickStart + tickLen];
  const opHipText = hipTickOps[1] + 0.5 + rafTextH / 2;
  const mH =
    (showRafter ? opHipText + rafTextH / 2 : showSlot ? opSlotHi : opDeg) + 3.5;

  const mL = clamp(Math.max(L * 0.09, t10 + 2 + rulTextH * 1.9), 9, 30);
  const showScribe = p.scribeNotches && L >= 130;
  const mLCut = mL + (showScribe ? SCRIBE_SLOT_W + 4 : 0);
  const mB = clamp(L * 0.1, 11, 30);
  return {
    L, strokeW, degTextH, rafTextH, rulTextH, t1, t5, t10,
    mH, mL, mLCut, mB, opCommonText, cmnTickOps, hipTickOps, opHipText,
    opSlotLo, opSlotHi, slotH,
  };
}

/** Width of the Hultafors-style serrated scribing slot. */
const SCRIBE_SLOT_W = 5;

/** A tick mark lying along the radial direction from the pivot, cutting through the hypotenuse edge. */
function radialTick(d: Dims, theta: number, len: number, w: number): CrossSection {
  const p0 = onLine(theta, d.L);
  const r0 = Math.hypot(p0[0], p0[1]) + 0.6;
  return M.CrossSection.square([len, w], true)
    .rotate(theta)
    .translate([
      (r0 - len / 2) * Math.cos(theta * DEG),
      (r0 - len / 2) * Math.sin(theta * DEG),
    ]);
}

/** A radial tick spanning between two perpendicular offsets from the hypotenuse. */
function radialTickBetween(
  d: Dims,
  theta: number,
  opFrom: number,
  opTo: number,
  w: number,
): CrossSection {
  const rAt = (op: number) => {
    const c = d.L - Math.SQRT2 * op;
    return c / (Math.cos(theta * DEG) + Math.sin(theta * DEG));
  };
  const r1 = rAt(opTo); // inner (larger offset -> smaller radius)
  const r2 = rAt(opFrom);
  const mid = (r1 + r2) / 2;
  return M.CrossSection.square([r2 - r1, w], true)
    .rotate(theta)
    .translate([mid * Math.cos(theta * DEG), mid * Math.sin(theta * DEG)]);
}

/** Unit direction along a hypotenuse-parallel line, toward increasing theta. */
const ALONG_LINE: [number, number] = [-Math.SQRT1_2, Math.SQRT1_2];

function degreeCutters(d: Dims, mirrored: boolean): CrossSection[] {
  const out: CrossSection[] = [];
  const edgeSpeedMid = 0.0123 * d.L; // mm per degree near 45°
  const tickStep = edgeSpeedMid >= 1.05 ? 1 : 5;
  for (let a = 0; a <= 90; a += tickStep) {
    const len = a % 10 === 0 ? d.t10 : a % 5 === 0 ? d.t5 : d.t1;
    out.push(radialTick(d, a, len, d.strokeW));
  }
  const digitW = d.degTextH * 1.3;
  const labelStep = edgeSpeedMid * 5 >= digitW * 1.35 ? 5 : edgeSpeedMid * 10 >= digitW * 1.35 ? 10 : 0;
  if (labelStep > 0) {
    const c = d.L - Math.SQRT2 * (d.t10 + 1.8 + d.degTextH / 2);
    for (let a = labelStep; a <= 90 - labelStep; a += labelStep) {
      out.push(
        textCS(String(a), {
          size: d.degTextH,
          pos: onLine(a, c),
          rotate: -45,
          align: 'center',
          valign: 'middle',
          mirrored,
        }),
      );
    }
  }
  return out;
}

function rafterCutters(d: Dims, mirrored: boolean): CrossSection[] {
  const out: CrossSection[] = [];
  const rows: Array<{
    run: number;
    opText: number;
    tickOps: [number, number];
    header: string;
    headerEnd: 'low' | 'high';
  }> = [
    // Header positions follow the Swanson: COMMON is labeled past the value
    // 30, HIP-VAL before the value 1.
    { run: 12, opText: d.opCommonText, tickOps: d.cmnTickOps, header: 'COMMON', headerEnd: 'high' },
    { run: 17, opText: d.opHipText, tickOps: d.hipTickOps, header: 'HIP-VAL', headerEnd: 'low' },
  ];
  for (const row of rows) {
    const cText = d.L - Math.SQRT2 * row.opText;
    const posOf = (r: number) => onLine(Math.atan2(r, row.run) / DEG, cText);
    for (let r = 1; r <= 30; r++) {
      const theta = Math.atan2(r, row.run) / DEG;
      out.push(radialTickBetween(d, theta, row.tickOps[0], row.tickOps[1], d.strokeW * 0.85));
    }
    // Label descending from 30 so the scale always ends on 30, like the
    // original; values are dropped where they would collide.
    let lastLabelPos: [number, number] | null = null;
    for (let r = 30; r >= 1; r--) {
      const pos = posOf(r);
      const w = textWidth(String(r), d.rafTextH);
      if (
        lastLabelPos === null ||
        Math.hypot(pos[0] - lastLabelPos[0], pos[1] - lastLabelPos[1]) >= w + 1.2
      ) {
        out.push(
          textCS(String(r), {
            size: d.rafTextH,
            pos,
            rotate: -45,
            align: 'center',
            valign: 'middle',
            mirrored,
          }),
        );
        lastLabelPos = pos;
      }
    }
    if (d.L >= 140) {
      const hdrH = d.rafTextH * 0.85;
      const hw = textWidth(row.header, hdrH) / 2;
      const place = (end: 'low' | 'high'): [number, number] => {
        const sign = end === 'high' ? 1 : -1;
        const anchor = end === 'high' ? posOf(30) : posOf(1);
        const gap = textWidth('30', d.rafTextH) / 2 + hw + 3;
        return [anchor[0] + sign * ALONG_LINE[0] * gap, anchor[1] + sign * ALONG_LINE[1] * gap];
      };
      let pos = place(row.headerEnd);
      // The low end sits near the fence on small squares; fall back to the
      // high end when the label would run off the body.
      if (row.headerEnd === 'low' && pos[1] - hdrH < 2) pos = place('high');
      out.push(
        textCS(row.header, {
          size: hdrH,
          pos,
          rotate: -45,
          align: 'center',
          valign: 'middle',
          mirrored,
        }),
      );
    }
  }
  // "TOP CUTS" between the Common row and the slot end, like the original.
  if (d.L >= 150 && !Number.isNaN(d.opSlotLo)) {
    const op = (d.cmnTickOps[0] + d.opSlotLo) / 2;
    out.push(
      textCS('TOP CUTS', {
        size: d.rafTextH * 0.7,
        pos: onLine(80, d.L - Math.SQRT2 * op),
        rotate: -45,
        align: 'center',
        valign: 'middle',
        mirrored,
      }),
    );
  }
  return out;
}

function rulerCutters(p: Params, d: Dims, mirrored: boolean): CrossSection[] {
  const out: CrossSection[] = [];
  const sq = (len: number, y: number, w = d.strokeW) =>
    M.CrossSection.square([len + 0.6, w], true).translate([(len - 0.6) / 2, y]);
  const maxY = (len: number) => d.L - len - 4;

  if (p.unit === 'cm') {
    for (let mm = 1; ; mm++) {
      const y = mm;
      const len = mm % 10 === 0 ? d.t10 * 0.9 : mm % 5 === 0 ? d.t5 * 0.9 : d.t1 * 0.75;
      if (y > maxY(len)) break;
      if (y < 2) continue;
      // Thin the 1 mm ticks so the gaps between them stay printable.
      out.push(sq(len, y, mm % 5 === 0 ? d.strokeW : Math.min(d.strokeW, 0.5)));
      if (mm % 10 === 0 && y <= d.L - d.t10 - 12) {
        out.push(
          textCS(String(mm / 10), {
            size: d.rulTextH,
            pos: [0.3 + d.t10 * 0.9 + 1.2, y],
            align: 'left',
            valign: 'middle',
            mirrored,
          }),
        );
      }
    }
  } else {
    const inch = 25.4;
    for (let k = 1; ; k++) {
      const y = (k * inch) / 8;
      const len =
        k % 8 === 0 ? d.t10 * 0.9 : k % 4 === 0 ? d.t5 * 0.9 : k % 2 === 0 ? d.t1 * 0.9 : d.t1 * 0.65;
      if (y > maxY(len)) break;
      out.push(sq(len, y, k % 4 === 0 ? d.strokeW : Math.min(d.strokeW, 0.5)));
      if (k % 8 === 0 && y <= d.L - d.t10 - 12) {
        out.push(
          textCS(String(k / 8), {
            size: d.rulTextH,
            pos: [0.3 + d.t10 * 0.9 + 1.2, y],
            align: 'left',
            valign: 'middle',
            mirrored,
          }),
        );
      }
    }
  }
  return out;
}

function diamondGeom(d: Dims): { cx: number; cy: number; w: number } {
  const w = clamp(d.mB * 0.75, 6, 18);
  const cx = Math.max(d.L * 0.4, d.mLCut + w / 2 + 4);
  const cy = Math.max(d.mB * 0.52, w / 2 + 2.5);
  return { cx, cy, w };
}

function labelCutters(p: Params, d: Dims, mirrored: boolean): CrossSection[] {
  const out: CrossSection[] = [];
  // PIVOT sits horizontally in the corner web, below the ruler's first number
  // and left of the scribing slot.
  if (d.L >= 110) {
    let pivotH = Math.min(d.rafTextH * 0.8, d.mB * 0.28);
    const maxX = (p.scribeNotches ? d.mL + 1.5 : d.mL + 8) - 1;
    let xs = 0.3 + d.t10 * 0.9 + 1.2;
    let w = textWidth('PIVOT', pivotH);
    if (xs + w > maxX) xs = Math.max(2, maxX - w);
    if (xs + w > maxX) {
      pivotH *= (maxX - xs) / w;
      w = maxX - xs;
    }
    if (pivotH >= 2) {
      out.push(
        textCS('PIVOT', {
          size: pivotH,
          pos: [xs, 5.5],
          align: 'left',
          valign: 'middle',
          mirrored,
        }),
      );
    }
  }

  const custom = p.customText.trim().toUpperCase();
  if (custom) {
    const dia = diamondGeom(d);
    const y = d.mB * 0.45;
    const xStart = (p.diamond ? dia.cx + dia.w / 2 : d.mL) + 4;
    const xEnd = d.L - y - d.mH * 1.5;
    const avail = xEnd - xStart;
    if (avail > 8) {
      let size = Math.min(d.rafTextH, d.mB * 0.32);
      const w = textWidth(custom, size);
      if (w > avail) size *= avail / w;
      if (size >= 2) {
        out.push(
          textCS(custom, {
            size,
            pos: [(xStart + xEnd) / 2, y],
            align: 'center',
            valign: 'middle',
            mirrored,
          }),
        );
      }
    }
  }
  return out;
}

function throughHoles(p: Params, d: Dims): CrossSection[] {
  const holes: CrossSection[] = [];

  // No central relief cutout: a solid body prints stiffer.
  const cc = d.L - Math.SQRT2 * d.mH;

  // Hultafors-style scribing slot: a narrow slot parallel to the ruler leg
  // with pencil notches on both edges at fine, regular distances from the
  // fence face. The edges are perpendicular to the sliding direction, so the
  // pencil stays seated while the square slides along the board.
  if (p.scribeNotches && d.mLCut > d.mL) {
    const x0 = d.mL + 1.5;
    const x1 = x0 + SCRIBE_SLOT_W;
    const y0 = 4;
    const y1 = cc - x1 + 2;
    if (y1 - y0 > 15) {
      const slot = M.CrossSection.square([SCRIBE_SLOT_W, y1 - y0], true)
        .translate([(x0 + x1) / 2, (y0 + y1) / 2])
        .offset(-1.2, 'Miter')
        .offset(1.2, 'Round');
      const pitch = p.unit === 'cm' ? 5 : 25.4 / 8;
      const teeth: CrossSection[] = [];
      for (let k = Math.ceil((y0 + 2.2) / pitch); k * pitch <= y1 - 2.2; k++) {
        const y = k * pitch;
        teeth.push(M.CrossSection.circle(1.1).translate([x0, y]));
        teeth.push(M.CrossSection.circle(1.1).translate([x1, y]));
      }
      holes.push(M.CrossSection.union([slot, ...teeth]));
    }
  }

  // Long narrow slot parallel to the hypotenuse (between the rafter rows).
  if (!Number.isNaN(d.opSlotLo)) {
    const cSlot = d.L - Math.SQRT2 * ((d.opSlotLo + d.opSlotHi) / 2);
    const yLow = d.mB + 5;
    const xLow = d.mL + 5;
    const len = (cSlot - yLow - xLow) * Math.SQRT2;
    if (len > 15) {
      const p1: [number, number] = [cSlot - yLow, yLow];
      const p2: [number, number] = [xLow, cSlot - xLow];
      const mid: [number, number] = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
      const r = d.slotH / 2;
      holes.push(
        M.CrossSection.square([len - 2 * r, 0.05], true)
          .offset(r, 'Round')
          .rotate(-45)
          .translate(mid),
      );
    }
  }

  if (p.diamond) {
    const dia = diamondGeom(d);
    holes.push(
      M.CrossSection.square(dia.w / Math.SQRT2, true).rotate(45).translate([dia.cx, dia.cy]),
    );
  }

  if (p.degreeNotches && p.degreeScale) {
    for (let a = 5; a <= 85; a += 5) {
      holes.push(M.CrossSection.circle(0.9).translate(onLine(a, d.L)));
    }
  }
  return holes;
}

function faceCutters(p: Params, d: Dims, mirrored: boolean): CrossSection {
  const parts: CrossSection[] = [];
  if (p.degreeScale) parts.push(...degreeCutters(d, mirrored));
  if (p.rafterScales && p.unit === 'in') parts.push(...rafterCutters(d, mirrored));
  if (p.ruler) parts.push(...rulerCutters(p, d, mirrored));
  parts.push(...labelCutters(p, d, mirrored));
  if (parts.length === 0) return M.CrossSection.ofPolygons([]);
  return M.CrossSection.union(parts);
}

export function buildLayout(p: Params): Layout {
  const d = dims(p);
  const cornerR = clamp(d.L * 0.015, 1.5, 5);

  let outline = M.CrossSection.ofPolygons([
    [
      [0, 0],
      [d.L, 0],
      [0, d.L],
    ],
  ])
    .offset(-cornerR, 'Miter')
    .offset(cornerR, 'Round');

  const holes = throughHoles(p, d);
  const body = holes.length ? M.CrossSection.difference([outline, ...holes]) : outline;

  return {
    body,
    cutTop: faceCutters(p, d, false),
    cutBottom: faceCutters(p, d, true),
    L: d.L,
    cornerR,
  };
}
