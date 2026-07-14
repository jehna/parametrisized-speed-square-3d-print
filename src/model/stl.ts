import type { Mesh } from 'manifold-3d';

/**
 * Serialize one or more meshes into a single binary STL. Each mesh becomes a
 * disjoint shell that slicers can separate with "split to parts".
 */
export function meshesToSTL(meshes: Mesh[]): ArrayBuffer {
  let totalTris = 0;
  for (const m of meshes) totalTris += m.triVerts.length / 3;

  const buf = new ArrayBuffer(84 + 50 * totalTris);
  const dv = new DataView(buf);
  dv.setUint32(80, totalTris, true);

  let off = 84;
  for (const m of meshes) {
    const np = m.numProp;
    const vp = m.vertProperties;
    const tv = m.triVerts;
    const numTri = tv.length / 3;
    for (let i = 0; i < numTri; i++) {
      const a = tv[3 * i] * np;
      const b = tv[3 * i + 1] * np;
      const c = tv[3 * i + 2] * np;
      const ax = vp[a], ay = vp[a + 1], az = vp[a + 2];
      const bx = vp[b], by = vp[b + 1], bz = vp[b + 2];
      const cx = vp[c], cy = vp[c + 1], cz = vp[c + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len > 0) {
        nx /= len; ny /= len; nz /= len;
      }
      dv.setFloat32(off, nx, true);
      dv.setFloat32(off + 4, ny, true);
      dv.setFloat32(off + 8, nz, true);
      dv.setFloat32(off + 12, ax, true);
      dv.setFloat32(off + 16, ay, true);
      dv.setFloat32(off + 20, az, true);
      dv.setFloat32(off + 24, bx, true);
      dv.setFloat32(off + 28, by, true);
      dv.setFloat32(off + 32, bz, true);
      dv.setFloat32(off + 36, cx, true);
      dv.setFloat32(off + 40, cy, true);
      dv.setFloat32(off + 44, cz, true);
      dv.setUint16(off + 48, 0, true);
      off += 50;
    }
  }
  return buf;
}

export function downloadSTL(buf: ArrayBuffer, filename: string): void {
  downloadBlob(new Blob([buf], { type: 'model/stl' }), filename);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
