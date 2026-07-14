import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Mesh } from 'manifold-3d';
import type { BuiltModel } from './model/build';

const COLORS = {
  text: 0x1c1c1e,
  core: 0xff8a1e,
  bar: 0xff8a1e,
};

function mesh2geometry(mesh: Mesh): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const np = mesh.numProp;
  let pos: Float32Array;
  if (np === 3) {
    pos = mesh.vertProperties;
  } else {
    const n = mesh.vertProperties.length / np;
    pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[3 * i] = mesh.vertProperties[np * i];
      pos[3 * i + 1] = mesh.vertProperties[np * i + 1];
      pos[3 * i + 2] = mesh.vertProperties[np * i + 2];
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1));
  return geo;
}

export class Viewer {
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private parts: THREE.Mesh[] = [];
  private group = new THREE.Group();
  private exploded = false;
  private explodeTargets = new Map<THREE.Mesh, THREE.Vector3>();
  private halfSize = 170;
  private aspect = 1;

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x22262b);
    // Isometric-style orthographic camera, centered above the square and
    // tilted slightly toward the fence for a bit of 3D feel.
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 4000);
    this.camera.up.set(0, 0, 1);
    const tilt = (25 * Math.PI) / 180;
    this.camera.position.set(0, -1200 * Math.sin(tilt), 1200 * Math.cos(tilt));
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.1);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.6);
    dir.position.set(150, -200, 300);
    this.scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.5);
    dir2.position.set(-200, 150, -100);
    this.scene.add(dir2);

    this.scene.add(this.group);

    const resize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      this.renderer.setSize(w, h);
      this.aspect = w / h;
      this.updateFrustum();
    };
    new ResizeObserver(resize).observe(container);
    resize();

    const animate = () => {
      requestAnimationFrame(animate);
      for (const m of this.parts) {
        const t = this.explodeTargets.get(m);
        if (t) m.position.lerp(t, 0.15);
      }
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  private updateFrustum(): void {
    const s = this.halfSize;
    if (this.aspect >= 1) {
      this.camera.left = -s * this.aspect;
      this.camera.right = s * this.aspect;
      this.camera.top = s;
      this.camera.bottom = -s;
    } else {
      this.camera.left = -s;
      this.camera.right = s;
      this.camera.top = s / this.aspect;
      this.camera.bottom = -s / this.aspect;
    }
    this.camera.updateProjectionMatrix();
  }

  update(model: BuiltModel): void {
    for (const m of this.parts) {
      this.group.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.parts = [];
    this.explodeTargets.clear();

    const mk = (mesh: Mesh, color: number): THREE.Mesh => {
      const mat = new THREE.MeshStandardMaterial({
        color,
        flatShading: true,
        metalness: 0.05,
        roughness: 0.65,
      });
      const m = new THREE.Mesh(mesh2geometry(mesh), mat);
      this.group.add(m);
      this.parts.push(m);
      return m;
    };

    const bottom = mk(model.bottom, COLORS.text);
    mk(model.core, COLORS.core);
    const top = mk(model.top, COLORS.text);
    const bar = mk(model.bar, COLORS.bar);

    const dz = Math.max(15, model.L * 0.1);
    this.explodeTargets.set(bottom, new THREE.Vector3(0, 0, 0));
    this.explodeTargets.set(top, new THREE.Vector3(0, 0, 0));
    this.explodeTargets.set(bar, new THREE.Vector3(0, 0, 0));
    if (this.exploded) this.setExplodeTargets(model, bottom, top, bar, dz);
    (bar as any).__explode = () => this.setExplodeTargets(model, bottom, top, bar, dz);

    // Center the assembly (triangle + fence) around the origin.
    this.group.position.set(-model.L / 2, -(model.L - model.barWidth) / 2, -model.thickness / 2);
    this.controls.target.set(0, 0, 0);
    this.halfSize = model.L * 0.62;
    this.updateFrustum();
  }

  private setExplodeTargets(
    model: BuiltModel,
    bottom: THREE.Mesh,
    top: THREE.Mesh,
    bar: THREE.Mesh,
    dz: number,
  ): void {
    if (this.exploded) {
      this.explodeTargets.set(bottom, new THREE.Vector3(0, 0, -dz));
      this.explodeTargets.set(top, new THREE.Vector3(0, 0, dz));
      this.explodeTargets.set(bar, new THREE.Vector3(-model.L * 0.55, 0, 0));
    } else {
      this.explodeTargets.set(bottom, new THREE.Vector3(0, 0, 0));
      this.explodeTargets.set(top, new THREE.Vector3(0, 0, 0));
      this.explodeTargets.set(bar, new THREE.Vector3(0, 0, 0));
    }
  }

  /** Position the camera (mm, model frame is centered); used by tests/debug. */
  lookFrom(x: number, y: number, z: number): void {
    this.camera.position.set(x, y, z);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  setExploded(on: boolean): void {
    this.exploded = on;
    for (const m of this.parts) {
      const fn = (m as any).__explode;
      if (fn) fn();
    }
  }
}
