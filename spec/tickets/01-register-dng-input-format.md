# 01 — Register DNG as an input format

**Blocked by:** —
**Spec:** `spec/dng-input.md` (user stories 2–4)

## What

Make `.dng` files visible and selectable everywhere the app lists input formats, without promising any conversion yet.

- `src/types/formats.ts`:
  - Add `'dng'` to `INPUT_FORMATS`.
  - Add `dng: 'image/x-adobe-dng'` to `MIME`.
  - Add `dng: ['dng']` to `EXTENSIONS` — the extension fallback is what covers platforms that report `application/octet-stream` on drop (user story 3).
  - Exclude `dng` from `PreviewFormat` / `isPreviewFormat` alongside `tiff` and `heic` (no preview thumbnail).

The maps are typed `satisfies Record<InputFormat, …>`, so a missed entry is a compile error — this ticket is compile-enforced.

The file picker `accept` list and the upload-screen formats line derive from these maps and auto-wire; verify, don't duplicate.

## Acceptance

- [ ] `.dng` appears in the formats line on the upload screen.
- [ ] File picker accepts `.dng` files.
- [ ] Dropped `.dng` files are recognized even when the browser reports `application/octet-stream`.
- [ ] No thumbnail/preview is rendered for a dropped DNG.
- [ ] Conversion of a DNG fails with the existing "unsupported" error — this ticket proves routing wiring only, decode comes in 02.
- [ ] `npm run build` passes (the `satisfies` constraints catch any missed map entry).

## Out of scope

- Decoding, EXIF, build config — tickets 02–04.
- No new UI toggles (spec decision: no user-facing options on the DNG path).