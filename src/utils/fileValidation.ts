export type DetectedFileFormat =
  | 'pdf'
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'bmp'
  | 'zip'
  | 'wav'
  | 'mp3'
  | 'ogg'
  | 'flac'
  | 'webm'
  | 'mp4'
  | 'avi'
  | 'unknown';

export function detectFileSignature(bytes: Uint8Array): DetectedFileFormat {
  if (bytes.length < 4) return 'unknown';

  // PDF: %PDF-
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return 'pdf';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  // GIF87a / GIF89a
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61
  ) {
    return 'gif';
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp';
  }
  // ZIP / OOXML (DOCX/XLSX/PPTX): PK\x03\x04
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) {
    return 'zip';
  }
  // RIFF containers: WEBP, WAVE, AVI
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    const fourcc = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (fourcc === 'WEBP') return 'webp';
    if (fourcc === 'WAVE') return 'wav';
    if (fourcc === 'AVI ') return 'avi';
  }
  // OGG: OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return 'ogg';
  }
  // FLAC: fLaC
  if (bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43) {
    return 'flac';
  }
  // MP3: ID3 or MPEG sync frame (FF FB / FF F3 / FF F2)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return 'mp3';
  }
  // WebM / Matroska EBML: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'webm';
  }
  // MP4 / MOV: offset 4 == ftyp
  if (bytes.length >= 12 && bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return 'mp4';
  }
  return 'unknown';
}

export async function readFileHeadBytes(file: File, len = 32): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, len).arrayBuffer());
}

export async function validateUploadedFile(
  file: File,
  allowedFormats: DetectedFileFormat[],
  options?: {maxBytes?: number; allowUnknownWithExt?: string[]}
): Promise<{ok: true; detected: DetectedFileFormat} | {ok: false; error: string}> {
  if (!file || file.size === 0) {
    return {ok: false, error: `File "${file?.name || 'unknown'}" is empty.`};
  }
  const maxBytes = options?.maxBytes ?? 250 * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File "${file.name}" exceeds the safe browser limit (${Math.round(maxBytes / (1024 * 1024))} MB).`,
    };
  }
  const head = await readFileHeadBytes(file, 32);
  const detected = detectFileSignature(head);
  if (allowedFormats.includes(detected)) {
    return {ok: true, detected};
  }
  const lower = file.name.toLowerCase();
  if (
    detected === 'unknown' &&
    options?.allowUnknownWithExt?.some((ext) => lower.endsWith(ext.toLowerCase()))
  ) {
    return {ok: true, detected};
  }
  return {
    ok: false,
    error: `Invalid or unsupported file signature for "${file.name}". Detected: ${detected.toUpperCase()}.`,
  };
}

export function sanitizeFilename(name: string, fallback = 'output'): string {
  const base = name.split(/[/\\]/).pop() || fallback;
  const cleaned = base
    .replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_')
    .replace(/\.\.+/g, '.')
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

export function stripExtension(name: string): string {
  return sanitizeFilename(name).replace(/\.[^.]+$/, '') || 'output';
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hexSignaturePreview(bytes: Uint8Array, count = 16): string {
  return Array.from(bytes.slice(0, count), (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
