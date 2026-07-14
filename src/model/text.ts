import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import type { CrossSection } from 'manifold-3d';
import helvJson from '../assets/helvetiker_bold.typeface.json';
import { M } from './manifold';

const font = new Font(helvJson as any);

// Column-major 3x3: x -> -x
const MIRROR_X: [number, number, number, number, number, number, number, number, number] =
  [-1, 0, 0, 0, 1, 0, 0, 0, 1];

export interface TextOpts {
  /** Cap height–ish font size in mm. */
  size: number;
  pos: [number, number];
  /** Rotation in degrees, counter-clockwise. */
  rotate?: number;
  align?: 'left' | 'center' | 'right';
  valign?: 'baseline' | 'middle' | 'top';
  /** Mirror each glyph in place (for the bottom face, read from below). */
  mirrored?: boolean;
}

/** Build a 2D cross-section of a text string, positioned/rotated in the XY plane. */
export function textCS(str: string, o: TextOpts): CrossSection {
  const shapes = font.generateShapes(str, o.size);
  const polys: [number, number][][] = [];
  for (const sh of shapes) {
    const pts = sh.extractPoints(6);
    polys.push(pts.shape.map((v) => [v.x, v.y] as [number, number]));
    for (const hole of pts.holes) polys.push(hole.map((v) => [v.x, v.y] as [number, number]));
  }
  if (polys.length === 0) return M.CrossSection.ofPolygons([]);
  let cs = M.CrossSection.ofPolygons(polys, 'EvenOdd');
  const bb = cs.bounds();
  const w = bb.max[0] - bb.min[0];
  // A mirrored glyph extends the opposite way, so swap left/right anchoring
  // to keep the text on the same side of its anchor point.
  const align = o.mirrored && o.align === 'left' ? 'right'
    : o.mirrored && o.align === 'right' ? 'left'
    : o.align;
  let dx = -bb.min[0];
  if (align === 'center') dx = -(bb.min[0] + w / 2);
  else if (align === 'right') dx = -bb.max[0];
  let dy = 0;
  if (o.valign === 'middle') dy = -(bb.min[1] + bb.max[1]) / 2;
  else if (o.valign === 'top') dy = -bb.max[1];
  cs = cs.translate([dx, dy]);
  if (o.mirrored) cs = cs.transform(MIRROR_X);
  if (o.rotate) cs = cs.rotate(o.rotate);
  return cs.translate(o.pos);
}

/** Approximate rendered width of a string at a given size (for layout decisions). */
export function textWidth(str: string, size: number): number {
  const shapes = font.generateShapes(str, size);
  let min = Infinity;
  let max = -Infinity;
  for (const sh of shapes) {
    for (const v of sh.extractPoints(2).shape) {
      if (v.x < min) min = v.x;
      if (v.x > max) max = v.x;
    }
  }
  return max > min ? max - min : 0;
}
