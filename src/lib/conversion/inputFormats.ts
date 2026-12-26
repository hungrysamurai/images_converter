import { MIME, type MIMEType } from '@/types/formats';
import type { ConvertTask, Decoder } from './types';

// Source file bytes → raw EXIF (TIFF structure) or null when the file has none
export type ExifExtractor = (bytes: Uint8Array) => Uint8Array | null;

export type InputFormatEntry = {
  loadDecoder: () => Promise<Decoder>;
  // Presence marks the format as a possible EXIF source
  loadExifExtractor?: () => Promise<ExifExtractor>;
  // Runs in main thread before the task is sent, result goes to task.bitmap
  prepare?: (task: ConvertTask) => Promise<ImageBitmap>;
  // Decoder already yields frames in target size, pipeline must not resize them
  selfResizing?: boolean;
};

// All imports must stay lazy: the registry is part of the worker bundle
// Browser-native decoding via createImageBitmap
const loadNativeDecoder = () => import('./decoders/native').then((m) => m.default);
// HEIC and AVIF share the HEIF container
const loadISOBMFFExtractor = () => import('./exif/isobmff').then((m) => m.extractFromISOBMFF);

export const INPUT_FORMATS_REGISTRY: Record<MIMEType, InputFormatEntry> = {
  [MIME.jpeg]: {
    loadDecoder: loadNativeDecoder,
    loadExifExtractor: () => import('./exif/jpeg').then((m) => m.extractFromJPEG),
  },
  [MIME.png]: {
    loadDecoder: loadNativeDecoder,
    loadExifExtractor: () => import('./exif/png').then((m) => m.extractFromPNG),
  },
  [MIME.webp]: {
    loadDecoder: loadNativeDecoder,
    loadExifExtractor: () => import('./exif/webp').then((m) => m.extractFromWebP),
  },
  // Animated AVIF yields its first frame only
  [MIME.avif]: { loadDecoder: loadNativeDecoder, loadExifExtractor: loadISOBMFFExtractor },
  [MIME.bmp]: { loadDecoder: () => import('./decoders/bmp').then((m) => m.default) },
  [MIME.heic]: {
    loadDecoder: () => import('./decoders/heic').then((m) => m.default),
    loadExifExtractor: loadISOBMFFExtractor,
  },
  [MIME.tiff]: { loadDecoder: () => import('./decoders/tiff').then((m) => m.default) },
  [MIME.gif]: { loadDecoder: () => import('./decoders/gif').then((m) => m.default) },
  [MIME.pdf]: { loadDecoder: () => import('./decoders/pdf').then((m) => m.default) },
  // SVG is rasterized via DOM straight into target size
  [MIME.svg]: {
    loadDecoder: () => import('./decoders/svg').then((m) => m.default),
    prepare: ({ blobURL, target }) =>
      import('./prepare/SVGToBitmap').then((m) => m.default(blobURL, target)),
    selfResizing: true,
  },
  // Libraw rotates pixels itself, by the same Orientation tag that patchExif then resets
  [MIME.dng]: {
    loadDecoder: () => import('./decoders/dng').then((m) => m.default),
    loadExifExtractor: () => import('./exif/dng').then((m) => m.extractFromDNG),
  },
};

export const getInputFormatEntry = (type: MIMEType): InputFormatEntry | undefined =>
  INPUT_FORMATS_REGISTRY[type];
