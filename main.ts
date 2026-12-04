import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576;
const MAX_WIDTH = 1024;
const MAX_HEIGHT = 1024;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

type Dimensions = { width: number; height: number };

function requireImage(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

// PNG checksums cover each chunk's four-byte name and its payload.
function crc32(bytes: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readPngHeader(bytes: Buffer): Dimensions {
  requireImage(bytes.length >= 33, "PNG is missing its complete IHDR chunk.");
  requireImage(bytes.readUInt32BE(8) === 13 && bytes.toString("ascii", 12, 16) === "IHDR",
    "PNG must begin with a 13-byte IHDR chunk.");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  requireImage(width > 0 && height > 0, "PNG dimensions must be positive.");
  return { width, height };
}

function checkWholePng(bytes: Buffer): void {
  let offset = 8;
  let sawHeader = false;
  let sawPixels = false;
  let pixelsEnded = false;
  let sawPalette = false;
  let colorType = -1;

  while (offset < bytes.length) {
    requireImage(offset + 12 <= bytes.length, "PNG has an incomplete chunk header.");
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    requireImage(end <= bytes.length, "PNG has an incomplete chunk payload.");
    const kind = bytes.toString("ascii", offset + 4, offset + 8);
    requireImage(/^[A-Za-z]{4}$/.test(kind), "PNG contains an invalid chunk name.");
    requireImage(crc32(bytes.subarray(offset + 4, end - 4)) === bytes.readUInt32BE(end - 4),
      `PNG ${kind} checksum does not match.`);

    if (kind === "IHDR") {
      requireImage(!sawHeader && offset === 8 && length === 13, "PNG has an invalid IHDR order or size.");
      sawHeader = true;
      const depth = bytes[offset + 16];
      colorType = bytes[offset + 17];
      const allowedDepths: Record<number, number[]> = {
        0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16],
      };
      requireImage(allowedDepths[colorType]?.includes(depth), "PNG has an invalid color type or bit depth.");
      requireImage(bytes[offset + 18] === 0 && bytes[offset + 19] === 0 && bytes[offset + 20] <= 1,
        "PNG has unsupported compression, filtering, or interlacing fields.");
    } else if (kind === "PLTE") {
      requireImage(!sawPalette && !sawPixels && length > 0 && length <= 768 && length % 3 === 0,
        "PNG has an invalid palette.");
      sawPalette = true;
    } else if (kind === "IDAT") {
      requireImage(!pixelsEnded, "PNG image-data chunks must be consecutive.");
      requireImage(colorType !== 3 || sawPalette, "Indexed PNG is missing its palette.");
      if (length > 0) sawPixels = true;
    } else if (kind === "IEND") {
      requireImage(length === 0 && sawHeader && sawPixels, "PNG has no complete image data.");
      requireImage(end === bytes.length, "PNG contains bytes after IEND.");
      return;
    } else {
      requireImage(kind[0] === kind[0].toLowerCase(), `PNG contains unknown critical chunk ${kind}.`);
    }
    if (kind !== "IDAT" && sawPixels) pixelsEnded = true;
    offset = end;
  }
  throw new Error("PNG is incomplete: missing IEND.");
}

// Frame markers carry the JPEG dimensions. Scan payloads escape FF bytes as
// FF 00; restart markers remain inside the scan, and all other markers end it.
const FRAME_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function inspectJpeg(bytes: Buffer, onFrame: (size: Dimensions) => void): void {
  let offset = 2;
  let sawFrame = false;
  let sawScan = false;

  while (offset < bytes.length) {
    requireImage(bytes[offset] === 0xff, "JPEG marker prefix is missing.");
    while (offset < bytes.length && bytes[offset] === 0xff) offset++;
    requireImage(offset < bytes.length, "JPEG ends inside a marker.");
    const marker = bytes[offset++];

    if (marker === 0xd9) {
      requireImage(sawFrame && sawScan, "JPEG has no complete frame and scan.");
      requireImage(offset === bytes.length, "JPEG contains bytes after its end marker.");
      return;
    }
    if (marker === 0x01) continue; // The standalone TEM marker has no length.
    requireImage(marker !== 0x00 && marker !== 0xd8 && !(marker >= 0xd0 && marker <= 0xd7),
      "JPEG has an unexpected standalone marker.");
    requireImage(offset + 2 <= bytes.length, "JPEG segment length is incomplete.");
    const length = bytes.readUInt16BE(offset);
    const end = offset + length;
    requireImage(length >= 2 && end <= bytes.length, "JPEG segment is incomplete.");

    if (FRAME_MARKERS.has(marker)) {
      requireImage(length >= 8, "JPEG frame header is incomplete.");
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      const components = bytes[offset + 7];
      requireImage(width > 0 && height > 0 && components > 0 && length === 8 + 3 * components,
        "JPEG frame has invalid dimensions or components.");
      onFrame({ width, height });
      sawFrame = true;
    }

    offset = end;
    if (marker === 0xda) {
      requireImage(sawFrame && length >= 6, "JPEG scan has no frame or has an incomplete header.");
      requireImage(length === 6 + 2 * bytes[end - length + 2], "JPEG scan header has an invalid size.");
      const scanStart = offset;
      while (offset < bytes.length) {
        if (bytes[offset] !== 0xff) { offset++; continue; }
        const prefix = offset;
        while (offset < bytes.length && bytes[offset] === 0xff) offset++;
        requireImage(offset < bytes.length, "JPEG ends inside its scan data.");
        const next = bytes[offset];
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) { offset++; continue; }
        offset = prefix;
        break;
      }
      requireImage(offset > scanStart, "JPEG scan has no image data.");
      sawScan = true;
    }
  }
  throw new Error("JPEG is incomplete: missing end-of-image marker.");
}

function main(): void {
  const source = fileURLToPath(new URL("./entry.png", import.meta.url));
  const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const destination = join(outputDirectory, "entry.png");
  mkdirSync(outputDirectory, { recursive: true });
  // Deliver first, so an oversized or invalid submission is still handed in.
  if (resolve(source) !== resolve(destination)) copyFileSync(source, destination);
  const bytes = readFileSync(source);

  const failures: string[] = [];
  let size: Dimensions | undefined;
  if (bytes.length > MAX_BYTES) {
    failures.push(`File size exceeds ${MAX_BYTES} bytes: ${bytes.length} bytes.`);
  }
  try {
    if (bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
      size = readPngHeader(bytes);
      checkWholePng(bytes);
    } else if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      inspectJpeg(bytes, (frame) => { size = frame; });
    } else {
      throw new Error("File must be a whole PNG or JPEG; its signature is unrecognised.");
    }
  } catch (error) {
    failures.push(`Image format check failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (size && size.width > MAX_WIDTH) failures.push(`Width exceeds ${MAX_WIDTH} pixels: ${size.width} pixels.`);
  if (size && size.height > MAX_HEIGHT) failures.push(`Height exceeds ${MAX_HEIGHT} pixels: ${size.height} pixels.`);
  for (const failure of failures) console.error(failure);
  if (failures.length > 0) process.exitCode = 1;
}

try {
  main();
} catch (error) {
  console.error(`Hand-in failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
