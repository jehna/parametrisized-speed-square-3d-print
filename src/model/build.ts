import type { CrossSection, Manifold, Mesh } from 'manifold-3d';
import { M } from './manifold';
import { buildLayout } from './layout';
import type { Params } from '../params';

export interface BuiltModel {
  /** Triangle shells, bottom to top, plus the fence bar in assembled position. */
  bottom: Mesh;
  core: Mesh;
  top: Mesh;
  bar: Mesh;
  /** Fence bar rotated groove-up, resting on the plate, for STL export. */
  barPrint: Mesh;
  L: number;
  thickness: number;
  textLayerMm: number;
  barWidth: number;
}

interface Joint {
  /** Dovetail depth (how far the ridge extends below y=0). */
  depth: number;
  /** Ridge height at the neck (y=0). */
  h1: number;
  /** Ridge height at the tip. */
  h2: number;
}

function jointDims(p: Params): Joint {
  const depth = Math.min(Math.max(p.barWidth * 0.45, 3.5), 8);
  const h1 = p.thickness * 0.35;
  const h2 = Math.min(p.thickness * 0.78, h1 + depth * 0.55);
  return { depth, h1, h2 };
}

/** Extrude a profile drawn in the (y, z) plane along the X axis. */
function profileAlongX(profile: CrossSection, length: number, x0: number): Manifold {
  // extrude() goes along local Z; rotate([90,0,90]) maps local (x,y,z) -> (z,x,y),
  // i.e. profile X -> world Y, profile Y -> world Z, extrusion -> world X.
  return profile.extrude(length).rotate([90, 0, 90]).translate([x0, 0, 0]);
}

function buildRidge(p: Params, L: number, cornerR: number): Manifold {
  const j = jointDims(p);
  const x0 = cornerR + 0.5;
  const len = L - cornerR - 0.5 - x0;
  // Bottom flush with z=0 so the triangle prints flat; the top ramps up so the
  // bar's groove ceiling locks it. 0.3 mm chamfer on the tip against elephant foot.
  const prof = M.CrossSection.ofPolygons(
    [
      [
        [0, 0],
        [0, j.h1],
        [-j.depth, j.h2],
        [-j.depth, 0.3],
        [-(j.depth - 0.3), 0],
      ],
    ],
    'EvenOdd',
  );
  return profileAlongX(prof, len, x0);
}

function buildBar(p: Params, L: number): Manifold {
  const j = jointDims(p);
  const c = p.clearance;
  const B = p.barThickness;
  const T = p.thickness;
  const lipBottom = p.lipBothSides ? (B - T) / 2 : 0;
  const W = p.barWidth;

  let bar = M.Manifold.cube([L, W, B]).translate([0, -W, -lipBottom]);

  // Groove: ridge profile grown by the clearance on the sides/top, floor kept
  // exactly at z=0 so the parts sit flush.
  const groove = M.CrossSection.ofPolygons(
    [
      [
        [0.5, 0],
        [0.5, j.h1 + c],
        [-(j.depth + c), j.h2 + c],
        [-(j.depth + c), 0],
      ],
    ],
    'EvenOdd',
  );
  // Lead-in chamfers on the groove opening edges (also handles elephant foot
  // on the mating part).
  const ch = 0.45;
  const chamferFloor = M.CrossSection.ofPolygons(
    [
      [
        [0.5, -0.1],
        [0.5, ch],
        [-ch, -0.1],
      ],
    ],
    'EvenOdd',
  );
  const chamferCeil = M.CrossSection.ofPolygons(
    [
      [
        [0.5, j.h1 + c + 0.1],
        [0.5, j.h1 + c - ch],
        [-ch, j.h1 + c + 0.1],
      ],
    ],
    'EvenOdd',
  );
  const negative = M.CrossSection.union([groove, chamferFloor, chamferCeil]);
  bar = M.Manifold.difference(bar, profileAlongX(negative, L + 2, -1));

  // 45° end chamfers on the outer corners, cosmetic.
  const chS = Math.min(W * 0.4, 8);
  const planCh = (pts: [number, number][]) =>
    M.CrossSection.ofPolygons([pts], 'EvenOdd')
      .extrude(B + 2)
      .translate([0, 0, -lipBottom - 1]);
  bar = M.Manifold.difference(bar, planCh([
    [-0.1, -W - 0.1],
    [chS, -W - 0.1],
    [-0.1, -W + chS],
  ]));
  bar = M.Manifold.difference(bar, planCh([
    [L + 0.1, -W - 0.1],
    [L + 0.1, -W + chS],
    [L - chS, -W - 0.1],
  ]));

  // Friction bump on the groove floor near the far end: lifts the ridge into
  // the ramp ceiling for a snug press fit. Slide the triangle in from x=0.
  const bumpH = c + 0.08;
  const bump = M.Manifold.cube([5, (j.depth + c) * 0.5, bumpH]).translate([
    L - 9,
    -(j.depth + c) * 0.75,
    0,
  ]);
  bar = M.Manifold.union(bar, bump);

  return bar;
}

function slab(z0: number, z1: number, L: number): Manifold {
  const pad = 30;
  return M.Manifold.cube([L + 2 * pad, L + 2 * pad, z1 - z0]).translate([-pad, -pad, z0]);
}

export function buildModel(p: Params): BuiltModel {
  const lay = buildLayout(p);
  const L = lay.L;
  const T = p.thickness;
  const tt = p.textLayers * p.layerHeight;

  const body = M.Manifold.union(lay.body.extrude(T), buildRidge(p, L, lay.cornerR));

  const cutTop3 = lay.cutTop.extrude(tt + 0.04).translate([0, 0, T - tt - 0.02]);
  const cutBottom3 = lay.cutBottom.extrude(tt + 0.04).translate([0, 0, -0.02]);
  const cutBody = M.Manifold.difference(body, M.Manifold.union(cutTop3, cutBottom3));

  // 2 µm gaps between the shells so STL vertex welding in slicers cannot fuse
  // them into one part; far below anything a printer can resolve.
  const gap = 0.002;
  const bottom = M.Manifold.intersection(cutBody, slab(0, tt - gap, L));
  const core = M.Manifold.intersection(cutBody, slab(tt, T - tt, L));
  const top = M.Manifold.intersection(cutBody, slab(T - tt + gap, T, L));

  const bar = buildBar(p, L);
  const lipBottom = p.lipBothSides ? (p.barThickness - T) / 2 : 0;
  // Rotate 90° about X: groove face (y=0) turns up, bar rests on its outer face.
  const barPrint = bar
    .rotate([90, 0, 0])
    .translate([0, p.barThickness - lipBottom, p.barWidth]);

  return {
    bottom: bottom.getMesh(),
    core: core.getMesh(),
    top: top.getMesh(),
    bar: bar.getMesh(),
    barPrint: barPrint.getMesh(),
    L,
    thickness: T,
    textLayerMm: tt,
    barWidth: p.barWidth,
  };
}
