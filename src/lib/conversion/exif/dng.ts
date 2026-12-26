import { TAG_EXIF_IFD, TAG_ORIENTATION, TiffReader } from './tiff';

const TAG_GPS_IFD = 0x8825;
// Vendor blob with offsets relative to the source file, unreadable once moved
const TAG_MAKER_NOTE = 0x927c;
const TAG_INTEROP_IFD = 0xa005;

// The rest of IFD0 describes the raw data: strips, color matrices, embedded profiles
const IFD0_TAGS = new Set([
  0x010e, // ImageDescription
  0x010f, // Make
  0x0110, // Model
  TAG_ORIENTATION,
  0x011a, // XResolution
  0x011b, // YResolution
  0x0128, // ResolutionUnit
  0x0131, // Software
  0x0132, // DateTime
  0x013b, // Artist
  0x8298, // Copyright
]);

// Shooting parameters that some cameras store in IFD0, as TIFF/EP allows. EXIF readers
// look for them in Exif IFD
const TIFF_EP_TAGS = new Set([
  0x829a, // ExposureTime
  0x829d, // FNumber
  0x8822, // ExposureProgram
  0x8827, // ISOSpeedRatings
  0x9003, // DateTimeOriginal
  0x9201, // ShutterSpeedValue
  0x9202, // ApertureValue
  0x9204, // ExposureBiasValue
  0x9205, // MaxApertureValue
  0x9207, // MeteringMode
  0x9208, // LightSource
  0x9209, // Flash
  0x920a, // FocalLength
]);

const TYPE_LONG = 4;

// Bytes per value, indexed by TIFF field type
const TYPE_SIZES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];

// `value` is kept in the source byte order
type Field = { tag: number; type: number; count: number; value: Uint8Array };

const readFields = (
  reader: TiffReader,
  ifdOffset: number,
  isWanted: (tag: number) => boolean,
): Field[] =>
  reader.ifdEntries(ifdOffset).flatMap((entry) => {
    const tag = reader.u16(entry);
    const type = reader.u16(entry + 2);
    const count = reader.u32(entry + 4);
    const size = (TYPE_SIZES[type] ?? 0) * count;

    if (!isWanted(tag) || size === 0) return [];

    const offset = size > 4 ? reader.u32(entry + 8) : entry + 8;

    return [{ tag, type, count, value: reader.slice(offset, size) }];
  });

const readSubIfd = (
  reader: TiffReader,
  ifd0: number,
  pointerTag: number,
  isWanted: (tag: number) => boolean,
): Field[] => {
  const pointer = reader.findEntry(ifd0, pointerTag);

  return pointer === undefined ? [] : readFields(reader, reader.subIfd(pointer), isWanted);
};

// Values longer than 4 bytes are stored out of line, at even offsets
const outOfLineSize = ({ value }: Field) =>
  value.length > 4 ? value.length + (value.length % 2) : 0;

const ifdSize = (fields: Field[]) =>
  2 + fields.length * 12 + 4 + fields.reduce((sum, field) => sum + outOfLineSize(field), 0);

const buildTiff = (le: boolean, ifd0: Field[], exif: Field[], gps: Field[]): Uint8Array => {
  const long = (value: number) => {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value, le);
    return bytes;
  };
  const pointer = (tag: number, offset: number): Field => ({
    tag,
    type: TYPE_LONG,
    count: 1,
    value: long(offset),
  });

  const headerSize = 8;
  const pointersCount = Number(exif.length > 0) + Number(gps.length > 0);
  const exifOffset = headerSize + ifdSize(ifd0) + pointersCount * 12;
  const gpsOffset = exifOffset + (exif.length > 0 ? ifdSize(exif) : 0);

  const root = [...ifd0];
  if (exif.length > 0) root.push(pointer(TAG_EXIF_IFD, exifOffset));
  if (gps.length > 0) root.push(pointer(TAG_GPS_IFD, gpsOffset));

  const bytes = new Uint8Array(gpsOffset + (gps.length > 0 ? ifdSize(gps) : 0));
  const view = new DataView(bytes.buffer);

  bytes.fill(le ? 0x49 : 0x4d, 0, 2);
  view.setUint16(2, 42, le);
  view.setUint32(4, headerSize, le);

  const writeIfd = (ifdOffset: number, fields: Field[]) => {
    view.setUint16(ifdOffset, fields.length, le);
    let dataOffset = ifdOffset + 2 + fields.length * 12 + 4;

    // Entries must be sorted by tag
    fields
      .toSorted((a, b) => a.tag - b.tag)
      .forEach((field, i) => {
        const entry = ifdOffset + 2 + i * 12;
        const isInline = field.value.length <= 4;

        view.setUint16(entry, field.tag, le);
        view.setUint16(entry + 2, field.type, le);
        view.setUint32(entry + 4, field.count, le);
        if (!isInline) view.setUint32(entry + 8, dataOffset, le);
        bytes.set(field.value, isInline ? entry + 8 : dataOffset);

        dataOffset += outOfLineSize(field);
      });
  };

  writeIfd(headerSize, root);
  if (exif.length > 0) writeIfd(exifOffset, exif);
  if (gps.length > 0) writeIfd(gpsOffset, gps);

  return bytes;
};

// DNG is a TIFF itself, so the whole file would pass for raw EXIF. Only the photo metadata
// is copied: the rest is megabytes of raw data that no output can hold
export const extractFromDNG = (bytes: Uint8Array): Uint8Array | null => {
  const reader = new TiffReader(bytes);
  const ifd0 = reader.u32(4);

  const root = readFields(reader, ifd0, (tag) => IFD0_TAGS.has(tag));
  const exif = readSubIfd(
    reader,
    ifd0,
    TAG_EXIF_IFD,
    (tag) => tag !== TAG_MAKER_NOTE && tag !== TAG_INTEROP_IFD,
  );
  const gps = readSubIfd(reader, ifd0, TAG_GPS_IFD, () => true);

  const known = new Set(exif.map(({ tag }) => tag));
  exif.push(...readFields(reader, ifd0, (tag) => TIFF_EP_TAGS.has(tag) && !known.has(tag)));

  if (root.length + exif.length + gps.length === 0) return null;

  return buildTiff(reader.le, root, exif, gps);
};
