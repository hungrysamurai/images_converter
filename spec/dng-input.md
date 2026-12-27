# Spec: DNG as an input-only format

Branch: `dng-input`

## Problem Statement

A photographer with Adobe Digital Negative (`.dng`) raw files cannot use this converter at all. The file picker rejects the files, drag-and-drop does not recognize them, and there is no decoder for the format. The user is forced to export to JPEG/WebP in desktop software first, which defeats the purpose of a fast in-browser converter.

## Solution

The converter accepts `.dng` files as an input format alongside the existing inputs. On upload, the file is routed to a new DNG decoder that performs a full raw decode and demosaic via `libraw-wasm`, running lazily in the conversion worker (same precedent as HEIC). The decoded image flows through the existing resize/encode pipeline to any existing output format. DNG EXIF metadata (including orientation) is extracted by reusing the existing TIFF IFD parser. DNG is strictly input-only: it is never offered as an output format, and it has no preview/thumbnail, consistent with TIFF and HEIC.

## User Stories

1. As a photographer, I want to convert `.dng` files to common web formats in the browser, so that I can publish raw camera files without opening desktop software.
2. As a photographer, I want `.dng` files to be selectable in the file picker, so that I do not have to switch to an "all files" filter to find my raw files.
3. As a photographer, I want dropped `.dng` files to be recognized by extension even when the browser/OS reports a generic MIME type (`application/octet-stream`), so that detection works regardless of the platform's MIME mapping.
4. As a photographer, I want `.dng` listed in the supported-formats line, so that I know the format is supported before I try it.
5. As a photographer, I want the full-resolution image decoded from the DNG, so that output quality is not degraded by a preview-scale decode.
6. As a photographer, I want 16-bit DNG data downsampled to 8-bit RGBA for display/encoding, so that the image renders correctly in the browser (same behavior as the TIFF path).
7. As a photographer, I want EXIF metadata from the DNG (orientation, etc.) applied during conversion, so that portrait-oriented shots come out correctly rotated.
8. As a photographer, I want orientation taken from the DNG's EXIF orientation tag rather than any user flip control, so that the image is not double-transformed.
9. As a photographer, I want to convert DNG to the same set of output formats as every other input format, so that the conversion UX is uniform.
10. As a photographer, I want DNG files to show no preview/thumbnail, consistent with TIFF and HEIC, so that the UI does not promise capabilities it does not have.
11. As a photographer, I want a file that fails to convert (corrupt, too large, unsupported) to be marked as failed on its card, so that I know which file has a problem.
12. As a photographer with very large raw files, I want allocation failures to fail loudly rather than silently produce a broken image, so that I know the conversion did not happen.
13. As a user on a slow connection, I want the DNG decoder payload to load only on the first DNG conversion, so that initial page load and conversions of other formats are not slowed down.
14. As a user, I want DNG to never appear as an output format option, so that I am not offered a conversion the tool cannot perform.
15. As a deployed-app visitor, I want the DNG wasm payload to resolve correctly under the app's deployed base path, so that conversion works in production, not just in dev.

## Implementation Decisions

- **Decode strategy:** full raw decode + demosaic via `libraw-wasm` v1.6.0, lazy-loaded in the conversion worker on first DNG upload (HEIC precedent). Only the main image (first IFD) is decoded.
- **Error handling:** any failed source file, of any format, gets an error mark on its card with a general localized message (damaged, too large or unsupported). The mark is cleared when the next conversion starts. `libraw-wasm` loses the text of C++ exceptions in its own worker, so libraw's reason is not available; the decoder throws its own error instead. Technical messages go to the console only.
- **Input-only registration:** `dng` is added to the input-format list, the MIME map, and the extensions map; it is never added to the output-format list. The file picker accept list and the formats line derive from these maps and auto-wire.
- **MIME value:** `image/x-adobe-dng`; the extension fallback covers `application/octet-stream` reports.
- **EXIF:** DNG EXIF reuses the existing TIFF IFD parsing (`TiffReader`/`patchExif`); the parser sets orientation to 1 after applying it. No new UI toggles. The user flip control must NOT be used for orientation on the DNG path.
- **Preview exclusion:** `dng` is excluded from the preview format union, like tiff and heic — no thumbnail.
- **Decode size policy:** full-res always. No half-size threshold, no app-level size limits. Allocation failure fails loudly.
- **Bit depth:** 16-bit input is downsampled to 8-bit RGBA for `ImageData`, same as the tiff path.
- **Decoder registry:** the DNG entry in the input-format decoder registry (keyed by MIME) carries lazy `loadDecoder` and `loadExifExtractor` callbacks.
- **Build config:** `libraw-wasm` joins the es-build exclusion list (its emscripten worker fetches `libraw.wasm` relative to the worker URL at runtime), joins the wasm-vendor manual-chunks guard alongside `libheif-js`, and the stale decoders-path guard in the Vite config is corrected while touching it.
- **Deployment:** the app is served under a sub-path base; the wasm fetch URL must resolve relative to the worker URL so production builds work.

## Testing Decisions

- A good test verifies external behavior only (bytes in → metadata/pixels out), never implementation details.
- **Seam decision (confirmed):** reuse the existing EXIF-parser seam only. DNG EXIF goes through the same TIFF IFD parser already covered by the existing parser tests, so no new automated test code is required for it.
- The DNG decode pipeline (libraw-wasm in the worker) gets no automated seam; it is verified manually in the browser: full-res decode, 16-bit input, orientation handling, EXIF extraction, the error mark on the card of a corrupt file, and allocation failure on a huge file.
- Prior art for test style: the existing EXIF parser tests in the conversion exif module (vitest, byte-array fixtures).
- Build verification: the production build must emit the worker chunk and `libraw.wasm` under the deployed base path.

## Out of Scope

- DNG output/encoding (no DNG writer exists in-browser; libraw is decode-only).
- DNG thumbnail/preview generation.
- Half-size decode options, highlight recovery UI, or any new user-facing toggles for DNG.
- Multi-IFD / sub-file decoding (only the first IFD is decoded).
- Committing DNG fixture files to the repo.
- Automated decoder-level tests for any format (none exist today).

## Further Notes

- `libraw-wasm` v1.6.0: npm package by ybouane, ISC license. ESM entry; API shape: `new LibRaw()` → `open(fileBytes)` → `imageData()`. It spawns its own Web Worker; default initial memory 256 MB. `LibRawSettings` (halfSize, outputBps, userFlip, highlight) exists; only `useCameraWb: true` is set (libraw's default ignores the camera's white balance and tints the image), the rest is deliberately unused per the decisions above.
- The issue-tracker/triage-label vocabulary for this project was not provided, so per the user's explicit request this spec lives as a file in the `spec/` folder rather than being published to a tracker. Run `/setup-matt-pocock-skills` if tracker publishing with a `ready-for-agent` label is wanted later.
