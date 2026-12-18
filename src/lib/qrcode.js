/**
 * Encoder QR Code ISO/IEC 18004 murni JavaScript tanpa dependensi/CDN luar.
 * Mendukung mode Byte (UTF-8), versi 1..20, koreksi error M (otomatis turun ke L
 * bila tautan sangat panjang), Reed-Solomon GF(256), serta pemilihan mask optimal.
 */

const MIN_VERSION = 1;
const MAX_VERSION = 20;

// Tabel [eccCodewordsPerBlock, numBlocks] sesuai ISO/IEC 18004 Table 9 (indeks 1..20)
const ECC_TABLE = {
  M: [
    null,
    [10, 1], [16, 1], [26, 1], [18, 2], [24, 2],
    [16, 4], [18, 4], [22, 4], [22, 5], [26, 5],
    [30, 5], [22, 8], [22, 9], [24, 9], [24, 10],
    [28, 10], [28, 11], [26, 13], [26, 14], [26, 16],
  ],
  L: [
    null,
    [7, 1], [10, 1], [15, 1], [20, 1], [26, 1],
    [18, 2], [20, 2], [24, 2], [30, 2], [18, 4],
    [20, 4], [24, 4], [26, 4], [30, 4], [22, 6],
    [24, 6], [28, 6], [30, 6], [28, 7], [28, 8],
  ],
};

// Format bits untuk level ECC (L=01, M=00)
const ECC_FORMAT_BITS = { L: 1, M: 0 };

/**
 * Mengubah string UTF-8 menjadi larik byte.
 *
 * @param {string} text
 * @returns {Uint8Array}
 */
function toUtf8Bytes(text) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text);
  }
  const encoded = unescape(encodeURIComponent(text));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

/**
 * Menghitung jumlah bit mentah (data + ECC) yang tersedia pada versi tertentu.
 *
 * @param {number} version
 * @returns {number}
 */
function getNumRawDataModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) {
      result -= 36;
    }
  }
  return result;
}

/**
 * Menghitung kapasitas data codeword (byte) untuk versi dan level ECC tertentu.
 *
 * @param {number} version
 * @param {"M" | "L"} level
 * @returns {number}
 */
function getNumDataCodewords(version, level) {
  const [eccPerBlock, numBlocks] = ECC_TABLE[level][version];
  return Math.floor(getNumRawDataModules(version) / 8) - eccPerBlock * numBlocks;
}

/**
 * Mengembalikan koordinat posisi alignment pattern untuk versi 1..20.
 *
 * @param {number} version
 * @returns {number[]}
 */
function getAlignmentPatternPositions(version) {
  if (version === 1) {
    return [];
  }
  const numAlign = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
  const result = [6];
  for (let pos = version * 4 + 10; result.length < numAlign; pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

/**
 * Perkalian di medan hingga GF(256) dengan polinomial primitif 0x11D.
 */
function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

/**
 * Menghasilkan koefisien polinomial generator Reed-Solomon berderajat `degree`.
 */
function rsComputeDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) {
        result[j] ^= result[j + 1];
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/**
 * Menghitung sisa pembagian polinomial Reed-Solomon (ECC bytes).
 */
function rsComputeRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      result[j] ^= gfMultiply(divisor[j], factor);
    }
  }
  return result;
}

function appendBits(bitBuffer, value, length) {
  for (let i = length - 1; i >= 0; i--) {
    bitBuffer.push((value >>> i) & 1);
  }
}

/**
 * Memilih versi QR terkecil (1..20) dan level ECC (prioritas M, fallback L).
 */
function pickVersionAndLevel(byteLength) {
  for (const level of ["M", "L"]) {
    for (let version = MIN_VERSION; version <= MAX_VERSION; version++) {
      const ccBits = version <= 9 ? 8 : 16;
      const requiredBits = 4 + ccBits + byteLength * 8;
      const capacityBits = getNumDataCodewords(version, level) * 8;
      if (requiredBits <= capacityBits) {
        return { version, level };
      }
    }
  }
  throw new Error("Tautan terlalu panjang untuk dibuatkan kode QR.");
}

/**
 * Membangun aliran data codeword + ECC yang sudah di-interleave.
 */
function buildCodewords(bytes, version, level) {
  const dataCapacity = getNumDataCodewords(version, level);
  const dataCapacityBits = dataCapacity * 8;
  const ccBits = version <= 9 ? 8 : 16;

  const bits = [];
  // Mode Byte = 0100
  appendBits(bits, 0b0100, 4);
  appendBits(bits, bytes.length, ccBits);
  for (let i = 0; i < bytes.length; i++) {
    appendBits(bits, bytes[i], 8);
  }

  // Terminator (maks 4 bit nol)
  appendBits(bits, 0, Math.min(4, dataCapacityBits - bits.length));
  // Pad ke batas byte
  appendBits(bits, 0, (8 - (bits.length % 8)) % 8);

  // Pad byte bergantian 0xEC dan 0x11
  for (let padByte = 0xec; bits.length < dataCapacityBits; padByte ^= 0xec ^ 0x11) {
    appendBits(bits, padByte, 8);
  }

  const dataCodewords = new Uint8Array(dataCapacity);
  for (let i = 0; i < bits.length; i++) {
    dataCodewords[i >>> 3] |= bits[i] << (7 - (i & 7));
  }

  // Split ke blok Reed-Solomon dan interleave
  const [eccPerBlock, numBlocks] = ECC_TABLE[level][version];
  const totalCodewords = Math.floor(getNumRawDataModules(version) / 8);
  const numLongBlocks = totalCodewords % numBlocks;
  const numShortBlocks = numBlocks - numLongBlocks;
  const shortBlockLen = Math.floor(totalCodewords / numBlocks);
  const shortDataLen = shortBlockLen - eccPerBlock;

  const divisor = rsComputeDivisor(eccPerBlock);
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const dataLen = shortDataLen + (i < numShortBlocks ? 0 : 1);
    const dat = dataCodewords.subarray(offset, offset + dataLen);
    offset += dataLen;
    const ecc = rsComputeRemainder(dat, divisor);
    blocks.push({ dat, ecc });
  }

  const result = new Uint8Array(totalCodewords);
  let idx = 0;
  const maxDataLen = shortDataLen + (numLongBlocks > 0 ? 1 : 0);
  for (let i = 0; i < maxDataLen; i++) {
    for (let j = 0; j < numBlocks; j++) {
      if (i < blocks[j].dat.length) {
        result[idx++] = blocks[j].dat[i];
      }
    }
  }
  for (let i = 0; i < eccPerBlock; i++) {
    for (let j = 0; j < numBlocks; j++) {
      result[idx++] = blocks[j].ecc[i];
    }
  }
  return result;
}

function createMatrix(size) {
  return Array.from({ length: size }, () => new Uint8Array(size));
}

function setFunctionModule(modules, isFunction, x, y, dark) {
  modules[y][x] = dark ? 1 : 0;
  isFunction[y][x] = 1;
}

function drawFinderPattern(modules, isFunction, cx, cy, size) {
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      const xx = cx + dx;
      const yy = cy + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
        setFunctionModule(modules, isFunction, xx, yy, dist !== 2 && dist !== 4);
      }
    }
  }
}

function drawAlignmentPattern(modules, isFunction, cx, cy) {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      setFunctionModule(
        modules,
        isFunction,
        cx + dx,
        cy + dy,
        Math.max(Math.abs(dx), Math.abs(dy)) !== 1
      );
    }
  }
}

function drawFormatBits(modules, isFunction, size, level, mask) {
  const data = (ECC_FORMAT_BITS[level] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) {
    setFunctionModule(modules, isFunction, 8, i, ((bits >>> i) & 1) !== 0);
  }
  setFunctionModule(modules, isFunction, 8, 7, ((bits >>> 6) & 1) !== 0);
  setFunctionModule(modules, isFunction, 8, 8, ((bits >>> 7) & 1) !== 0);
  setFunctionModule(modules, isFunction, 7, 8, ((bits >>> 8) & 1) !== 0);
  for (let i = 9; i < 15; i++) {
    setFunctionModule(modules, isFunction, 14 - i, 8, ((bits >>> i) & 1) !== 0);
  }

  for (let i = 0; i < 8; i++) {
    setFunctionModule(modules, isFunction, size - 1 - i, 8, ((bits >>> i) & 1) !== 0);
  }
  for (let i = 8; i < 15; i++) {
    setFunctionModule(modules, isFunction, 8, size - 15 + i, ((bits >>> i) & 1) !== 0);
  }
  // Dark module tetap
  setFunctionModule(modules, isFunction, 8, size - 8, true);
}

function drawVersionBits(modules, isFunction, size, version) {
  if (version < 7) {
    return;
  }
  let rem = version;
  for (let i = 0; i < 12; i++) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  const bits = (version << 12) | rem;
  for (let i = 0; i < 18; i++) {
    const dark = ((bits >>> i) & 1) !== 0;
    const a = size - 11 + (i % 3);
    const b = Math.floor(i / 3);
    setFunctionModule(modules, isFunction, a, b, dark);
    setFunctionModule(modules, isFunction, b, a, dark);
  }
}

function drawFunctionPatterns(modules, isFunction, size, version, level) {
  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFunctionModule(modules, isFunction, 6, i, i % 2 === 0);
    setFunctionModule(modules, isFunction, i, 6, i % 2 === 0);
  }

  // 3 Finder patterns
  drawFinderPattern(modules, isFunction, 3, 3, size);
  drawFinderPattern(modules, isFunction, size - 4, 3, size);
  drawFinderPattern(modules, isFunction, 3, size - 4, size);

  // Alignment patterns
  const alignPos = getAlignmentPatternPositions(version);
  for (let i = 0; i < alignPos.length; i++) {
    for (let j = 0; j < alignPos.length; j++) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === alignPos.length - 1) ||
        (i === alignPos.length - 1 && j === 0);
      if (!isCorner) {
        drawAlignmentPattern(modules, isFunction, alignPos[i], alignPos[j]);
      }
    }
  }

  // Cadangkan format & version bits
  drawFormatBits(modules, isFunction, size, level, 0);
  drawVersionBits(modules, isFunction, size, version);
}

function drawCodewords(modules, isFunction, size, data) {
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && bitIdx < data.length * 8) {
          modules[y][x] = ((data[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0 ? 1 : 0;
          bitIdx++;
        }
      }
    }
  }
}

function applyMask(modules, isFunction, size, mask) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (isFunction[y][x]) {
        continue;
      }
      let invert = false;
      switch (mask) {
        case 0: invert = (x + y) % 2 === 0; break;
        case 1: invert = y % 2 === 0; break;
        case 2: invert = x % 3 === 0; break;
        case 3: invert = (x + y) % 3 === 0; break;
        case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
        case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
      }
      if (invert) {
        modules[y][x] ^= 1;
      }
    }
  }
}

function finderPenaltyCountPatterns(runHistory) {
  const n = runHistory[1];
  const core =
    n > 0 &&
    runHistory[2] === n &&
    runHistory[3] === n * 3 &&
    runHistory[4] === n &&
    runHistory[5] === n;
  return (
    (core && runHistory[0] >= n * 4 && runHistory[6] >= n ? 1 : 0) +
    (core && runHistory[6] >= n * 4 && runHistory[0] >= n ? 1 : 0)
  );
}

function finderPenaltyAddHistory(currentRunLength, runHistory) {
  if (runHistory[0] === 0) {
    currentRunLength += runHistory.size;
  }
  runHistory.pop();
  runHistory.unshift(currentRunLength);
}

function getPenaltyScore(modules, size) {
  let result = 0;

  // Aturan 1 & 3 per baris
  for (let y = 0; y < size; y++) {
    let runColor = 0;
    let runX = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    runHistory.size = size;
    for (let x = 0; x < size; x++) {
      if (modules[y][x] === runColor) {
        runX++;
        if (runX === 5) {
          result += 3;
        } else if (runX > 5) {
          result += 1;
        }
      } else {
        finderPenaltyAddHistory(runX, runHistory);
        if (!runColor) {
          result += finderPenaltyCountPatterns(runHistory) * 40;
        }
        runColor = modules[y][x];
        runX = 1;
      }
    }
    finderPenaltyAddHistory(runX, runHistory);
    if (!runColor) {
      result += finderPenaltyCountPatterns(runHistory) * 40;
    }
  }

  // Aturan 1 & 3 per kolom
  for (let x = 0; x < size; x++) {
    let runColor = 0;
    let runY = 0;
    const runHistory = [0, 0, 0, 0, 0, 0, 0];
    runHistory.size = size;
    for (let y = 0; y < size; y++) {
      if (modules[y][x] === runColor) {
        runY++;
        if (runY === 5) {
          result += 3;
        } else if (runY > 5) {
          result += 1;
        }
      } else {
        finderPenaltyAddHistory(runY, runHistory);
        if (!runColor) {
          result += finderPenaltyCountPatterns(runHistory) * 40;
        }
        runColor = modules[y][x];
        runY = 1;
      }
    }
    finderPenaltyAddHistory(runY, runHistory);
    if (!runColor) {
      result += finderPenaltyCountPatterns(runHistory) * 40;
    }
  }

  // Aturan 2: blok 2x2 warna sama
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (
        c === modules[y][x + 1] &&
        c === modules[y + 1][x] &&
        c === modules[y + 1][x + 1]
      ) {
        result += 3;
      }
    }
  }

  // Aturan 4: keseimbangan modul gelap/terang
  let dark = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      dark += modules[y][x];
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  result += Math.max(0, k) * 10;

  return result;
}

/**
 * Menghasilkan matriks QR Code siap gambar untuk string `text`.
 *
 * @param {string} text
 * @returns {{
 *   version: number,
 *   level: "M" | "L",
 *   mask: number,
 *   size: number,
 *   modules: Uint8Array[]
 * }}
 */
export function encodeQR(text) {
  const input = String(text || "");
  if (!input) {
    throw new Error("Teks QR tidak boleh kosong.");
  }

  const bytes = toUtf8Bytes(input);
  const { version, level } = pickVersionAndLevel(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version, level);

  const modules = createMatrix(size);
  const isFunction = createMatrix(size);
  drawFunctionPatterns(modules, isFunction, size, version, level);
  drawCodewords(modules, isFunction, size, codewords);

  let bestMask = 0;
  let minPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    applyMask(modules, isFunction, size, mask);
    drawFormatBits(modules, isFunction, size, level, mask);
    const penalty = getPenaltyScore(modules, size);
    if (penalty < minPenalty) {
      minPenalty = penalty;
      bestMask = mask;
    }
    applyMask(modules, isFunction, size, mask); // undo
  }

  applyMask(modules, isFunction, size, bestMask);
  drawFormatBits(modules, isFunction, size, level, bestMask);

  return {
    version,
    level,
    mask: bestMask,
    size,
    modules,
  };
}
