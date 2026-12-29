import JSZip from 'jszip';
import type { MediaStore, ParsedChat } from './types';
import { buildZipEntryIndex, parseWhatsAppJson, parseWhatsAppText } from './whatsappParser';

const MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  '3gp': 'video/3gpp',
  m4v: 'video/mp4',
  opus: 'audio/ogg; codecs=opus',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  aac: 'audio/aac',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
};

function guessMime(path: string, headerBytes?: Uint8Array): string {
  const base = path.split('/').pop() ?? path;
  const dotIdx = base.lastIndexOf('.');
  if (dotIdx >= 0 && dotIdx < base.length - 1) {
    const ext = base.slice(dotIdx + 1).toLowerCase();
    if (MIME_MAP[ext]) return MIME_MAP[ext];
  }
  // Sniff magic bytes for extensionless / trailing-dot WhatsApp documents
  if (headerBytes && headerBytes.length >= 4) {
    if (
      headerBytes[0] === 0x25 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x44 &&
      headerBytes[3] === 0x46
    ) {
      return 'application/pdf';
    }
    if (headerBytes[0] === 0x50 && headerBytes[1] === 0x4b) {
      return 'application/zip';
    }
    if (headerBytes[0] === 0xff && headerBytes[1] === 0xd8) {
      return 'image/jpeg';
    }
    if (
      headerBytes[0] === 0x89 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x4e &&
      headerBytes[3] === 0x47
    ) {
      return 'image/png';
    }
    if (
      headerBytes[0] === 0x4f &&
      headerBytes[1] === 0x67 &&
      headerBytes[2] === 0x67 &&
      headerBytes[3] === 0x53
    ) {
      return 'audio/ogg; codecs=opus';
    }
  }
  return 'application/octet-stream';
}

function createEmptyMediaStore(): MediaStore {
  return {
    getUrl: async () => null,
    getCachedUrl: () => null,
    getArrayBuffer: async () => null,
    getSize: () => null,
    downloadFile: async () => {},
    dispose: () => {},
    waveformCache: new Map(),
  };
}

function createZipMediaStore(zip: JSZip, sizes: Map<string, number>): MediaStore {
  const urlCache = new Map<string, string>();
  const urlPromises = new Map<string, Promise<string | null>>();
  const waveformCache = new Map<string, { peaks: number[]; duration: number }>();
  let disposed = false;

  const getBlob = async (zipPath: string): Promise<Blob | null> => {
    const entry = zip.file(zipPath);
    if (!entry) return null;
    const rawBuffer = await entry.async('arraybuffer');
    const mime = guessMime(zipPath, new Uint8Array(rawBuffer.slice(0, 8)));
    return new Blob([rawBuffer], { type: mime });
  };

  const getUrl = (zipPath: string): Promise<string | null> => {
    if (disposed) return Promise.resolve(null);
    const cached = urlCache.get(zipPath);
    if (cached) return Promise.resolve(cached);
    const pending = urlPromises.get(zipPath);
    if (pending) return pending;

    const promise = getBlob(zipPath)
      .then((blob) => {
        if (!blob || disposed) return null;
        const url = URL.createObjectURL(blob);
        urlCache.set(zipPath, url);
        return url;
      })
      .catch(() => null)
      .finally(() => {
        urlPromises.delete(zipPath);
      });

    urlPromises.set(zipPath, promise);
    return promise;
  };

  return {
    getUrl,
    getCachedUrl: (zipPath) => urlCache.get(zipPath) ?? null,
    getArrayBuffer: async (zipPath) => {
      const entry = zip.file(zipPath);
      if (!entry) return null;
      return entry.async('arraybuffer');
    },
    getSize: (zipPath) => sizes.get(zipPath) ?? null,
    downloadFile: async (zipPath, suggestedName) => {
      const url = await getUrl(zipPath);
      if (!url) return;
      const a = document.createElement('a');
      a.href = url;
      a.download = suggestedName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
    dispose: () => {
      disposed = true;
      for (const url of urlCache.values()) {
        URL.revokeObjectURL(url);
      }
      urlCache.clear();
      urlPromises.clear();
      waveformCache.clear();
    },
    waveformCache,
  };
}

function getZipEntryUncompressedSize(entry: JSZip.JSZipObject): number {
  const internal = (entry as unknown as { _data?: { uncompressedSize?: number } })._data;
  if (internal && typeof internal.uncompressedSize === 'number') {
    return internal.uncompressedSize;
  }
  return 0;
}

export interface LoadProgress {
  stage: 'reading' | 'parsing' | 'indexing';
  label: string;
}

export async function loadWhatsAppFile(
  file: File,
  onProgress?: (p: LoadProgress) => void,
): Promise<ParsedChat> {
  const lowerName = file.name.toLowerCase();
  const isZip = lowerName.endsWith('.zip') || file.type === 'application/zip' || file.type === 'application/x-zip-compressed';
  const isJson = lowerName.endsWith('.json') || file.type === 'application/json';
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (isJson) {
    onProgress?.({ stage: 'parsing', label: 'Reading structured JSON chat…' });
    const rawJson = await file.text();
    const parsed = parseWhatsAppJson(rawJson, file.name);
    return {
      id,
      sourceFilename: file.name,
      fileSizeBytes: file.size,
      loadedAt: Date.now(),
      mediaStore: createEmptyMediaStore(),
      ...parsed,
    };
  }

  if (!isZip) {
    onProgress?.({ stage: 'parsing', label: 'Reading chat transcript…' });
    const rawText = await file.text();
    const parsed = parseWhatsAppText(rawText, file.name, null);
    return {
      id,
      sourceFilename: file.name,
      fileSizeBytes: file.size,
      loadedAt: Date.now(),
      mediaStore: createEmptyMediaStore(),
      ...parsed,
    };
  }

  onProgress?.({ stage: 'reading', label: 'Opening archive…' });
  const zip = await JSZip.loadAsync(file);

  const entries: Array<{ path: string; size: number }> = [];
  const txtCandidates: Array<{ path: string; size: number }> = [];

  zip.forEach((relativePath, entry) => {
    if (entry.dir) return;
    // Skip macOS metadata files
    if (relativePath.startsWith('__MACOSX/') || relativePath.endsWith('.DS_Store')) return;
    const size = getZipEntryUncompressedSize(entry);
    entries.push({ path: relativePath, size });
    if (relativePath.toLowerCase().endsWith('.txt')) {
      txtCandidates.push({ path: relativePath, size });
    }
  });

  if (txtCandidates.length === 0) {
    throw new Error('No WhatsApp chat (.txt) file was found inside this archive.');
  }

  // Prefer `_chat.txt` (iOS) or `WhatsApp Chat*.txt` (Android) or largest .txt
  txtCandidates.sort((a, b) => {
    const score = (p: string) => {
      const base = (p.split('/').pop() ?? p).toLowerCase();
      if (base === '_chat.txt') return 3;
      if (base.startsWith('whatsapp chat')) return 2;
      return 1;
    };
    const diff = score(b.path) - score(a.path);
    return diff !== 0 ? diff : b.size - a.size;
  });

  onProgress?.({ stage: 'parsing', label: 'Parsing messages…' });
  const chatTxtPath = txtCandidates[0].path;
  const rawText = await zip.file(chatTxtPath)!.async('string');

  onProgress?.({ stage: 'indexing', label: 'Indexing media attachments…' });
  const zipIndex = buildZipEntryIndex(entries);
  const parsed = parseWhatsAppText(rawText, file.name, zipIndex);

  // Sniff magic bytes for extensionless documents (e.g. trailing-dot `DOC-xxxx.` files)
  await Promise.all(
    parsed.documentItems.map(async (msg) => {
      const att = msg.attachment;
      if (!att || att.extension || !att.zipPath) return;
      const entry = zip.file(att.zipPath);
      if (!entry) return;
      try {
        const bytes = await entry.async('uint8array');
        const mime = guessMime(att.zipPath, bytes.slice(0, 8));
        if (mime === 'application/pdf') {
          att.extension = 'pdf';
          att.displayName = `${att.displayName.replace(/\.+$/, '')}.pdf`;
        } else if (mime === 'application/zip') {
          att.extension = 'zip';
        }
      } catch {}
    }),
  );

  const mediaStore = createZipMediaStore(zip, zipIndex.sizes);

  return {
    id,
    sourceFilename: file.name,
    fileSizeBytes: file.size,
    loadedAt: Date.now(),
    mediaStore,
    ...parsed,
  };
}
