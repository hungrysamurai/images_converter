# 04 — Production build & sub-path deployment

**Blocked by:** 02
**Spec:** `spec/dng-input.md` (build config decisions)

## What

Make the production build emit and load the libraw wasm correctly under the `/projects/images_converter/` sub-path base.

- `vite.config.ts`:
  - Add `libraw-wasm` to `optimizeDeps.exclude` (alongside `@jsquash/avif`) — pre-bundling breaks `new URL('*.wasm', import.meta.url)` in emscripten glue.
  - Add `libraw-wasm` to the wasm-vendor manual-chunks guard (line 18, alongside `libheif-js` and `wasm-bundle`).
  - Fix the stale decoders guard: `src/lib/decoders/` (line 21) → actual path `src/lib/conversion/decoders/`.
- The libraw wasm fetch URL must resolve relative to the **worker** URL, not the document base, so it works under the sub-path base. Verify where libraw-wasm resolves its `.wasm` from when running inside the worker; if it uses `import.meta.url` from the main thread context, the worker bundling must preserve it.

## Acceptance

- [ ] `npm run build` succeeds and the `wasm-vendor` chunk contains libraw's wasm/glue.
- [ ] The built app, served under `/projects/images_converter/`, fetches `libraw.wasm` correctly (check the Network tab: request URL resolves against the worker chunk's location).
- [ ] Dev server still works (`npm run dev`) — the `optimizeDeps.exclude` change doesn't regress existing formats.
- [ ] The stale `src/lib/decoders/` guard no longer matches nothing; the `decoders` chunk actually contains the decoder modules.

## Out of scope

- The standalone convert-it.ru `--base=./` override (documented in the config comment; out of scope unless it breaks).