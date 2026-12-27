# 02 — Decode DNG via libraw-wasm

**Blocked by:** 01
**Spec:** `spec/dng-input.md` (user stories 1, 5, 6; decode decisions)

## What

Full-resolution DNG decode in the conversion worker, following the HEIC lazy-load precedent.

- Add `libraw-wasm@1.6.0` (npm, ybouane, ISC) as a dependency.
- New decoder module under `src/lib/conversion/decoders/` for DNG, registered in the decoder registry (`src/lib/conversion/inputFormats.ts`) keyed by MIME `image/x-adobe-dng`, with a lazy `loadDecoder` that imports the module inside the function — same pattern as `decoders/heic.ts`. It runs in the conversion worker, so libraw's own Web Worker spawning and its 256 MB initial memory come for free.
- Decode behavior (spec decisions):
  - Always full-resolution; no downscale-before-decode.
  - Decode only the first IFD.
  - 16-bit data downsampled to 8-bit RGBA via `UTIF.toRGBA8` (precedent: `decoders/tiff.ts`).
  - `LibRawSettings`: only `useCameraWb: true` (camera white balance), defaults for the rest.
  - No size limits imposed by the app.
- Error handling: `libraw-wasm` loses the text of C++ exceptions, so the decoder throws its own error when libraw returns no image. The UI marks the failed file's card with a general message; the technical one goes to the console.
- `dng` is never added to `OUTPUT_FORMATS` — input-only, enforced by the type system.

## Acceptance

- [ ] A `.dng` file converts to each existing output format (jpeg, png, webp, avif, pdf, bmp, gif, tiff) from a real camera file.
- [ ] Output is full-resolution (dimensions match the raw file, not a preview scale).
- [ ] 16-bit DNG input renders correctly (no banding/black image), same as the TIFF path.
- [ ] libraw-wasm is lazy-loaded: only fetched on first DNG conversion, not on page load or for non-DNG conversions.
- [ ] A corrupt/truncated DNG is marked as failed on its card in the UI.
- [ ] No automated tests for the decoder seam (spec decision) — verified manually in the browser. No DNG fixtures committed to the repo.

## Out of scope

- EXIF extraction and orientation (ticket 03).
- Production build / chunking config (ticket 04).