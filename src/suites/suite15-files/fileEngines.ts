import type {AppSettings} from '../../types/tool';

export type StorageUnit = 'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'KiB' | 'MiB' | 'GiB' | 'TiB';

export const UNIT_FACTORS: Record<StorageUnit, {factor: number; family: 'decimal' | 'binary'; label: string}> = {
  B: {factor: 1, family: 'decimal', label: 'Bytes (B)'},
  KB: {factor: 1e3, family: 'decimal', label: 'Kilobytes (10³ B)'},
  MB: {factor: 1e6, family: 'decimal', label: 'Megabytes (10⁶ B)'},
  GB: {factor: 1e9, family: 'decimal', label: 'Gigabytes (10⁹ B)'},
  TB: {factor: 1e12, family: 'decimal', label: 'Terabytes (10¹² B)'},
  KiB: {factor: 1024, family: 'binary', label: 'Kibibytes (2¹⁰ B)'},
  MiB: {factor: 1024 ** 2, family: 'binary', label: 'Mebibytes (2²⁰ B)'},
  GiB: {factor: 1024 ** 3, family: 'binary', label: 'Gibibytes (2³⁰ B)'},
  TiB: {factor: 1024 ** 4, family: 'binary', label: 'Tebibytes (2⁴⁰ B)'},
};

export function convertFileSizeUnits(value: number, fromUnit: StorageUnit): Record<StorageUnit, string> | null {
  if (!Number.isFinite(value) || value < 0) return null;
  const bytes = value * UNIT_FACTORS[fromUnit].factor;
  const out = {} as Record<StorageUnit, string>;
  (Object.keys(UNIT_FACTORS) as StorageUnit[]).forEach((u) => {
    const v = bytes / UNIT_FACTORS[u].factor;
    out[u] = v === 0 ? '0' : v >= 1000 ? v.toLocaleString('en-US', {maximumFractionDigits: 4}) : Number(v.toPrecision(6)).toString();
  });
  return out;
}

export interface FileStatInput {
  name: string;
  size: number;
}

export function calcFileSizeStats(items: FileStatInput[]): {
  count: number;
  totalBytes: number;
  averageBytes: number;
  largest: FileStatInput | null;
  smallest: FileStatInput | null;
  emptyCount: number;
} {
  if (!items.length) {
    return {count: 0, totalBytes: 0, averageBytes: 0, largest: null, smallest: null, emptyCount: 0};
  }
  let totalBytes = 0;
  let largest = items[0];
  let smallest = items[0];
  let emptyCount = 0;
  for (const it of items) {
    totalBytes += it.size;
    if (it.size === 0) emptyCount++;
    if (it.size > largest.size) largest = it;
    if (it.size < smallest.size) smallest = it;
  }
  return {
    count: items.length,
    totalBytes,
    averageBytes: totalBytes / items.length,
    largest,
    smallest,
    emptyCount,
  };
}

export interface ExtensionMeta {
  ext: string;
  likelyType: string;
  mime: string;
  apps: string;
  ambiguous: boolean;
  ambiguousNote?: string;
}

export const EXTENSION_DATABASE: ExtensionMeta[] = [
  {ext: 'png', likelyType: 'Portable Network Graphics Image', mime: 'image/png', apps: 'Browsers, GIMP, Photos, Preview', ambiguous: false},
  {ext: 'jpg', likelyType: 'JPEG Image', mime: 'image/jpeg', apps: 'Browsers, Photos, Lightroom', ambiguous: false},
  {ext: 'jpeg', likelyType: 'JPEG Image', mime: 'image/jpeg', apps: 'Browsers, Photos, Lightroom', ambiguous: false},
  {ext: 'webp', likelyType: 'WebP Image', mime: 'image/webp', apps: 'Chrome, Firefox, Safari, GIMP', ambiguous: false},
  {ext: 'gif', likelyType: 'Graphics Interchange Format', mime: 'image/gif', apps: 'Browsers, Image Viewers', ambiguous: false},
  {ext: 'svg', likelyType: 'Scalable Vector Graphics', mime: 'image/svg+xml', apps: 'Browsers, Inkscape, Illustrator', ambiguous: false},
  {ext: 'pdf', likelyType: 'Portable Document Format', mime: 'application/pdf', apps: 'Browsers, Adobe Acrobat, Preview', ambiguous: false},
  {ext: 'zip', likelyType: 'ZIP Compressed Archive', mime: 'application/zip', apps: 'OS Archive Utility, 7-Zip, WinRAR', ambiguous: false},
  {ext: 'gz', likelyType: 'GZIP Compressed Data', mime: 'application/gzip', apps: 'gzip, 7-Zip, tar', ambiguous: false},
  {ext: '7z', likelyType: '7-Zip Archive', mime: 'application/x-7z-compressed', apps: '7-Zip, Keka', ambiguous: false},
  {ext: 'json', likelyType: 'JavaScript Object Notation', mime: 'application/json', apps: 'VS Code, jq, Browsers', ambiguous: false},
  {ext: 'csv', likelyType: 'Comma-Separated Values', mime: 'text/csv', apps: 'Excel, LibreOffice Calc, Google Sheets', ambiguous: false},
  {ext: 'txt', likelyType: 'Plain Text File', mime: 'text/plain', apps: 'Notepad, TextEdit, VS Code', ambiguous: false},
  {ext: 'md', likelyType: 'Markdown Document', mime: 'text/markdown', apps: 'Obsidian, VS Code, Typora', ambiguous: true, ambiguousNote: 'Also used for Motorola/Sega or machine-description files in rare legacy toolchains.'},
  {ext: 'html', likelyType: 'HyperText Markup Language', mime: 'text/html', apps: 'Web Browsers, Code Editors', ambiguous: false},
  {ext: 'xml', likelyType: 'Extensible Markup Language', mime: 'application/xml', apps: 'Browsers, XML Editors', ambiguous: false},
  {ext: 'mp3', likelyType: 'MPEG Audio Layer III', mime: 'audio/mpeg', apps: 'VLC, Music Players, Browsers', ambiguous: false},
  {ext: 'wav', likelyType: 'Waveform Audio File', mime: 'audio/wav', apps: 'Audacity, VLC, Browsers', ambiguous: false},
  {ext: 'mp4', likelyType: 'MPEG-4 Multimedia Container', mime: 'video/mp4', apps: 'VLC, QuickTime, Browsers', ambiguous: false},
  {ext: 'webm', likelyType: 'WebM Multimedia Container', mime: 'video/webm', apps: 'Chrome, Firefox, VLC', ambiguous: false},
  {ext: 'docx', likelyType: 'Office Open XML Word Document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', apps: 'Microsoft Word, LibreOffice Writer', ambiguous: false},
  {ext: 'xlsx', likelyType: 'Office Open XML Spreadsheet', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', apps: 'Excel, LibreOffice Calc', ambiguous: false},
  {ext: 'ts', likelyType: 'TypeScript Source OR MPEG Transport Stream', mime: 'text/typescript / video/mp2t', apps: 'VS Code / VLC, FFmpeg', ambiguous: true, ambiguousNote: '.ts is heavily overloaded: plain-text TypeScript source vs binary MPEG-2 Transport Stream video.'},
  {ext: 'dat', likelyType: 'Generic Data File (Container-Agnostic)', mime: 'application/octet-stream', apps: 'Application-specific (text, binary, VCD video, or mail attachments)', ambiguous: true, ambiguousNote: '.dat does not identify any single standard format; inspect magic bytes.'},
  {ext: 'bin', likelyType: 'Raw Binary / Firmware / Disc Image', mime: 'application/octet-stream', apps: 'Hex Editors, Flashers, Emulators', ambiguous: true, ambiguousNote: '.bin covers raw dumps, firmware images, executable payloads, and CD-ROM tracks.'},
  {ext: 'img', likelyType: 'Disk / Partition / Firmware Image', mime: 'application/octet-stream', apps: 'Disk Utilities, dd, QEMU', ambiguous: true, ambiguousNote: '.img may be raw FAT/ext4 disk image, Apple NDIF, or Android boot image.'},
  {ext: 'doc', likelyType: 'Legacy Word Document OR Plain Documentation', mime: 'application/msword', apps: 'Word, LibreOffice', ambiguous: true, ambiguousNote: 'Usually MS Word binary CFBF, but sometimes plain-text documentation.'},
  {ext: 'log', likelyType: 'Text Log File', mime: 'text/plain', apps: 'Text Editors, Log Viewers', ambiguous: true, ambiguousNote: 'Usually UTF-8/ASCII text, though some Windows/database engines write binary .log files.'},
  {ext: 'bak', likelyType: 'Generic Backup Copy', mime: 'application/octet-stream', apps: 'Originating Application', ambiguous: true, ambiguousNote: '.bak format depends entirely on the program that created it.'},
];

export function identifyExtension(rawExt: string): ExtensionMeta | null {
  const ext = rawExt.trim().replace(/^\./, '').toLowerCase();
  if (!ext) return null;
  return EXTENSION_DATABASE.find((e) => e.ext === ext) || null;
}

export interface FileSignatureResult {
  detectedFormat: string;
  detectedMime: string;
  category: string;
  hexHeader: string;
  declaredExtension: string;
  extensionMatches: 'match' | 'mismatch' | 'unknown';
  note: string;
}

export function identifyFileMagicSignature(bytes: Uint8Array, filename: string): FileSignatureResult {
  const ext = filename.includes('.') ? filename.split('.').pop()!.toLowerCase() : '';
  const slice = bytes.slice(0, 16);
  const hexHeader = Array.from(slice, (b) => b.toString(16).padStart(2, '0')).join(' ').toUpperCase();
  const compact = Array.from(slice, (b) => b.toString(16).padStart(2, '0')).join('');

  if (bytes.length === 0) {
    return {
      detectedFormat: 'Empty File (0 bytes)',
      detectedMime: 'application/x-empty',
      category: 'Empty',
      hexHeader: '(none)',
      declaredExtension: ext || '(none)',
      extensionMatches: 'unknown',
      note: 'Zero-length file has no magic bytes.',
    };
  }

  let detectedFormat = 'Unrecognized Binary / Unknown Format';
  let detectedMime = 'application/octet-stream';
  let category = 'Unknown';
  let expectedExts: string[] = [];

  if (compact.startsWith('89504e470d0a1a0a')) {
    detectedFormat = 'PNG Image';
    detectedMime = 'image/png';
    category = 'Image';
    expectedExts = ['png'];
  } else if (compact.startsWith('ffd8ff')) {
    detectedFormat = 'JPEG Image';
    detectedMime = 'image/jpeg';
    category = 'Image';
    expectedExts = ['jpg', 'jpeg', 'jpe'];
  } else if (compact.startsWith('474946383761') || compact.startsWith('474946383961')) {
    detectedFormat = 'GIF Image';
    detectedMime = 'image/gif';
    category = 'Image';
    expectedExts = ['gif'];
  } else if (compact.startsWith('52494646') && compact.slice(16, 24) === '57454250') {
    detectedFormat = 'WebP Image (RIFF)';
    detectedMime = 'image/webp';
    category = 'Image';
    expectedExts = ['webp'];
  } else if (compact.startsWith('52494646') && compact.slice(16, 24) === '57415645') {
    detectedFormat = 'WAV Audio (RIFF)';
    detectedMime = 'audio/wav';
    category = 'Audio';
    expectedExts = ['wav'];
  } else if (compact.startsWith('255044462d')) {
    detectedFormat = 'PDF Document';
    detectedMime = 'application/pdf';
    category = 'Document';
    expectedExts = ['pdf'];
  } else if (compact.startsWith('504b0304') || compact.startsWith('504b0506')) {
    detectedFormat = 'ZIP Archive / OOXML Container';
    detectedMime = 'application/zip';
    category = 'Archive';
    expectedExts = ['zip', 'docx', 'xlsx', 'pptx', 'jar', 'apk', 'epub', 'odt'];
  } else if (compact.startsWith('1f8b')) {
    detectedFormat = 'GZIP Compressed Stream';
    detectedMime = 'application/gzip';
    category = 'Archive';
    expectedExts = ['gz', 'tgz'];
  } else if (compact.startsWith('377abcaf271c')) {
    detectedFormat = '7-Zip Archive';
    detectedMime = 'application/x-7z-compressed';
    category = 'Archive';
    expectedExts = ['7z'];
  } else if (compact.startsWith('526172211a07')) {
    detectedFormat = 'RAR Archive';
    detectedMime = 'application/vnd.rar';
    category = 'Archive';
    expectedExts = ['rar'];
  } else if (compact.slice(8, 16) === '66747970') {
    detectedFormat = 'MP4 / ISO Base Media Video';
    detectedMime = 'video/mp4';
    category = 'Video';
    expectedExts = ['mp4', 'm4a', 'm4v', 'mov', 'heic'];
  } else if (compact.startsWith('494433') || compact.startsWith('fffb') || compact.startsWith('fff3')) {
    detectedFormat = 'MP3 Audio';
    detectedMime = 'audio/mpeg';
    category = 'Audio';
    expectedExts = ['mp3'];
  } else if (compact.startsWith('664c6143')) {
    detectedFormat = 'FLAC Lossless Audio';
    detectedMime = 'audio/flac';
    category = 'Audio';
    expectedExts = ['flac'];
  } else if (compact.startsWith('4f676753')) {
    detectedFormat = 'OGG Media Container';
    detectedMime = 'audio/ogg';
    category = 'Audio';
    expectedExts = ['ogg', 'oga', 'ogv', 'opus'];
  } else if (compact.startsWith('1a45dfa3')) {
    detectedFormat = 'WebM / Matroska Video';
    detectedMime = 'video/webm';
    category = 'Video';
    expectedExts = ['webm', 'mkv'];
  } else if (compact.startsWith('0061736d')) {
    detectedFormat = 'WebAssembly Binary (WASM)';
    detectedMime = 'application/wasm';
    category = 'Binary';
    expectedExts = ['wasm'];
  } else if (compact.startsWith('7f454c46')) {
    detectedFormat = 'ELF Executable / Shared Object';
    detectedMime = 'application/x-elf';
    category = 'Executable';
    expectedExts = ['elf', 'so', 'o', 'bin', ''];
  } else if (compact.startsWith('4d5a')) {
    detectedFormat = 'Windows PE / DOS Executable (MZ)';
    detectedMime = 'application/vnd.microsoft.portable-executable';
    category = 'Executable';
    expectedExts = ['exe', 'dll', 'sys', 'ocx'];
  } else if (compact.startsWith('53514c6974652066')) {
    detectedFormat = 'SQLite 3 Database';
    detectedMime = 'application/vnd.sqlite3';
    category = 'Database';
    expectedExts = ['sqlite', 'sqlite3', 'db'];
  } else {
    // Check UTF-8 printable text heuristic
    const sample = bytes.slice(0, Math.min(bytes.length, 512));
    let nonText = 0;
    for (let i = 0; i < sample.length; i++) {
      const b = sample[i];
      if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) nonText++;
    }
    if (nonText === 0) {
      detectedFormat = 'Plain UTF-8 / ASCII Text';
      detectedMime = 'text/plain';
      category = 'Text';
      expectedExts = ['txt', 'json', 'csv', 'md', 'html', 'htm', 'xml', 'svg', 'ts', 'tsx', 'js', 'css', 'yml', 'yaml', 'log', 'ini'];
    }
  }

  let extensionMatches: 'match' | 'mismatch' | 'unknown' = 'unknown';
  let note = 'No known file extension to compare.';
  if (expectedExts.length > 0 && ext) {
    if (expectedExts.includes(ext)) {
      extensionMatches = 'match';
      note = `Declared extension .${ext} aligns with detected ${detectedFormat} signature.`;
    } else {
      extensionMatches = 'mismatch';
      note = `Mismatch: file extension is .${ext} but leading magic bytes match ${detectedFormat}.`;
    }
  } else if (expectedExts.length === 0) {
    note = 'Signature did not match the supported built-in magic byte database.';
  }

  return {
    detectedFormat,
    detectedMime,
    category,
    hexHeader,
    declaredExtension: ext || '(none)',
    extensionMatches,
    note,
  };
}

export async function computeBufferDigest(
  bytes: Uint8Array,
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'
): Promise<string> {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  const hashBuf = await globalThis.crypto.subtle.digest(algorithm, copy.buffer);
  return Array.from(new Uint8Array(hashBuf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function findExactDuplicates<T extends {id: string; name: string; size: number; bytes: Uint8Array}>(
  items: T[]
): Promise<Array<{size: number; sha256: string; files: T[]}>> {
  const bySize = new Map<number, T[]>();
  for (const item of items) {
    const arr = bySize.get(item.size) || [];
    arr.push(item);
    bySize.set(item.size, arr);
  }
  const groups: Array<{size: number; sha256: string; files: T[]}> = [];
  for (const [size, bucket] of bySize.entries()) {
    if (bucket.length < 2) continue;
    const byHash = new Map<string, T[]>();
    for (const item of bucket) {
      const hash = await computeBufferDigest(item.bytes, 'SHA-256');
      const hBucket = byHash.get(hash) || [];
      hBucket.push(item);
      byHash.set(hash, hBucket);
    }
    for (const [sha256, dupFiles] of byHash.entries()) {
      if (dupFiles.length >= 2) groups.push({size, sha256, files: dupFiles});
    }
  }
  return groups;
}

export interface ChunkManifest {
  format: 'EVERYTHING-CHUNK-V1';
  originalName: string;
  originalSize: number;
  originalSha256: string;
  totalChunks: number;
  chunks: Array<{index: number; name: string; size: number; sha256: string}>;
}

export async function splitBytesIntoChunks(
  bytes: Uint8Array,
  filename: string,
  mode: 'chunkSize' | 'chunkCount',
  value: number
): Promise<{ok: boolean; error?: string; manifest?: ChunkManifest; chunks?: Array<{name: string; bytes: Uint8Array}>}> {
  if (!Number.isFinite(value) || value < 1) {
    return {ok: false, error: 'Chunk size or count must be at least 1.'};
  }
  const originalSha256 = await computeBufferDigest(bytes, 'SHA-256');
  const totalLen = bytes.length;
  let chunkSize: number;
  if (mode === 'chunkCount') {
    const count = Math.min(200, Math.floor(value));
    chunkSize = Math.max(1, Math.ceil(totalLen / count));
  } else {
    chunkSize = Math.floor(value);
  }
  const estimatedCount = totalLen === 0 ? 1 : Math.ceil(totalLen / chunkSize);
  if (estimatedCount > 200) {
    return {ok: false, error: `Split would create ${estimatedCount} chunks (maximum 200 per split). Increase chunk size.`};
  }

  const outChunks: Array<{name: string; bytes: Uint8Array}> = [];
  const manifestChunks: ChunkManifest['chunks'] = [];

  if (totalLen === 0) {
    const partName = `${filename}.part001`;
    const emptyBytes = new Uint8Array(0);
    outChunks.push({name: partName, bytes: emptyBytes});
    manifestChunks.push({index: 0, name: partName, size: 0, sha256: originalSha256});
  } else {
    let idx = 0;
    for (let offset = 0; offset < totalLen; offset += chunkSize) {
      const partBytes = bytes.slice(offset, Math.min(totalLen, offset + chunkSize));
      const partName = `${filename}.part${String(idx + 1).padStart(3, '0')}`;
      const sha256 = await computeBufferDigest(partBytes, 'SHA-256');
      outChunks.push({name: partName, bytes: partBytes});
      manifestChunks.push({index: idx, name: partName, size: partBytes.length, sha256});
      idx++;
    }
  }

  return {
    ok: true,
    manifest: {
      format: 'EVERYTHING-CHUNK-V1',
      originalName: filename,
      originalSize: totalLen,
      originalSha256,
      totalChunks: outChunks.length,
      chunks: manifestChunks,
    },
    chunks: outChunks,
  };
}

export async function joinChunksWithManifest(
  manifestRaw: string,
  providedChunks: Array<{name: string; bytes: Uint8Array}>
): Promise<{ok: boolean; error?: string; outputName?: string; bytes?: Uint8Array; sha256?: string}> {
  let manifest: Partial<ChunkManifest>;
  try {
    manifest = JSON.parse(manifestRaw);
  } catch {
    return {ok: false, error: 'Manifest is not valid JSON.'};
  }
  if (manifest.format !== 'EVERYTHING-CHUNK-V1' || !Array.isArray(manifest.chunks) || !manifest.originalName) {
    return {ok: false, error: 'Incompatible or incomplete chunk manifest.'};
  }
  if (providedChunks.length !== manifest.chunks.length) {
    return {
      ok: false,
      error: `Expected ${manifest.chunks.length} chunk files, received ${providedChunks.length}.`,
    };
  }

  const chunkMap = new Map(providedChunks.map((c) => [c.name, c.bytes]));
  const orderedParts: Uint8Array[] = [];
  let totalSize = 0;

  const sortedMeta = [...manifest.chunks].sort((a, b) => a.index - b.index);
  for (const meta of sortedMeta) {
    const part = chunkMap.get(meta.name);
    if (!part) return {ok: false, error: `Missing chunk "${meta.name}" required by manifest.`};
    if (part.length !== meta.size) return {ok: false, error: `Chunk "${meta.name}" size mismatch (expected ${meta.size} B, got ${part.length} B).`};
    const partHash = await computeBufferDigest(part, 'SHA-256');
    if (meta.sha256 && partHash !== meta.sha256) {
      return {ok: false, error: `Chunk "${meta.name}" SHA-256 verification failed.`};
    }
    orderedParts.push(part);
    totalSize += part.length;
  }

  if (typeof manifest.originalSize === 'number' && totalSize !== manifest.originalSize) {
    return {ok: false, error: `Reassembled size ${totalSize} B does not match manifest size ${manifest.originalSize} B.`};
  }

  const combined = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of orderedParts) {
    combined.set(p, pos);
    pos += p.length;
  }

  const finalSha256 = await computeBufferDigest(combined, 'SHA-256');
  if (manifest.originalSha256 && finalSha256 !== manifest.originalSha256) {
    return {ok: false, error: 'Final assembled file hash does not match manifest originalSha256.'};
  }

  const safeName = sanitizeArchiveEntryPath(manifest.originalName);
  const outputName = safeName.safe ? safeName.normalizedPath.split('/').pop()! : 'reassembled-file.bin';

  return {ok: true, outputName, bytes: combined, sha256: finalSha256};
}

export function sanitizeArchiveEntryPath(rawPath: string): {
  safe: boolean;
  normalizedPath: string;
  reason?: string;
} {
  if (!rawPath || rawPath.includes('\0')) {
    return {safe: false, normalizedPath: '', reason: 'Contains null byte or empty path.'};
  }
  if (rawPath.startsWith('/') || rawPath.startsWith('\\') || /^[a-zA-Z]:/.test(rawPath)) {
    return {safe: false, normalizedPath: '', reason: 'Absolute or drive-prefixed archive paths are blocked.'};
  }
  if (rawPath.includes('\\')) {
    return {safe: false, normalizedPath: '', reason: 'Backslash path separators are blocked to prevent traversal.'};
  }
  const segments = rawPath.split('/');
  const cleanSegs: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (seg === '' && i === segments.length - 1) continue; // Trailing slash on dir
    if (seg === '' || seg === '.' || seg === '..') {
      return {safe: false, normalizedPath: '', reason: `Unsafe path segment "${seg || '(empty)'}" rejected.`};
    }
    cleanSegs.push(seg);
  }
  if (cleanSegs.length === 0) {
    return {safe: false, normalizedPath: '', reason: 'No valid path segments.'};
  }
  return {safe: true, normalizedPath: cleanSegs.join('/')};
}

export interface RenamePreviewRow {
  index: number;
  originalName: string;
  newName: string;
  collision: boolean;
  invalidReason?: string;
}

export function generateRenamedPreview(
  originalNames: string[],
  opts: {
    mode: 'single' | 'batch';
    singleIndex?: number;
    singleNewName?: string;
    prefix?: string;
    suffix?: string;
    find?: string;
    replace?: string;
    datePrefix?: string;
    seqStart?: number;
    seqPad?: number;
    useSequence?: boolean;
    preserveExtension?: boolean;
  }
): {rows: RenamePreviewRow[]; hasCollisions: boolean; hasInvalid: boolean} {
  const splitName = (full: string) => {
    const idx = full.lastIndexOf('.');
    if (idx <= 0) return {base: full, ext: ''};
    return {base: full.slice(0, idx), ext: full.slice(idx)};
  };

  const rawTargets = originalNames.map((name, idx) => {
    if (opts.mode === 'single') {
      return idx === (opts.singleIndex ?? 0) ? (opts.singleNewName ?? name).trim() : name;
    }
    const {base, ext} = splitName(name);
    let nextBase = opts.preserveExtension !== false ? base : name;
    if (opts.find) nextBase = nextBase.split(opts.find).join(opts.replace ?? '');
    if (opts.datePrefix) nextBase = `${opts.datePrefix}_${nextBase}`;
    if (opts.prefix) nextBase = `${opts.prefix}${nextBase}`;
    if (opts.suffix) nextBase = `${nextBase}${opts.suffix}`;
    if (opts.useSequence) {
      const seqNum = String((opts.seqStart ?? 1) + idx).padStart(Math.max(1, opts.seqPad ?? 3), '0');
      nextBase = `${nextBase}_${seqNum}`;
    }
    return opts.preserveExtension !== false ? `${nextBase}${ext}` : nextBase;
  });

  const freq = new Map<string, number>();
  for (const t of rawTargets) {
    const key = t.toLowerCase();
    freq.set(key, (freq.get(key) || 0) + 1);
  }

  let hasCollisions = false;
  let hasInvalid = false;

  const rows: RenamePreviewRow[] = originalNames.map((orig, idx) => {
    const next = rawTargets[idx];
    let invalidReason: string | undefined;
    if (!next) invalidReason = 'Filename cannot be empty.';
    else if (/[\\/:*?"<>|\0]/.test(next) || next === '.' || next === '..') {
      invalidReason = 'Contains forbidden path or filename characters.';
    }
    if (invalidReason) hasInvalid = true;
    const collision = (freq.get(next.toLowerCase()) || 0) > 1;
    if (collision) hasCollisions = true;
    return {index: idx, originalName: orig, newName: next, collision, invalidReason};
  });

  return {rows, hasCollisions, hasInvalid};
}

export function categorizeFilename(
  name: string,
  mime: string,
  customRules: Array<{pattern: string; category: string}> = []
): string {
  const lower = name.toLowerCase();
  for (const rule of customRules) {
    if (rule.pattern.trim() && lower.includes(rule.pattern.trim().toLowerCase())) {
      return rule.category.trim() || 'Custom';
    }
  }
  const ext = lower.includes('.') ? lower.split('.').pop()! : '';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'heic'].includes(ext)) return 'Images';
  if (mime.startsWith('audio/') || mime.startsWith('video/') || ['mp3', 'wav', 'flac', 'ogg', 'mp4', 'mov', 'webm', 'mkv'].includes(ext)) return 'Audio & Video';
  if (['zip', 'gz', 'tar', '7z', 'rar'].includes(ext)) return 'Archives';
  if (['pdf', 'doc', 'docx', 'txt', 'md', 'rtf', 'odt'].includes(ext)) return 'Documents';
  if (['csv', 'xlsx', 'json', 'xml', 'yaml', 'yml', 'ts', 'tsx', 'js', 'py', 'html', 'css', 'sql'].includes(ext)) return 'Code & Data';
  return 'Other Files';
}

export function exportFileListingText(
  rows: Array<{name: string; extension: string; size: number; lastModified: number; type: string}>,
  format: 'csv' | 'json' | 'txt',
  columns: Array<'name' | 'extension' | 'size' | 'lastModified' | 'type'>
): string {
  const valFor = (r: (typeof rows)[number], col: (typeof columns)[number]) => {
    if (col === 'lastModified') return r.lastModified ? new Date(r.lastModified).toISOString() : '';
    return String(r[col] ?? '');
  };
  if (format === 'json') {
    const out = rows.map((r) => {
      const obj: Record<string, string | number> = {};
      for (const c of columns) obj[c] = c === 'size' ? r.size : valFor(r, c);
      return obj;
    });
    return JSON.stringify(out, null, 2);
  }
  if (format === 'csv') {
    const esc = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [columns.join(',')];
    for (const r of rows) {
      lines.push(columns.map((c) => esc(valFor(r, c))).join(','));
    }
    return lines.join('\n');
  }
  return rows
    .map((r) => columns.map((c) => `${c}: ${valFor(r, c)}`).join(' | '))
    .join('\n');
}

export function analyzeFilenameOrPath(rawInput: string): {
  raw: string;
  directory: string;
  filename: string;
  baseName: string;
  extension: string;
  isHidden: boolean;
  warnings: string[];
  hasExplicitDirectory: boolean;
} {
  const s = rawInput.trim();
  const hasSlash = s.includes('/') || s.includes('\\');
  const lastSep = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  const directory = lastSep >= 0 ? s.slice(0, lastSep + 1) : '';
  const filename = lastSep >= 0 ? s.slice(lastSep + 1) : s;
  const dotIdx = filename.lastIndexOf('.');
  const isHidden = filename.startsWith('.') && filename.length > 1;
  const baseName = dotIdx > 0 ? filename.slice(0, dotIdx) : filename;
  const extension = dotIdx > 0 ? filename.slice(dotIdx + 1) : '';

  const warnings: string[] = [];
  if (!filename) warnings.push('Empty filename component.');
  if (/[<>:"|?*\0]/.test(filename)) warnings.push('Contains characters invalid on Windows/some filesystems (< > : " | ? * or control byte).');
  if (/\.\./.test(s)) warnings.push('Contains parent directory traversal segment "..".');
  if (/\s$/.test(filename) || /\.$/.test(filename)) warnings.push('Trailing space or trailing dot can cause Windows compatibility issues.');
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(filename)) warnings.push('Matches a reserved Windows device filename.');

  return {
    raw: s,
    directory,
    filename,
    baseName,
    extension,
    isHidden,
    warnings,
    hasExplicitDirectory: hasSlash && directory.length > 0,
  };
}

export interface SelectiveBackupBundle {
  app: 'EVERYTHING';
  schemaVersion: 1;
  backupType: 'selective';
  exportedAt: string;
  includedSections: string[];
  favorites?: string[];
  recentTools?: string[];
  settings?: AppSettings;
  stores: Record<string, unknown[]>;
}

export function validateSelectiveBackupBundle(raw: unknown): raw is SelectiveBackupBundle {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Partial<SelectiveBackupBundle>;
  if (obj.app !== 'EVERYTHING' || obj.schemaVersion !== 1) return false;
  if (!Array.isArray(obj.includedSections)) return false;
  if (!obj.stores || typeof obj.stores !== 'object' || Array.isArray(obj.stores)) return false;
  return true;
}
