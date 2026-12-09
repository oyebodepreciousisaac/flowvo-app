/**
 * Zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, ECC Level L, Versions 1–9).
 * Safely encodes payment URLs up to 230 UTF-8 bytes completely offline (no third-party QR URLs).
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  maxBytes: number;
  alignments: number[];
}

const QR_VERSIONS_L: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, maxBytes: 17, alignments: [] },
  { version: 2, size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, maxBytes: 32, alignments: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, maxBytes: 53, alignments: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, maxBytes: 78, alignments: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, maxBytes: 106, alignments: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, maxBytes: 134, alignments: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, ecPerBlock: 20, blocks: 2, maxBytes: 154, alignments: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 194, ecPerBlock: 24, blocks: 2, maxBytes: 192, alignments: [6, 24, 42] },
  { version: 9, size: 53, dataCodewords: 232, ecPerBlock: 30, blocks: 2, maxBytes: 230, alignments: [6, 26, 46] },
];

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const factor = [1, GF_EXP[i]];
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= gfMul(poly[j], factor[0]);
      next[j + 1] ^= gfMul(poly[j], factor[1]);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: number[], ecLength: number): number[] {
  const gen = buildRsGenerator(ecLength);
  const buffer = [...data, ...new Array<number>(ecLength).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const coef = buffer[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buffer[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return buffer.slice(data.length);
}

function bitLength(n: number): number {
  let len = 0;
  let v = n;
  while (v > 0) {
    len += 1;
    v >>>= 1;
  }
  return len;
}

function computeFormatBits(maskId: number): number {
  // ECC Level L = 0b01
  const data = (0b01 << 3) | (maskId & 0b111);
  let rem = data << 10;
  while (bitLength(rem) >= 11) {
    rem ^= 0x537 << (bitLength(rem) - 11);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  while (bitLength(rem) >= 13) {
    rem ^= 0x1f25 << (bitLength(rem) - 13);
  }
  return (version << 12) | rem;
}

function createBitStream(bytes: Uint8Array, dataCodewords: number): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit char count (valid for versions 1..9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = dataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx += 1;
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) {
      val = (val << 1) | bits[i + j];
    }
    codewords.push(val);
  }
  return codewords;
}

function placeFinder(grid: (number | null)[][], reserved: boolean[][], row: number, col: number) {
  const size = grid.length;
  for (let dy = -1; dy <= 7; dy += 1) {
    for (let dx = -1; dx <= 7; dx += 1) {
      const r = row + dy;
      const c = col + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      const onOuterBorder = dy === 0 || dy === 6 || dx === 0 || dx === 6;
      const inInnerCore = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
      grid[r][c] = inOuter && (onOuterBorder || inInnerCore) ? 1 : 0;
      reserved[r][c] = true;
    }
  }
}

function placeAlignment(grid: (number | null)[][], reserved: boolean[][], centerR: number, centerC: number) {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const r = centerR + dy;
      const c = centerC + dx;
      if (reserved[r][c]) return;
    }
  }
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const r = centerR + dy;
      const c = centerC + dx;
      const dark = Math.max(Math.abs(dy), Math.abs(dx)) !== 1;
      grid[r][c] = dark ? 1 : 0;
      reserved[r][c] = true;
    }
  }
}

function applyFormatAndVersion(grid: number[][], version: number, maskId: number) {
  const size = grid.length;
  const format = computeFormatBits(maskId);

  // Format bits (b0 LSB -> b14 MSB) placed per ISO/IEC 18004 Fig. 19
  for (let i = 0; i < 15; i += 1) {
    const bit = (format >>> i) & 1;
    // Strip 1: top-left (b0 at (0,8) around corner to b14 at (8,0))
    if (i < 6) {
      grid[i][8] = bit;
    } else if (i === 6) {
      grid[7][8] = bit;
    } else if (i === 7) {
      grid[8][8] = bit;
    } else if (i === 8) {
      grid[8][7] = bit;
    } else {
      grid[8][14 - i] = bit;
    }

    // Strip 2: top-right (b0..b7) & bottom-left (b8..b14)
    if (i < 8) {
      grid[8][size - 1 - i] = bit;
    } else {
      grid[size - 15 + i][8] = bit;
    }
  }

  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = (vBits >>> i) & 1;
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      grid[r][c] = bit;
      grid[c][r] = bit;
    }
  }
}

function evaluatePenalty(grid: number[][]): number {
  const n = grid.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row/col
  for (let r = 0; r < n; r += 1) {
    let runColor = grid[r][0];
    let runLen = 1;
    for (let c = 1; c < n; c += 1) {
      if (grid[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }
  for (let c = 0; c < n; c += 1) {
    let runColor = grid[0][c];
    let runLen = 1;
    for (let r = 1; r < n; r += 1) {
      if (grid[r][c] === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = grid[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 same-color blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  return penalty;
}

function maskCondition(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

export function generateQrMatrix(text: string): number[][] | null {
  if (!text) return null;
  const bytes = new TextEncoder().encode(text);
  const spec = QR_VERSIONS_L.find((v) => bytes.length <= v.maxBytes);
  if (!spec) return null;

  const data = createBitStream(bytes, spec.dataCodewords);
  const blockDataLen = spec.dataCodewords / spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];

  for (let b = 0; b < spec.blocks; b += 1) {
    const slice = data.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(computeRsRemainder(slice, spec.ecPerBlock));
  }

  const finalCodewords: number[] = [];
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      finalCodewords.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      finalCodewords.push(ecBlocks[b][i]);
    }
  }

  const bitSequence: number[] = [];
  for (const cw of finalCodewords) {
    for (let bit = 7; bit >= 0; bit -= 1) {
      bitSequence.push((cw >>> bit) & 1);
    }
  }

  const size = spec.size;
  const base: (number | null)[][] = Array.from({ length: size }, () =>
    Array<number | null>(size).fill(null)
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  // Finder patterns + separators
  placeFinder(base, reserved, 0, 0);
  placeFinder(base, reserved, 0, size - 7);
  placeFinder(base, reserved, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0 ? 1 : 0;
    base[6][i] = dark;
    reserved[6][i] = true;
    base[i][6] = dark;
    reserved[i][6] = true;
  }

  // Dark module
  base[size - 8][8] = 1;
  reserved[size - 8][8] = true;

  // Format reserved areas
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Version info reserved areas
  if (spec.version >= 7) {
    for (let r = 0; r < 6; r += 1) {
      for (let c = size - 11; c < size - 8; c += 1) {
        reserved[r][c] = true;
        reserved[c][r] = true;
      }
    }
  }

  // Alignment patterns
  for (const r of spec.alignments) {
    for (const c of spec.alignments) {
      placeAlignment(base, reserved, r, c);
    }
  }

  // Place data bits in upward/downward zigzag
  let bitIndex = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (!reserved[r][c]) {
          base[r][c] = bitIndex < bitSequence.length ? bitSequence[bitIndex] : 0;
          bitIndex += 1;
        }
      }
    }
    upward = !upward;
  }

  let bestGrid: number[][] | null = null;
  let bestScore = Infinity;

  for (let maskId = 0; maskId < 8; maskId += 1) {
    const masked: number[][] = base.map((row, r) =>
      row.map((val, c) => {
        const v = val ?? 0;
        return !reserved[r][c] && maskCondition(maskId, r, c) ? v ^ 1 : v;
      })
    );
    applyFormatAndVersion(masked, spec.version, maskId);
    const score = evaluatePenalty(masked);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = masked;
    }
  }

  return bestGrid;
}

export function buildQrSvgData(text: string): { viewBoxSize: number; pathData: string } | null {
  const matrix = generateQrMatrix(text);
  if (!matrix) return null;

  const quiet = 2;
  const n = matrix.length;
  const viewBoxSize = n + quiet * 2;
  const segments: string[] = [];

  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c] === 1) {
        segments.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }

  return {
    viewBoxSize,
    pathData: segments.join(""),
  };
}
