# 03 — DNG EXIF & orientation

**Blocked by:** 02
**Spec:** `spec/dng-input.md` (user stories 7–8; EXIF decisions)

## What

Extract EXIF from DNG and apply orientation, reusing the existing TIFF IFD machinery — no new parser.

- Register a `loadExifExtractor` for the DNG entry in `src/lib/conversion/inputFormats.ts`, reusing `TiffReader` / `patchExif` from `src/lib/conversion/exif/tiff.ts` (DNG's metadata is a TIFF IFD; the parser already sets orientation to 1 after applying it).
- The user flip control must NOT be applied on the DNG path — orientation from EXIF is applied once by `patchExif`; adding the user transform on top would double-rotate. No new UI toggles of any kind.

## Acceptance

- [ ] A portrait-oriented DNG shot converts to the correct rotation in every output format.
- [ ] EXIF metadata is embedded in outputs that carry it (jpeg/png/webp paths), same as the TIFF path.
- [ ] The orientation is not applied twice (user flip control is bypassed on the DNG path).
- [ ] No new UI controls appear for DNG.

## Out of scope

- Any EXIF tags beyond what `TiffReader`/`patchExif` already handle.
- Decode itself (ticket 02).