import type { ConvertTask, Frame } from '../types';

export default async function* decodeDNG({ blobURL }: ConvertTask): AsyncGenerator<Frame> {
  const { default: LibRaw } = await import('libraw-wasm');

  const file = await fetch(blobURL);
  const bytes = new Uint8Array(await file.arrayBuffer());

  const raw = new LibRaw();
  let image;

  try {
    // libraw's default is a fixed daylight balance, which tints shots in other light
    await raw.open(bytes, { useCameraWb: true });
    image = await raw.imageData();
  } finally {
    // Terminates libraw's own worker together with its wasm memory
    raw.dispose();
  }

  // C++ exceptions reach libraw-wasm's worker without a message, and it then resolves
  // with undefined instead of rejecting. Errors that do have a message reject above
  if (!image) throw new Error('No image data returned by libraw');

  const { width, height, colors, data } = image;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.createImageData(width, height);
  const rgba = imageData.data;

  // By default libraw scales any source bit depth to 8 bits per sample itself.
  // Monochrome sensors give a single channel, the rest give RGB
  const green = colors >= 3 ? 1 : 0;
  const blue = colors >= 3 ? 2 : 0;

  for (let src = 0, dst = 0; dst < rgba.length; src += colors, dst += 4) {
    rgba[dst] = data[src];
    rgba[dst + 1] = data[src + green];
    rgba[dst + 2] = data[src + blue];
    rgba[dst + 3] = 255;
  }

  ctx.putImageData(imageData, 0, 0);

  yield canvas;
}
