# Parametric Speed Square Generator

A web app that generates a 3D-printable speed square (rafter square) of any
size, with two-color markings, and lets you download print-ready STL files.

**Live app: https://jehna.github.io/parametrisized-speed-square-3d-print/**

- Geometry is built entirely in the browser with [manifold-3d](https://github.com/elalish/manifold) (WASM CSG); preview with Three.js.
- The triangle is split into three parts: a thin bottom text layer (markings
  cut through, mirrored so they read correctly from below), a solid core, and
  a thin top text layer. Print the text layers dark and the core bright and
  the markings show through on both faces.
- The fence (the wide base bar) prints separately and slides onto a dovetail
  rail on the triangle — both parts print flat without supports. The last
  centimetre of the groove is a press fit.
- Features (all toggleable): degree scale, cm/inch ruler, Common + Hip/Val
  rafter scales (inch mode), diamond cutout, Swanson-style slot, scribe
  notches, pencil notches on degree marks, custom engraved text.
- All parameters sync to the URL, so a configuration can be shared as a link.

## Development

```sh
npm install
npm run dev     # local dev server
npm run build   # static production build in dist/
```

The output is fully static and can be hosted on e.g. GitHub Pages.

## Deployment

Pushing to `main` builds the app and publishes `dist/` to GitHub Pages via
the workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
Enable it once under **Settings → Pages → Source → GitHub Actions**.

## License

[MIT](LICENSE)
