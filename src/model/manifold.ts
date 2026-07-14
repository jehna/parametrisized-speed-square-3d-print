import Module, { type ManifoldToplevel } from 'manifold-3d';

export let M: ManifoldToplevel;

export async function initManifold(): Promise<void> {
  M = await Module();
  M.setup();
  M.setCircularSegments(32);
}
