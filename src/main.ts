import './style.css';
import { initManifold } from './model/manifold';
import { buildModel, type BuiltModel } from './model/build';
import { meshesToSTL, downloadBlob } from './model/stl';
import { storeZip } from './model/zip';
import { buildPanel } from './ui';
import { Viewer } from './viewer';
import { fromQuery, toQuery, validate, type Params } from './params';

const README = `Parametric Speed Square — print files
=====================================

triangle-bottom-text.stl  } Import these THREE files together and answer YES when
triangle-core.stl         } the slicer asks to load them as a single object with
triangle-top-text.stl     } multiple parts (Bambu Studio / OrcaSlicer / PrusaSlicer).

Assign a dark filament to the two thin text parts and a bright color to the
core: the markings then show through on both faces. Loose letter islands
(e.g. the inside of a 0) stay aligned because the parts share coordinates.

fence.stl: the separate fence bar, already oriented groove-up. Print in any
color, no supports needed. Slide it onto the triangle's dovetail rail from
the end; the last centimetre is a press fit.

If the fit is too tight or loose, regenerate with a different joint clearance.
`;

async function start() {
  const panelEl = document.getElementById('panel')!;
  const viewportEl = document.getElementById('viewport')!;

  const status = document.createElement('div');
  status.id = 'status';
  status.textContent = 'Loading geometry engine…';
  viewportEl.appendChild(status);

  await initManifold();

  const params: Params = fromQuery(location.search);
  const viewer = new Viewer(viewportEl);
  let model: BuiltModel | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const ui = buildPanel(panelEl, params, {
    onChange: () => {
      ui.syncFromParams();
      clearTimeout(timer);
      timer = setTimeout(rebuild, 250);
    },
    onDownloadZip: () => {
      if (!model) return;
      const readme = new TextEncoder().encode(README);
      const blob = storeZip([
        { name: 'triangle-bottom-text.stl', data: new Uint8Array(meshesToSTL([model.bottom])) },
        { name: 'triangle-core.stl', data: new Uint8Array(meshesToSTL([model.core])) },
        { name: 'triangle-top-text.stl', data: new Uint8Array(meshesToSTL([model.top])) },
        { name: 'fence.stl', data: new Uint8Array(meshesToSTL([model.barPrint])) },
        { name: 'README.txt', data: readme },
      ]);
      downloadBlob(blob, `speed-square-${params.size}${params.unit}.zip`);
    },
    onExplode: (on) => viewer.setExploded(on),
  });

  function rebuild() {
    const errs = validate(params);
    ui.showErrors(errs);
    if (errs.length) return;

    status.textContent = 'Generating…';
    ui.setBusy(true);
    // Let the status paint before the synchronous CSG work.
    requestAnimationFrame(() => {
      setTimeout(() => {
        try {
          const t0 = performance.now();
          model = buildModel(params);
          viewer.update(model);
          status.textContent = `Generated in ${Math.round(performance.now() - t0)} ms`;
          history.replaceState(null, '', `?${toQuery(params)}`);
        } catch (err) {
          console.error(err);
          ui.showErrors([
            'Geometry generation failed with these parameters. Previous model kept. ' +
              String(err),
          ]);
          status.textContent = 'Error';
        } finally {
          ui.setBusy(false);
        }
      }, 0);
    });
  }

  rebuild();
  (window as any).__app = { viewer, params, rebuild: () => rebuild() };
}

start();
