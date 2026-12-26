# 05 — Manual verification pass against production build

**Blocked by:** 03, 04
**Spec:** `spec/dng-input.md` (testing section; full user-story matrix)

## What

Closing gate: run the full manual test matrix against a production build (`npm run build`, served under the sub-path base). No DNG fixtures are committed; use real camera files pulled in locally for each check.

## Test matrix

- [ ] **Full-res decode:** a real camera DNG → jpeg/png/webp/avif; output dimensions match the raw file exactly.
- [ ] **16-bit input:** a 16-bit DNG converts without banding or black output (compare against the TIFF 16-bit path behavior).
- [ ] **Orientation:** a portrait-shot DNG comes out correctly rotated; not double-rotated.
- [ ] **EXIF extraction:** metadata embedded in outputs that carry it matches the source (spot-check orientation tag = 1 post-apply).
- [ ] **MIME fallback:** drop a `.dng` renamed/reported as `application/octet-stream` — recognized by extension.
- [ ] **File picker:** `.dng` selectable without switching to "all files".
- [ ] **Formats line:** `dng` listed on the upload screen.
- [ ] **Corrupt file:** truncated/garbage DNG shows libraw's own error message, app doesn't hang.
- [ ] **Huge file:** a very large DNG fails loudly on allocation failure (libraw error), no silent corruption.
- [ ] **Lazy load:** libraw wasm requested only on first DNG conversion (Network tab), not on page load or non-DNG conversions.
- [ ] **No regressions:** heic, svg, tiff, avif conversions still work in the production build.

## Acceptance

All matrix items checked off against a production build served under `/projects/images_converter/`. Any failure sends the fix back to the owning ticket (01–04), not a new slice.