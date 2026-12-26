import { describe, expect, it } from 'vitest';

import { extractFromDNG } from './dng';
import { patchExif } from './tiff';
import { TAG, buildTiff, readIfd0Short, readTag, type ByteOrder } from './testing/builders';

const SUB_IFDS = 0x014a;
const DNG_VERSION = 0xc612;
const MAKER_NOTE = 0x927c;
const ISO = 0x8827;

const ORDERS: ByteOrder[] = ['II', 'MM'];

const LATITUDE: [number, number][] = [
  [55, 1],
  [45, 1],
  [2112, 100],
];

// Raw data after the metadata makes the file larger than any EXIF block may be
const buildDNG = (byteOrder: ByteOrder) =>
  buildTiff({
    byteOrder,
    ifd0: [
      { tag: TAG.Make, type: 'ASCII', value: 'Ricoh' },
      { tag: TAG.Orientation, type: 'SHORT', value: 6 },
      { tag: SUB_IFDS, type: 'LONG', value: 12345 },
      { tag: DNG_VERSION, type: 'LONG', value: 1 },
    ],
    exif: [
      { tag: TAG.DateTimeOriginal, type: 'ASCII', value: '2024:05:17 14:03:22' },
      { tag: MAKER_NOTE, type: 'ASCII', value: 'x'.repeat(70000) },
      { tag: TAG.PixelXDimension, type: 'LONG', value: 4288 },
    ],
    gps: [
      { tag: TAG.GPSLatitudeRef, type: 'ASCII', value: 'N' },
      { tag: TAG.GPSLatitude, type: 'RATIONAL', value: LATITUDE },
    ],
    trailing: new Uint8Array(200000).fill(0xab),
  });

describe('extractFromDNG', () => {
  it.each(ORDERS)(
    'keeps only photo metadata, dropping raw data and MakerNote (%s)',
    (byteOrder) => {
      expect(extractFromDNG(buildDNG(byteOrder))).toEqual(
        buildTiff({
          byteOrder,
          ifd0: [
            { tag: TAG.Make, type: 'ASCII', value: 'Ricoh' },
            { tag: TAG.Orientation, type: 'SHORT', value: 6 },
          ],
          exif: [
            { tag: TAG.DateTimeOriginal, type: 'ASCII', value: '2024:05:17 14:03:22' },
            { tag: TAG.PixelXDimension, type: 'LONG', value: 4288 },
          ],
          gps: [
            { tag: TAG.GPSLatitudeRef, type: 'ASCII', value: 'N' },
            { tag: TAG.GPSLatitude, type: 'RATIONAL', value: LATITUDE },
          ],
        }),
      );
    },
  );

  it.each(ORDERS)('gives EXIF that patchExif can fix (%s)', (byteOrder) => {
    const patched = patchExif(extractFromDNG(buildDNG(byteOrder))!, { width: 1200, height: 1600 });

    expect(readIfd0Short(patched, TAG.Orientation)).toBe(1);
    expect(readTag(patched, 'exif', TAG.PixelXDimension)?.value).toBe(1200);
  });

  it.each(ORDERS)('moves shooting parameters from IFD0 to Exif IFD (%s)', (byteOrder) => {
    const dng = buildTiff({
      byteOrder,
      ifd0: [
        { tag: TAG.Make, type: 'ASCII', value: 'Xiaomi' },
        { tag: ISO, type: 'SHORT', value: 100 },
      ],
    });
    const tiff = extractFromDNG(dng)!;

    expect(readTag(tiff, 'exif', ISO)).toEqual({ type: 'SHORT', value: 100 });
    expect(readTag(tiff, 'ifd0', ISO)).toBeUndefined();
  });

  it('prefers Exif IFD when a parameter is in both places', () => {
    const dng = buildTiff({
      byteOrder: 'II',
      ifd0: [{ tag: ISO, type: 'SHORT', value: 100 }],
      exif: [{ tag: ISO, type: 'SHORT', value: 200 }],
    });

    expect(extractFromDNG(dng)).toEqual(
      buildTiff({
        byteOrder: 'II',
        ifd0: [],
        exif: [{ tag: ISO, type: 'SHORT', value: 200 }],
      }),
    );
  });

  it('returns null when there is no photo metadata', () => {
    const dng = buildTiff({
      byteOrder: 'II',
      ifd0: [{ tag: DNG_VERSION, type: 'LONG', value: 1 }],
    });

    expect(extractFromDNG(dng)).toBeNull();
  });

  it('throws on a truncated file', () => {
    expect(() => extractFromDNG(buildDNG('II').subarray(0, 40))).toThrow();
  });
});
