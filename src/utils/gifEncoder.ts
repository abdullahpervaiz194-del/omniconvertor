/**
 * Browser-Native Animated GIF89a Encoder
 * Spec-compliant GIF89a LZW compressor with Median-Cut 256-color quantization
 * and O(1) 5-5-5 RGB lookup caching for fast, artifact-free video-to-GIF export.
 */

export interface GifFrame {
  data: Uint8ClampedArray; // RGBA
  width: number;
  height: number;
  delayMs: number;
}

const HASH_SIZE = 5003; // Prime > 4096 for fast open-addressing LZW dictionary

export class GifEncoder {
  private width: number;
  private height: number;
  private chunks: Uint8Array[] = [];
  private currentChunk: Uint8Array;
  private chunkPos: number = 0;
  private repeat: number = 0; // 0 = loop forever

  // Reusable LZW hash tables (zero per-frame allocations)
  private hashKeys = new Int32Array(HASH_SIZE);
  private hashCodes = new Int32Array(HASH_SIZE);

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.currentChunk = new Uint8Array(65536);
    this.writeHeader();
  }

  private writeHeader() {
    // GIF89a signature
    this.writeBytes([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    // Logical Screen Descriptor
    this.writeShort(this.width);
    this.writeShort(this.height);
    // Packed: no global color table (0), color resolution 7 (8-bit), sort 0, size 0 -> 0x70
    this.writeByte(0x70);
    this.writeByte(0); // Background color index
    this.writeByte(0); // Pixel aspect ratio

    // Netscape 2.0 Application Extension (infinite loop)
    this.writeBytes([
      0x21, 0xFF, 0x0B,
      0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30,
      0x03, 0x01,
      this.repeat & 0xFF, (this.repeat >> 8) & 0xFF,
      0x00
    ]);
  }

  public addFrame(frame: GifFrame) {
    const { data, width, height, delayMs } = frame;

    // 1. Build 256-color palette via median-cut + O(1) RGB555 cached mapping
    const { palette, indexedPixels } = quantizeFrame(data, width, height);

    // 2. Graphic Control Extension (delay in 1/100s, min 2 = 20ms so browsers don't throttle to 100ms)
    const delay = Math.max(2, Math.round(delayMs / 10));
    this.writeBytes([
      0x21, 0xF9, 0x04,
      0x04, // Disposal method 1: do not dispose (full opaque frame overwrite, zero flicker)
      delay & 0xFF, (delay >> 8) & 0xFF,
      0x00, // Transparent color index (unused)
      0x00
    ]);

    // 3. Image Descriptor
    this.writeByte(0x2C);
    this.writeShort(0); // Left
    this.writeShort(0); // Top
    this.writeShort(width);
    this.writeShort(height);
    // Packed: Local Color Table Flag = 1, Interlace = 0, Sort = 0, Size = 7 (2^(7+1) = 256 entries)
    this.writeByte(0x87);

    // 4. Local Color Table (256 * 3 bytes)
    for (let i = 0; i < 256; i++) {
      if (i < palette.length) {
        this.writeByte(palette[i][0]);
        this.writeByte(palette[i][1]);
        this.writeByte(palette[i][2]);
      } else {
        this.writeByte(0);
        this.writeByte(0);
        this.writeByte(0);
      }
    }

    // 5. Spec-compliant GIF89a LZW image data
    this.compressLzw(indexedPixels, 8);
  }

  public finish(): Blob {
    this.writeByte(0x3B); // GIF Trailer
    if (this.chunkPos > 0) {
      this.chunks.push(this.currentChunk.subarray(0, this.chunkPos));
    }
    return new Blob(this.chunks, { type: 'image/gif' });
  }

  private ensureSpace(needed: number) {
    if (this.chunkPos + needed > this.currentChunk.length) {
      this.chunks.push(this.currentChunk.subarray(0, this.chunkPos));
      this.currentChunk = new Uint8Array(Math.max(65536, needed));
      this.chunkPos = 0;
    }
  }

  private writeByte(b: number) {
    this.ensureSpace(1);
    this.currentChunk[this.chunkPos++] = b & 0xFF;
  }

  private writeShort(s: number) {
    this.ensureSpace(2);
    this.currentChunk[this.chunkPos++] = s & 0xFF;
    this.currentChunk[this.chunkPos++] = (s >> 8) & 0xFF;
  }

  private writeBytes(bytes: number[] | Uint8Array, length: number = bytes.length) {
    this.ensureSpace(length);
    for (let i = 0; i < length; i++) {
      this.currentChunk[this.chunkPos++] = bytes[i] & 0xFF;
    }
  }

  private compressLzw(pixels: Uint8Array, colorDepth: number) {
    const initCodeSize = Math.max(2, colorDepth);
    this.writeByte(initCodeSize);

    const clearCode = 1 << initCodeSize; // 256
    const eofCode = clearCode + 1;       // 257
    let nextCode = eofCode + 1;          // 258
    let codeSize = initCodeSize + 1;     // 9
    let maxCode = 1 << codeSize;         // 512

    const keys = this.hashKeys;
    const codes = this.hashCodes;

    const resetTable = () => {
      keys.fill(-1);
      nextCode = eofCode + 1;
      codeSize = initCodeSize + 1;
      maxCode = 1 << codeSize;
    };

    resetTable();

    let curBits = 0;
    let curVal = 0;
    const packet = new Uint8Array(255);
    let packetLen = 0;

    const flushPacket = () => {
      if (packetLen > 0) {
        this.writeByte(packetLen);
        this.writeBytes(packet, packetLen);
        packetLen = 0;
      }
    };

    const emitBits = (code: number) => {
      curVal |= code << curBits;
      curBits += codeSize;
      while (curBits >= 8) {
        packet[packetLen++] = curVal & 0xFF;
        curVal >>>= 8;
        curBits -= 8;
        if (packetLen === 255) {
          flushPacket();
        }
      }
    };

    // Always start stream with Clear Code
    emitBits(clearCode);

    if (pixels.length > 0) {
      let prefix = pixels[0];

      for (let i = 1; i < pixels.length; i++) {
        const k = pixels[i];
        const key = (prefix << 8) | k;

        // Probe open-addressing hash table
        let slot = ((prefix << 4) ^ k) % HASH_SIZE;
        if (slot < 0) slot += HASH_SIZE;
        const step = slot === 0 ? 1 : HASH_SIZE - slot;

        let found = -1;
        while (true) {
          const existingKey = keys[slot];
          if (existingKey === key) {
            found = codes[slot];
            break;
          }
          if (existingKey === -1) {
            break;
          }
          slot -= step;
          if (slot < 0) slot += HASH_SIZE;
        }

        if (found !== -1) {
          prefix = found;
        } else {
          // Emit code for current prefix using current codeSize
          emitBits(prefix);

          if (nextCode < 4096) {
            // GIF89a spec: bump codeSize AFTER emitting the code that makes decoder reach maxCode
            if (nextCode === maxCode && codeSize < 12) {
              codeSize++;
              maxCode = 1 << codeSize;
            }
            keys[slot] = key;
            codes[slot] = nextCode++;
          } else {
            // Dictionary full (4096 entries max for 12-bit GIF LZW): emit Clear Code and reset
            emitBits(clearCode);
            resetTable();
          }

          prefix = k;
        }
      }

      emitBits(prefix);
    }

    emitBits(eofCode);

    if (curBits > 0) {
      packet[packetLen++] = curVal & 0xFF;
    }
    flushPacket();
    this.writeByte(0x00); // Block terminator
  }
}

/**
 * Fast Median-Cut 256-color quantizer with O(1) RGB555 lookup cache.
 */
function quantizeFrame(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { palette: [number, number, number][]; indexedPixels: Uint8Array } {
  const pixelCount = width * height;

  // Build 15-bit RGB555 histogram (32,768 buckets) in a single fast pass
  const hist = new Uint32Array(32768);
  const sampleStride = pixelCount > 80000 ? 2 : 1;

  for (let p = 0; p < pixelCount; p += sampleStride) {
    const idx = p * 4;
    const a = data[idx + 3];
    const r = a === 255 ? data[idx] : (data[idx] * a) >> 8;
    const g = a === 255 ? data[idx + 1] : (data[idx + 1] * a) >> 8;
    const b = a === 255 ? data[idx + 2] : (data[idx + 2] * a) >> 8;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    hist[key]++;
  }

  // Collect occupied color buckets
  const colors: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (let key = 0; key < 32768; key++) {
    const count = hist[key];
    if (count > 0) {
      colors.push({
        r: ((key >> 10) & 31) * 8 + 4,
        g: ((key >> 5) & 31) * 8 + 4,
        b: (key & 31) * 8 + 4,
        count
      });
    }
  }

  if (colors.length === 0) {
    return {
      palette: [[0, 0, 0]],
      indexedPixels: new Uint8Array(pixelCount)
    };
  }

  // Median-cut splitting up to 256 boxes
  interface ColorBox {
    items: typeof colors;
    totalCount: number;
    rMin: number; rMax: number;
    gMin: number; gMax: number;
    bMin: number; bMax: number;
  }

  const makeBox = (items: typeof colors): ColorBox => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, totalCount = 0;
    for (let i = 0; i < items.length; i++) {
      const c = items[i];
      if (c.r < rMin) rMin = c.r;
      if (c.r > rMax) rMax = c.r;
      if (c.g < gMin) gMin = c.g;
      if (c.g > gMax) gMax = c.g;
      if (c.b < bMin) bMin = c.b;
      if (c.b > bMax) bMax = c.b;
      totalCount += c.count;
    }
    return { items, totalCount, rMin, rMax, gMin, gMax, bMin, bMax };
  };

  let palette: [number, number, number][];

  if (colors.length <= 256) {
    palette = colors.map((c) => [c.r, c.g, c.b]);
  } else {
    const boxes: ColorBox[] = [makeBox(colors)];

    while (boxes.length < 256) {
      // Pick splittable box with largest color range * log(count)
      let bestIdx = -1;
      let bestScore = -1;
      for (let i = 0; i < boxes.length; i++) {
        const box = boxes[i];
        if (box.items.length < 2) continue;
        const maxRange = Math.max(box.rMax - box.rMin, box.gMax - box.gMin, box.bMax - box.bMin);
        if (maxRange === 0) continue;
        const score = maxRange * Math.log2(box.totalCount + 1);
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }

      if (bestIdx === -1) break;

      const box = boxes[bestIdx];
      const rRange = box.rMax - box.rMin;
      const gRange = box.gMax - box.gMin;
      const bRange = box.bMax - box.bMin;

      if (rRange >= gRange && rRange >= bRange) {
        box.items.sort((a, b) => a.r - b.r);
      } else if (gRange >= rRange && gRange >= bRange) {
        box.items.sort((a, b) => a.g - b.g);
      } else {
        box.items.sort((a, b) => a.b - b.b);
      }

      // Split near weighted median
      const half = box.totalCount / 2;
      let acc = 0;
      let splitAt = 1;
      for (let i = 0; i < box.items.length - 1; i++) {
        acc += box.items[i].count;
        if (acc >= half) {
          splitAt = Math.max(1, i + 1);
          break;
        }
      }

      const left = box.items.slice(0, splitAt);
      const right = box.items.slice(splitAt);
      boxes.splice(bestIdx, 1, makeBox(left), makeBox(right));
    }

    palette = boxes.map((box) => {
      let rSum = 0, gSum = 0, bSum = 0, total = 0;
      for (let i = 0; i < box.items.length; i++) {
        const c = box.items[i];
        rSum += c.r * c.count;
        gSum += c.g * c.count;
        bSum += c.b * c.count;
        total += c.count;
      }
      return [
        Math.min(255, Math.round(rSum / total)),
        Math.min(255, Math.round(gSum / total)),
        Math.min(255, Math.round(bSum / total))
      ] as [number, number, number];
    });
  }

  // O(1) RGB555 cache for mapping all pixels to nearest palette index
  const cache = new Int16Array(32768);
  cache.fill(-1);
  const indexedPixels = new Uint8Array(pixelCount);
  const palLen = palette.length;

  for (let p = 0; p < pixelCount; p++) {
    const idx = p * 4;
    const a = data[idx + 3];
    const r = a === 255 ? data[idx] : (data[idx] * a) >> 8;
    const g = a === 255 ? data[idx + 1] : (data[idx + 1] * a) >> 8;
    const b = a === 255 ? data[idx + 2] : (data[idx + 2] * a) >> 8;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

    let mapped = cache[key];
    if (mapped === -1) {
      let minDist = Infinity;
      let best = 0;
      for (let c = 0; c < palLen; c++) {
        const dr = r - palette[c][0];
        const dg = g - palette[c][1];
        const db = b - palette[c][2];
        const dist = dr * dr + dg * dg + db * db;
        if (dist < minDist) {
          minDist = dist;
          best = c;
          if (dist === 0) break;
        }
      }
      mapped = best;
      cache[key] = mapped;
    }
    indexedPixels[p] = mapped;
  }

  return { palette, indexedPixels };
}
