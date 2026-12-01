const enc = new TextEncoder();

export interface ByteSpan {
  lenPos: number;
  start: number;
  end: number;
}

export interface ParsedRef {
  bytes: Uint8Array;
  year: number;
  title: ByteSpan;
  rox: ByteSpan;
  roz: ByteSpan;
  titleText: string;
  roxText: string;
  rozText: string;
}

export interface SplPlan {
  year: number;
  splYear: number;
  title: string;
  roxName: string;
  rozName: string;
}

export interface ZipFileEntry {
  name: string;
  data: Uint8Array;
}

export function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    u[i] = s.charCodeAt(i);
  }
  return u;
}

export function isPrintableAscii(d: Uint8Array, a: number, b: number): boolean {
  for (let i = a; i < b; i++) {
    if (d[i] < 0x20 || d[i] > 0x7e) return false;
  }
  return true;
}

export function readAscii(d: Uint8Array, a: number, b: number): string {
  let s = '';
  for (let i = a; i < b; i++) {
    s += String.fromCharCode(d[i]);
  }
  return s;
}

export function formatUint32LEHex(n: number): string {
  return [0, 8, 16, 24]
    .map((shift) => ((n >>> shift) & 0xff).toString(16).toUpperCase().padStart(2, '0'))
    .join(' ');
}

export function formatHexOffset(offset: number): string {
  return '0x' + offset.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * A name in main.spl is stored as one length byte followed by that many ASCII characters.
 */
export function findLengthPrefixedName(
  d: Uint8Array,
  ext: string,
  from = 0,
): ByteSpan | null {
  const extBytes = [...ext].map((c) => c.charCodeAt(0));
  for (let i = from; i <= d.length - extBytes.length; i++) {
    let hit = true;
    for (let k = 0; k < extBytes.length; k++) {
      if (d[i + k] !== extBytes[k]) {
        hit = false;
        break;
      }
    }
    if (!hit) continue;
    const end = i + extBytes.length;
    for (let L = 5; L <= 255; L++) {
      const lp = end - L - 1;
      if (lp < 0) break;
      if (d[lp] === L && isPrintableAscii(d, lp + 1, end)) {
        return { lenPos: lp, start: lp + 1, end };
      }
    }
  }
  return null;
}

export function parseRef(d: Uint8Array): ParsedRef {
  if (d.length < 0x20) {
    throw new Error('File is too small to contain a valid main.spl header.');
  }
  const rox = findLengthPrefixedName(d, '.rox', 0);
  if (!rox) {
    throw new Error('No .rox name found in this file.');
  }
  const roz = findLengthPrefixedName(d, '.roz', rox.end);
  if (!roz) {
    throw new Error('No .roz name found after the .rox name.');
  }
  let title: ByteSpan | null = null;
  for (let T = 1; T <= 255; T++) {
    const lp = rox.lenPos - T - 1;
    if (lp < 0) break;
    if (d[lp] === T && isPrintableAscii(d, lp + 1, rox.lenPos)) {
      title = { lenPos: lp, start: lp + 1, end: rox.lenPos };
      break;
    }
  }
  if (!title) {
    throw new Error('No title found before the .rox name.');
  }
  const year = new DataView(d.buffer, d.byteOffset, d.byteLength).getUint32(
    0x1c,
    true,
  );
  return {
    bytes: d,
    year,
    title,
    rox,
    roz,
    titleText: readAscii(d, title.start, title.end),
    roxText: readAscii(d, rox.start, rox.end),
    rozText: readAscii(d, roz.start, roz.end),
  };
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function buildSpl(ref: ParsedRef, o: SplPlan): Uint8Array {
  const d = ref.bytes;
  const lenByte = (s: string) => new Uint8Array([s.length]);
  const textBytes = (s: string) => enc.encode(s);

  const out = concatBytes([
    d.slice(0, ref.title.lenPos),
    lenByte(o.title),
    textBytes(o.title),
    lenByte(o.roxName),
    textBytes(o.roxName),
    d.slice(ref.rox.end, ref.roz.lenPos),
    lenByte(o.roxName),
    textBytes(o.roxName),
    d.slice(ref.roz.end),
  ]);
  new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(
    0x1c,
    o.splYear,
    true,
  );
  return out;
}

export function validateName(
  s: string,
  label: string,
  isFile: boolean,
): string {
  if (!s) return `${label} is empty.`;
  const encoded = enc.encode(s);
  if (s.length > 255 || encoded.length > 255) {
    return `${label} is longer than 255 characters.`;
  }
  if (!isPrintableAscii(encoded, 0, encoded.length) || encoded.length !== s.length) {
    return `${label} must use plain ASCII letters, numbers and symbols only.`;
  }
  if (isFile && /[\\/:*?"<>|]/.test(s)) {
    return `${label} contains a character a file name cannot have.`;
  }
  return '';
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) {
    c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Minimal stored (uncompressed) ZIP archive builder.
 */
export function makeZip(files: ZipFileEntry[], when?: Date): Uint8Array {
  const dt = when || new Date();
  const time =
    (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1);
  const date =
    ((dt.getFullYear() - 1980) << 9) |
    ((dt.getMonth() + 1) << 5) |
    dt.getDate();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nb = enc.encode(f.name);
    const crc = crc32(f.data);
    const n = f.data.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, time, true);
    lh.setUint16(12, date, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, n, true);
    lh.setUint32(22, n, true);
    lh.setUint16(26, nb.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), nb, f.data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, time, true);
    ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, n, true);
    ch.setUint32(24, n, true);
    ch.setUint16(28, nb.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), nb);

    offset += 30 + nb.length + n;
  }

  const cd = concatBytes(central);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cd.length, true);
  end.setUint32(16, offset, true);

  return concatBytes([...parts, cd, new Uint8Array(end.buffer)]);
}

export function triggerBlobDownload(
  filename: string,
  bytes: Uint8Array,
  mimeType = 'application/octet-stream',
): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export interface BinarySearchMatch {
  offset: number;
  matchLen: number;
  kind: string;
  contextStart: number;
  contextBytes: number[];
  uint16LE: number | null;
  uint32LE: number | null;
}

function findPattern(
  data: Uint8Array,
  pattern: number[],
  kind: string,
  limit = 64,
): BinarySearchMatch[] {
  const matches: BinarySearchMatch[] = [];
  if (!pattern.length || data.length < pattern.length) return matches;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  for (let i = 0; i <= data.length - pattern.length; i++) {
    let hit = true;
    for (let k = 0; k < pattern.length; k++) {
      if (data[i + k] !== pattern[k]) {
        hit = false;
        break;
      }
    }
    if (!hit) continue;

    const contextStart = Math.max(0, (i & ~0xf) - 0);
    const contextEnd = Math.min(data.length, contextStart + 16);
    const contextBytes: number[] = [];
    for (let c = contextStart; c < contextEnd; c++) {
      contextBytes.push(data[c]);
    }

    matches.push({
      offset: i,
      matchLen: pattern.length,
      kind,
      contextStart,
      contextBytes,
      uint16LE: i + 2 <= data.length ? view.getUint16(i, true) : null,
      uint32LE: i + 4 <= data.length ? view.getUint32(i, true) : null,
    });
    if (matches.length >= limit) break;
  }
  return matches;
}

export function searchSplBytes(
  data: Uint8Array,
  rawQuery: string,
): { summary: string; matches: BinarySearchMatch[] } {
  const q = rawQuery.trim();
  if (!q) {
    return { summary: 'Enter a hex value (e.g. 0x07E9), number, or ASCII text.', matches: [] };
  }

  // Case 1: 0x-prefixed hex integer (e.g. 0x07E9 -> searches both LE and BE)
  if (/^0x[0-9a-f]+$/i.test(q)) {
    const hexBody = q.slice(2);
    const val = parseInt(hexBody, 16);
    const padded = hexBody.length % 2 === 1 ? '0' + hexBody : hexBody;
    const beBytes: number[] = [];
    for (let i = 0; i < padded.length; i += 2) {
      beBytes.push(parseInt(padded.slice(i, i + 2), 16));
    }
    const leBytes = [...beBytes].reverse();

    const leMatches = findPattern(
      data,
      leBytes,
      `Little-endian (${leBytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
    );
    const beMatches =
      beBytes.length > 1 && beBytes.join(',') !== leBytes.join(',')
        ? findPattern(
            data,
            beBytes,
            `Big-endian (${beBytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
          )
        : [];

    const combined = [...leMatches, ...beMatches].sort((a, b) => a.offset - b.offset);
    return {
      summary: `${q.toUpperCase()} = ${val.toLocaleString('en-US')} decimal`,
      matches: combined.slice(0, 64),
    };
  }

  // Case 2: Decimal integer (e.g. 2025)
  if (/^\d+$/.test(q)) {
    const num = Number(q);
    if (Number.isSafeInteger(num) && num >= 0 && num <= 0xffffffff) {
      const hexStr = num.toString(16).toUpperCase().padStart(num > 0xffff ? 8 : 4, '0');
      const u16 = num <= 0xffff ? [num & 0xff, (num >>> 8) & 0xff] : null;
      const u32 = [
        num & 0xff,
        (num >>> 8) & 0xff,
        (num >>> 16) & 0xff,
        (num >>> 24) & 0xff,
      ];
      const matches = u16
        ? findPattern(
            data,
            u16,
            `uint16 LE (${u16.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
          )
        : findPattern(
            data,
            u32,
            `uint32 LE (${u32.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
          );
      return {
        summary: `${num.toLocaleString('en-US')} decimal = 0x${hexStr}`,
        matches,
      };
    }
  }

  // Case 3: Space-separated hex bytes (e.g. "E9 07 00 00")
  if (/^[0-9a-f]{2}(\s+[0-9a-f]{2})+$/i.test(q)) {
    const bytes = q.split(/\s+/).map((h) => parseInt(h, 16));
    const matches = findPattern(
      data,
      bytes,
      `Byte sequence (${bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ')})`,
    );
    return {
      summary: `${bytes.length}-byte hex sequence`,
      matches,
    };
  }

  // Case 4: ASCII string
  const asciiBytes = Array.from(enc.encode(q));
  const matches = findPattern(data, asciiBytes, `ASCII "${q}"`);
  return {
    summary: `ASCII text (${asciiBytes.length} bytes)`,
    matches,
  };
}

