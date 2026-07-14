import {
  type Params,
  type Unit,
  DEFAULT_SIZE,
  SIZE_PRESETS,
  sizeLimits,
} from './params';

export interface UICallbacks {
  onChange: () => void;
  onDownloadZip: () => void;
  onExplode: (on: boolean) => void;
}

export function buildPanel(root: HTMLElement, p: Params, cb: UICallbacks): {
  showErrors: (errs: string[]) => void;
  setBusy: (busy: boolean) => void;
  syncFromParams: () => void;
} {
  root.innerHTML = '';
  const syncFns: Array<() => void> = [];

  const h1 = document.createElement('h1');
  h1.textContent = 'Speed Square Generator';
  root.appendChild(h1);
  const sub = document.createElement('p');
  sub.className = 'sub';
  sub.textContent = 'Parametric 3D-printable rafter square with two-color markings and a slide-on fence. Downloads as a ZIP of STL files.';
  root.appendChild(sub);

  const errBox = document.createElement('div');
  errBox.className = 'errors';
  errBox.style.display = 'none';

  function section(title: string): HTMLElement {
    const s = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = title;
    s.appendChild(h);
    root.appendChild(s);
    return s;
  }

  function row(parent: HTMLElement, label: string): HTMLElement {
    const r = document.createElement('label');
    r.className = 'row';
    const span = document.createElement('span');
    span.textContent = label;
    r.appendChild(span);
    parent.appendChild(r);
    return r;
  }

  function numberInput(
    parent: HTMLElement,
    label: string,
    get: () => number,
    set: (v: number) => void,
    opts: { min?: number; max?: number; step?: number } = {},
  ): HTMLInputElement {
    const r = row(parent, label);
    const inp = document.createElement('input');
    inp.type = 'number';
    if (opts.min !== undefined) inp.min = String(opts.min);
    if (opts.max !== undefined) inp.max = String(opts.max);
    inp.step = String(opts.step ?? 1);
    inp.value = String(get());
    inp.addEventListener('input', () => {
      const v = Number(inp.value);
      if (Number.isFinite(v)) {
        set(v);
        cb.onChange();
      }
    });
    r.appendChild(inp);
    syncFns.push(() => (inp.value = String(get())));
    return inp;
  }

  function checkbox(
    parent: HTMLElement,
    label: string,
    get: () => boolean,
    set: (v: boolean) => void,
  ): HTMLElement {
    const r = row(parent, label);
    r.classList.add('check');
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.checked = get();
    inp.addEventListener('change', () => {
      set(inp.checked);
      cb.onChange();
    });
    r.insertBefore(inp, r.firstChild);
    syncFns.push(() => (inp.checked = get()));
    return r;
  }

  // ---- Dimensions ----
  const dim = section('Dimensions');

  const unitRow = row(dim, 'Units');
  const unitWrap = document.createElement('div');
  unitWrap.className = 'seg';
  const unitBtns: Record<Unit, HTMLButtonElement> = {} as any;
  (['cm', 'in'] as Unit[]).forEach((u) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = u;
    b.addEventListener('click', () => {
      if (p.unit === u) return;
      p.unit = u;
      p.size = DEFAULT_SIZE[u];
      syncAll();
      cb.onChange();
    });
    unitWrap.appendChild(b);
    unitBtns[u] = b;
  });
  unitRow.appendChild(unitWrap);
  syncFns.push(() => {
    unitBtns.cm.classList.toggle('active', p.unit === 'cm');
    unitBtns.in.classList.toggle('active', p.unit === 'in');
  });

  const sizeInput = numberInput(
    dim,
    'Size (leg length)',
    () => p.size,
    (v) => (p.size = v),
    { step: 0.5 },
  );
  syncFns.push(() => {
    const lim = sizeLimits(p.unit);
    sizeInput.min = String(lim.min);
    sizeInput.max = String(lim.max);
  });

  const presetRow = row(dim, 'Presets');
  const presetWrap = document.createElement('div');
  presetWrap.className = 'seg presets';
  presetRow.appendChild(presetWrap);
  syncFns.push(() => {
    presetWrap.innerHTML = '';
    for (const s of SIZE_PRESETS[p.unit]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${s} ${p.unit}`;
      b.classList.toggle('active', p.size === s);
      b.addEventListener('click', () => {
        p.size = s;
        syncAll();
        cb.onChange();
      });
      presetWrap.appendChild(b);
    }
  });

  numberInput(dim, 'Body thickness (mm)', () => p.thickness, (v) => (p.thickness = v), {
    min: 2.5, max: 12, step: 0.5,
  });
  numberInput(dim, 'Fence thickness (mm)', () => p.barThickness, (v) => (p.barThickness = v), {
    min: 4, max: 30, step: 0.5,
  });
  numberInput(dim, 'Fence width (mm)', () => p.barWidth, (v) => (p.barWidth = v), {
    min: 8, max: 40, step: 1,
  });
  checkbox(dim, 'Fence lip on both faces', () => p.lipBothSides, (v) => (p.lipBothSides = v));

  // ---- Features ----
  const feat = section('Features');
  checkbox(feat, 'Degree scale (0–90°)', () => p.degreeScale, (v) => (p.degreeScale = v));
  checkbox(feat, 'Ruler', () => p.ruler, (v) => (p.ruler = v));
  const rafterRow = checkbox(feat, 'Rafter scales (Common + Hip/Val)', () => p.rafterScales, (v) => (p.rafterScales = v));
  syncFns.push(() => {
    rafterRow.style.display = p.unit === 'in' ? '' : 'none';
  });
  checkbox(feat, 'Diamond cutout', () => p.diamond, (v) => (p.diamond = v));
  checkbox(feat, 'Scribing slot', () => p.scribeNotches, (v) => (p.scribeNotches = v));
  const slotRow = checkbox(feat, 'Hip-Val slot window', () => p.slot, (v) => (p.slot = v));
  syncFns.push(() => {
    slotRow.style.display = p.unit === 'in' ? '' : 'none';
  });
  checkbox(feat, 'Pencil notches on degree marks', () => p.degreeNotches, (v) => (p.degreeNotches = v));

  const textRow = row(feat, 'Custom text');
  const textInp = document.createElement('input');
  textInp.type = 'text';
  textInp.maxLength = 40;
  textInp.value = p.customText;
  textInp.addEventListener('input', () => {
    p.customText = textInp.value;
    cb.onChange();
  });
  textRow.appendChild(textInp);
  syncFns.push(() => (textInp.value = p.customText));

  // ---- Printing ----
  const pr = section('Printing');
  numberInput(pr, 'Layer height (mm)', () => p.layerHeight, (v) => (p.layerHeight = v), {
    min: 0.05, max: 0.4, step: 0.05,
  });
  numberInput(pr, 'Text layers (per face)', () => p.textLayers, (v) => (p.textLayers = v), {
    min: 1, max: 6, step: 1,
  });
  numberInput(pr, 'Joint clearance (mm)', () => p.clearance, (v) => (p.clearance = v), {
    min: 0, max: 0.5, step: 0.05,
  });
  numberInput(pr, 'Text scale', () => p.textScale, (v) => (p.textScale = v), {
    min: 0.5, max: 2, step: 0.1,
  });

  root.appendChild(errBox);

  // ---- Downloads ----
  const dl = document.createElement('div');
  dl.className = 'downloads';
  const btnTri = document.createElement('button');
  btnTri.className = 'primary';
  btnTri.textContent = 'Download print files (ZIP)';
  btnTri.addEventListener('click', cb.onDownloadZip);
  dl.append(btnTri);
  root.appendChild(dl);

  const explodeRow = document.createElement('label');
  explodeRow.className = 'row check explode';
  const expInp = document.createElement('input');
  expInp.type = 'checkbox';
  expInp.addEventListener('change', () => cb.onExplode(expInp.checked));
  const expSpan = document.createElement('span');
  expSpan.textContent = 'Exploded view';
  explodeRow.append(expInp, expSpan);
  root.appendChild(explodeRow);

  // ---- Print instructions ----
  const info = document.createElement('details');
  info.className = 'info';
  const sum = document.createElement('summary');
  sum.textContent = 'Printing instructions';
  info.appendChild(sum);
  const infoBody = document.createElement('div');
  info.appendChild(infoBody);
  root.appendChild(info);
  syncFns.push(() => {
    const tt = (p.textLayers * p.layerHeight).toFixed(2);
    infoBody.innerHTML = `
      <ol>
        <li>Import the three <b>triangle-*.stl</b> files together and answer <i>yes</i> when the
            slicer asks to load them as a single object with multiple parts
            (Bambu Studio / OrcaSlicer / PrusaSlicer).</li>
        <li>Assign a dark filament to the two thin text parts (${tt} mm each) and a bright
            color to the core — the markings show through from both sides.
            Single-nozzle printers: print all three parts as one and add manual filament
            changes at ${tt} mm and ${(p.thickness - p.textLayers * p.layerHeight).toFixed(2)} mm.</li>
        <li><b>fence.stl</b> is already oriented groove-up; print it in any color, no supports.</li>
        <li>Slide the fence onto the triangle's dovetail from the end — the last centimetre
            is a press fit. Too tight/loose? Adjust <i>Joint clearance</i> and reprint the fence.</li>
      </ol>`;
  });

  function syncAll() {
    for (const f of syncFns) f();
  }
  syncAll();

  return {
    showErrors: (errs: string[]) => {
      errBox.style.display = errs.length ? '' : 'none';
      errBox.innerHTML = errs.map((e) => `<div>⚠ ${e}</div>`).join('');
      btnTri.disabled = errs.length > 0;
    },
    setBusy: (busy: boolean) => {
      root.classList.toggle('busy', busy);
    },
    syncFromParams: syncAll,
  };
}
