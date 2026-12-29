import type {
  AttachmentInfo,
  ChatMessage,
  ChatStats,
  ContactCardInfo,
  LocationInfo,
  MediaKind,
  MessageKind,
  MessageReaction,
  PollInfo,
  ReplyPreview,
  SenderStats,
  TimelineItem,
} from './types';

// WhatsApp sender palette (readable on both light & dark bubbles)
export const SENDER_COLORS = [
  '#029e74',
  '#1e88e5',
  '#d81b60',
  '#f57c00',
  '#8e24aa',
  '#00897b',
  '#5e35b1',
  '#e53935',
  '#039be5',
  '#6d4c41',
];

export function getSenderColor(sender: string, index = 0): string {
  let hash = 0;
  for (let i = 0; i < sender.length; i++) {
    hash = (hash * 31 + sender.charCodeAt(i)) | 0;
  }
  const paletteIndex = index >= 0 ? index % SENDER_COLORS.length : Math.abs(hash) % SENDER_COLORS.length;
  return SENDER_COLORS[paletteIndex];
}

// Strip invisible BiDi directional formatting characters often emitted by iOS/Android exports
const BIDI_MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

// Android: "29/03/2024, 1:46 pm - Sender: text" (supports narrow NBSP \u202f, 24h, seconds)
const ANDROID_LINE_RE =
  /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[\s\u202f\u00a0]*([AaPp][Mm]))?\s*-\s*(.*)$/;

// iOS: "[29/03/2024, 1:46:12 PM] Sender: text"
const IOS_LINE_RE =
  /^\[(\d{1,2})[./-](\d{1,2})[./-](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[\s\u202f\u00a0]*([AaPp][Mm]))?\]\s*(.*)$/;

// Android attachment line: "<filename> (file attached)" — allows spaces & trailing dot!
const ANDROID_ATTACHED_RE = /^(.+?)\s*\(file attached\)\s*$/i;

// iOS attachment line: "<attached: filename>"
const IOS_ATTACHED_RE = /^<attached:\s*(.+?)>\s*$/i;

const EDITED_MARKER_RE = /\s*<This message was edited>\s*/gi;

const DELETED_PATTERNS = new Set([
  'this message was deleted',
  'this message was deleted.',
  'you deleted this message',
  'you deleted this message.',
]);

const OMITTED_PATTERNS = [
  '<media omitted>',
  'image omitted',
  'video omitted',
  'audio omitted',
  'sticker omitted',
  'gif omitted',
  'document omitted',
  'contact card omitted',
];

const LOCATION_RE = /^location:\s*(https?:\/\/\S+)(.*)$/i;
const URL_RE = /https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*/gi;

// Emoji matching
const EMOJI_SEGMENT_RE =
  /^(?:\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2})$/u;
const EMOJI_EXTRACT_RE =
  /\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\p{Emoji_Modifier})?)*|\p{Regional_Indicator}{2}/gu;

const SYSTEM_HINTS = [
  'messages and calls are end-to-end encrypted',
  'created group',
  'added ',
  'removed ',
  'left',
  'changed the subject',
  'changed this group',
  'changed the group',
  'joined using this group',
  'your security code with',
  'disappearing messages',
  'pinned a message',
  'started a call',
  'turned on disappearing',
  'turned off disappearing',
  'updated the message timer',
  'is a contact',
  'now an admin',
  'no longer an admin',
  'requested to join',
  'message timer',
];

function stripBidi(input: string): string {
  return input.replace(BIDI_MARKS, '');
}

interface RawLineMatch {
  p1: number;
  p2: number;
  year: number;
  hour: number;
  minute: number;
  second: number;
  ampm: string | null;
  rest: string;
}

function matchHeaderLine(line: string): RawLineMatch | null {
  const cleaned = stripBidi(line);
  const m = ANDROID_LINE_RE.exec(cleaned) || IOS_LINE_RE.exec(cleaned);
  if (!m) return null;
  let year = Number(m[3]);
  if (year < 100) year += 2000;
  return {
    p1: Number(m[1]),
    p2: Number(m[2]),
    year,
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: m[6] ? Number(m[6]) : 0,
    ampm: m[7] ? m[7].toLowerCase() : null,
    rest: m[8],
  };
}

function detectDateOrder(lines: string[]): 'DMY' | 'MDY' {
  let dmyEvidence = 0;
  let mdyEvidence = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = matchHeaderLine(lines[i]);
    if (!m) continue;
    if (m.p1 > 12 && m.p2 <= 12) dmyEvidence++;
    if (m.p2 > 12 && m.p1 <= 12) mdyEvidence++;
    if (dmyEvidence >= 3 || mdyEvidence >= 3) break;
  }
  return mdyEvidence > dmyEvidence ? 'MDY' : 'DMY';
}

function buildDate(m: RawLineMatch, order: 'DMY' | 'MDY'): Date {
  const day = order === 'DMY' ? m.p1 : m.p2;
  const month = (order === 'DMY' ? m.p2 : m.p1) - 1;
  let hour = m.hour;
  if (m.ampm === 'pm' && hour < 12) hour += 12;
  if (m.ampm === 'am' && hour === 12) hour = 0;
  return new Date(m.year, month, day, hour, m.minute, m.second);
}

export function formatDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateLabel(d: Date): string {
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatShortDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimeLabel(d: Date): string {
  return d.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function classifyExtension(filename: string): { ext: string; kind: MediaKind } {
  const base = filename.split('/').pop() ?? filename;
  const trimmed = base.replace(/\.+$/, '');
  const dotIdx = base.lastIndexOf('.');
  const ext = dotIdx >= 0 && dotIdx < base.length - 1 ? base.slice(dotIdx + 1).toLowerCase() : '';
  const upper = base.toUpperCase();

  if (ext === 'webp' && (upper.includes('STK-') || upper.includes('STICKER'))) {
    return { ext, kind: 'sticker' };
  }
  if (ext === 'webp') {
    // Most .webp files in WhatsApp exports are stickers
    return { ext, kind: 'sticker' };
  }
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'avif', 'heic'].includes(ext)) {
    return { ext, kind: 'image' };
  }
  if (['mp4', 'mov', 'webm', 'mkv', '3gp', 'm4v'].includes(ext)) {
    return { ext, kind: 'video' };
  }
  if (upper.includes('PTT-') || ['opus', 'ogg', 'oga', 'm4a', 'mp3', 'wav', 'aac', 'amr'].includes(ext)) {
    return { ext: ext || 'opus', kind: 'voice' };
  }
  if (upper.includes('DOC-') || trimmed !== base) {
    return { ext, kind: 'document' };
  }
  return { ext, kind: 'document' };
}

function stripNumericPrefix(filename: string): string {
  const base = filename.split('/').pop() ?? filename;
  // Android WhatsApp exports sometimes prepend random numeric IDs like "1253543360-node unit 4.docx"
  return base.replace(/^\d{6,}-/, '');
}

export function analyzeEmojiOnly(text: string): { isEmojiOnly: boolean; count: number } {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 32) return { isEmojiOnly: false, count: 0 };
  const strippedSpaces = trimmed.replace(/\s+/g, '');
  if (!strippedSpaces) return { isEmojiOnly: false, count: 0 };
  // Use Intl.Segmenter when available for accurate grapheme cluster splitting
  const clusters: string[] = [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const seg of segmenter.segment(strippedSpaces)) {
      clusters.push(seg.segment);
    }
  } else {
    const matched = strippedSpaces.match(EMOJI_EXTRACT_RE);
    if (!matched || matched.join('') !== strippedSpaces) return { isEmojiOnly: false, count: 0 };
    clusters.push(...matched);
  }
  if (clusters.length === 0 || clusters.length > 3) return { isEmojiOnly: false, count: 0 };
  const allEmoji = clusters.every((c) => EMOJI_SEGMENT_RE.test(c));
  return { isEmojiOnly: allEmoji, count: allEmoji ? clusters.length : 0 };
}

function parseVCard(text: string): ContactCardInfo | null {
  if (!/BEGIN:VCARD/i.test(text)) return null;
  const fnMatch = /^FN(?:;[^:]*)?:(.+)$/im.exec(text);
  const nMatch = /^N(?:;[^:]*)?:(.+)$/im.exec(text);
  const name =
    fnMatch?.[1]?.trim() ||
    nMatch?.[1]
      ?.split(';')
      .filter(Boolean)
      .reverse()
      .join(' ')
      .trim() ||
    'Shared contact';
  const phones: string[] = [];
  const telRe = /^TEL(?:;[^:]*)?:(.+)$/gim;
  let m: RegExpExecArray | null;
  while ((m = telRe.exec(text)) !== null) {
    const num = m[1].trim();
    if (num && !phones.includes(num)) phones.push(num);
  }
  return { name, phones };
}

function parsePoll(text: string): PollInfo | null {
  const trimmed = text.trim();
  if (!/^POLL:\s*/i.test(trimmed)) return null;
  const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
  let question = lines[0].replace(/^POLL:\s*/i, '').trim();
  let startIdx = 1;
  if (!question && lines.length > 1 && !/^OPTION:/i.test(lines[1])) {
    question = lines[1];
    startIdx = 2;
  }
  const options: PollInfo['options'] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const optLine = lines[i].replace(/^OPTION:\s*/i, '').trim();
    const voteMatch = /^(.*?)\s*\((\d+)\s*votes?\)\s*$/i.exec(optLine);
    if (voteMatch) {
      options.push({ text: voteMatch[1].trim(), votes: Number(voteMatch[2]) });
    } else if (optLine) {
      options.push({ text: optLine, votes: 0 });
    }
  }
  return options.length > 0 ? { question: question || 'Poll', options } : null;
}

function extractLocation(text: string): LocationInfo | null {
  const m = LOCATION_RE.exec(text.trim());
  if (!m) return null;
  const url = m[1];
  const coordMatch = /[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url);
  return {
    url,
    lat: coordMatch ? Number(coordMatch[1]) : null,
    lng: coordMatch ? Number(coordMatch[2]) : null,
  };
}

export function extractLinks(text: string): string[] {
  const matches = text.match(URL_RE);
  if (!matches) return [];
  return matches.map((u) => u.replace(/[.,;:!?]+$/, ''));
}

function isLikelySystemMessage(rest: string): boolean {
  const lower = rest.toLowerCase();
  if (SYSTEM_HINTS.some((hint) => lower.includes(hint))) {
    // Guard against normal messages containing "added " after a colon
    const colonIdx = rest.indexOf(': ');
    if (colonIdx === -1) return true;
    // Encryption notice never has a sender colon unless rare
    if (lower.includes('messages and calls are end-to-end encrypted')) return true;
    return false;
  }
  return false;
}

function cleanChatTitle(sourceFilename: string): string {
  const withoutExt = sourceFilename.replace(/\.(zip|txt)$/i, '');
  const stripped = withoutExt.replace(/^WhatsApp Chat (?:with|-)\s*/i, '');
  return stripped.trim() || withoutExt;
}

export interface ZipEntryIndex {
  /** Exact path -> size bytes */
  sizes: Map<string, number>;
  /** Basename -> exact zip path */
  byBasename: Map<string, string>;
  /** Lowercased basename -> exact zip path */
  byLowerBasename: Map<string, string>;
}

export function buildZipEntryIndex(entries: Array<{ path: string; size: number }>): ZipEntryIndex {
  const sizes = new Map<string, number>();
  const byBasename = new Map<string, string>();
  const byLowerBasename = new Map<string, string>();
  for (const { path, size } of entries) {
    sizes.set(path, size);
    const base = path.split('/').pop() ?? path;
    if (!byBasename.has(base)) byBasename.set(base, path);
    const lower = base.toLowerCase();
    if (!byLowerBasename.has(lower)) byLowerBasename.set(lower, path);
  }
  return { sizes, byBasename, byLowerBasename };
}

function resolveAttachmentPath(filename: string, index: ZipEntryIndex | null): string | null {
  if (!index) return null;
  if (index.sizes.has(filename)) return filename;
  if (index.byBasename.has(filename)) return index.byBasename.get(filename)!;
  const lower = filename.toLowerCase();
  if (index.byLowerBasename.has(lower)) return index.byLowerBasename.get(lower)!;
  // Also try matching trailing-dot variants (e.g. ".pdf" vs ".")
  const trimmed = filename.replace(/\.+$/, '');
  if (trimmed !== filename) {
    if (index.byBasename.has(trimmed)) return index.byBasename.get(trimmed)!;
    if (index.byLowerBasename.has(trimmed.toLowerCase())) {
      return index.byLowerBasename.get(trimmed.toLowerCase())!;
    }
  }
  return null;
}

export interface ParseResult {
  title: string;
  isGroup: boolean;
  participants: string[];
  defaultMeSender: string | null;
  messages: ChatMessage[];
  timeline: TimelineItem[];
  mediaItems: ChatMessage[];
  audioItems: ChatMessage[];
  documentItems: ChatMessage[];
  stickerItems: Array<{
    zipPath: string;
    filename: string;
    count: number;
    lastMessageId: number;
    bySender: Record<string, { count: number; lastMessageId: number }>;
  }>;
  linkItems: Array<{ url: string; message: ChatMessage }>;
  dateIndexMap: Map<string, number>;
  stats: ChatStats;
  dateOrder: 'DMY' | 'MDY';
}

export function parseWhatsAppText(
  rawText: string,
  sourceFilename: string,
  zipIndex: ZipEntryIndex | null,
): ParseResult {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const dateOrder = detectDateOrder(lines);

  interface DraftEntry {
    timestamp: Date;
    sender: string | null;
    rawLines: string[];
    isSystem: boolean;
  }

  const drafts: DraftEntry[] = [];

  for (const line of lines) {
    const m = matchHeaderLine(line);
    if (m) {
      const timestamp = buildDate(m, dateOrder);
      const rest = m.rest;
      // Check if it's a system line vs sender: message
      const colonIdx = rest.indexOf(': ');
      if (colonIdx === -1 || isLikelySystemMessage(rest)) {
        // Also handle rare "Sender:" with empty body (e.g. trailing colon)
        if (rest.endsWith(':') && !isLikelySystemMessage(rest)) {
          drafts.push({
            timestamp,
            sender: rest.slice(0, -1).trim(),
            rawLines: [''],
            isSystem: false,
          });
        } else {
          drafts.push({
            timestamp,
            sender: null,
            rawLines: [rest],
            isSystem: true,
          });
        }
      } else {
        const sender = rest.slice(0, colonIdx).trim();
        const body = rest.slice(colonIdx + 2);
        drafts.push({
          timestamp,
          sender,
          rawLines: [body],
          isSystem: false,
        });
      }
    } else if (drafts.length > 0) {
      drafts[drafts.length - 1].rawLines.push(stripBidi(line));
    }
  }

  const senderOrder: string[] = [];
  const senderSet = new Set<string>();
  const messages: ChatMessage[] = [];
  const stickerCounts = new Map<
    string,
    {
      zipPath: string;
      filename: string;
      count: number;
      lastMessageId: number;
      bySender: Record<string, { count: number; lastMessageId: number }>;
    }
  >();
  const mediaItems: ChatMessage[] = [];
  const audioItems: ChatMessage[] = [];
  const documentItems: ChatMessage[] = [];
  const linkItems: Array<{ url: string; message: ChatMessage }> = [];

  let missingFilesCount = 0;

  for (let i = 0; i < drafts.length; i++) {
    const draft = drafts[i];
    // Trim trailing completely empty lines that often appear between messages
    const entryLines = [...draft.rawLines];
    while (entryLines.length > 1 && entryLines[entryLines.length - 1] === '') {
      entryLines.pop();
    }

    const firstLine = entryLines[0] ?? '';
    const dateKey = formatDateKey(draft.timestamp);
    const timeLabel = formatTimeLabel(draft.timestamp);

    if (draft.sender && !senderSet.has(draft.sender)) {
      senderSet.add(draft.sender);
      senderOrder.push(draft.sender);
    }

    if (draft.isSystem) {
      const text = entryLines.join('\n').trim();
      if (!text) continue;
      messages.push({
        id: messages.length,
        timestamp: draft.timestamp,
        dateKey,
        timeLabel,
        sender: null,
        text,
        kind: 'system',
        edited: false,
        isEmojiOnly: false,
        emojiCount: 0,
        attachment: null,
        location: null,
        links: [],
        isFirstInGroup: true,
        isLastInGroup: true,
      });
      continue;
    }

    let kind: MessageKind = 'text';
    let edited = false;
    let attachment: AttachmentInfo | null = null;
    let location: LocationInfo | null = null;
    let contactCard: ContactCardInfo | undefined;
    let poll: PollInfo | undefined;
    let bodyText = '';
    let callInfo: ChatMessage['callInfo'];

    // Check attachment on first line (Android or iOS)
    const attachedMatch = ANDROID_ATTACHED_RE.exec(firstLine) || IOS_ATTACHED_RE.exec(firstLine);
    if (attachedMatch) {
      kind = 'media';
      const filename = attachedMatch[1].trim();
      const zipPath = resolveAttachmentPath(filename, zipIndex);
      const { ext, kind: mediaKind } = classifyExtension(filename);
      const captionLines = entryLines.slice(1);
      bodyText = captionLines.join('\n').trim();
      if (EDITED_MARKER_RE.test(bodyText)) {
        edited = true;
        bodyText = bodyText.replace(EDITED_MARKER_RE, ' ').trim();
      }
      const sizeBytes = zipPath && zipIndex ? (zipIndex.sizes.get(zipPath) ?? null) : null;
      const missing = !zipPath;
      if (missing) missingFilesCount++;

      // For documents, WhatsApp Android often puts the real display name on the caption line!
      let displayName = stripNumericPrefix(filename);
      if (mediaKind === 'document' && bodyText && !bodyText.includes('\n')) {
        displayName = bodyText;
        bodyText = '';
      }

      attachment = {
        filename,
        zipPath,
        displayName,
        extension: ext,
        kind: mediaKind,
        sizeBytes,
        missing,
      };
    } else {
      bodyText = entryLines.join('\n');
      if (EDITED_MARKER_RE.test(bodyText)) {
        edited = true;
        bodyText = bodyText.replace(EDITED_MARKER_RE, ' ').trim();
      }
      const trimmedLower = bodyText.trim().toLowerCase();
      const firstLineLower = firstLine.trim().toLowerCase();

      if (DELETED_PATTERNS.has(trimmedLower)) {
        kind = 'deleted';
        bodyText = bodyText.trim();
      } else if (OMITTED_PATTERNS.some((p) => firstLineLower === p)) {
        kind = 'omitted';
        bodyText = entryLines.slice(1).join('\n').trim();
        if (EDITED_MARKER_RE.test(bodyText)) {
          edited = true;
          bodyText = bodyText.replace(EDITED_MARKER_RE, ' ').trim();
        }
      } else if (trimmedLower === 'null') {
        kind = 'view_once';
        bodyText = '';
      } else if (trimmedLower === 'missed voice call' || trimmedLower === 'missed video call') {
        kind = 'call';
        callInfo = {
          video: trimmedLower.includes('video'),
          missed: true,
        };
      } else if (trimmedLower === 'voice call' || trimmedLower === 'video call') {
        kind = 'call';
        callInfo = {
          video: trimmedLower.includes('video'),
          missed: false,
        };
      } else {
        const loc = extractLocation(bodyText);
        if (loc) {
          kind = 'location';
          location = loc;
        } else {
          const card = parseVCard(bodyText);
          if (card) {
            kind = 'contact';
            contactCard = card;
          } else {
            const parsedPoll = parsePoll(bodyText);
            if (parsedPoll) {
              kind = 'poll';
              poll = parsedPoll;
            }
          }
        }
      }
    }

    const links = kind === 'text' || (kind === 'media' && bodyText) ? extractLinks(bodyText) : [];
    const emojiCheck = kind === 'text' && !links.length ? analyzeEmojiOnly(bodyText) : { isEmojiOnly: false, count: 0 };

    const msg: ChatMessage = {
      id: messages.length,
      timestamp: draft.timestamp,
      dateKey,
      timeLabel,
      sender: draft.sender,
      text: bodyText,
      kind,
      edited,
      isEmojiOnly: emojiCheck.isEmojiOnly,
      emojiCount: emojiCheck.count,
      attachment,
      location,
      contactCard,
      poll,
      links,
      callInfo,
      isFirstInGroup: true,
      isLastInGroup: true,
    };

    messages.push(msg);

    if (attachment && !attachment.missing && attachment.zipPath) {
      if (attachment.kind === 'image' || attachment.kind === 'video') {
        mediaItems.push(msg);
      } else if (attachment.kind === 'voice') {
        audioItems.push(msg);
      } else if (attachment.kind === 'document') {
        documentItems.push(msg);
      } else if (attachment.kind === 'sticker') {
        const existing = stickerCounts.get(attachment.zipPath);
        if (existing) {
          existing.count++;
          existing.lastMessageId = msg.id;
          if (msg.sender) {
            const cur = existing.bySender[msg.sender];
            if (cur) {
              cur.count++;
              cur.lastMessageId = msg.id;
            } else {
              existing.bySender[msg.sender] = { count: 1, lastMessageId: msg.id };
            }
          }
        } else {
          const bySender: Record<string, { count: number; lastMessageId: number }> = {};
          if (msg.sender) {
            bySender[msg.sender] = { count: 1, lastMessageId: msg.id };
          }
          stickerCounts.set(attachment.zipPath, {
            zipPath: attachment.zipPath,
            filename: attachment.filename,
            count: 1,
            lastMessageId: msg.id,
            bySender,
          });
        }
      }
    }

    for (const url of links) {
      linkItems.push({ url, message: msg });
    }
  }

  return finalizeParsedChat(
    messages,
    senderOrder,
    sourceFilename,
    zipIndex,
    dateOrder,
    mediaItems,
    audioItems,
    documentItems,
    stickerCounts,
    linkItems,
    missingFilesCount,
  );
}

const GROUP_WINDOW_MS = 2 * 60 * 1000; // 2 minutes — matches conversational flow

export function finalizeParsedChat(
  messages: ChatMessage[],
  senderOrder: string[],
  sourceFilename: string,
  zipIndex: ZipEntryIndex | null,
  dateOrder: 'DMY' | 'MDY',
  mediaItems: ChatMessage[],
  audioItems: ChatMessage[],
  documentItems: ChatMessage[],
  stickerCounts: Map<
    string,
    {
      zipPath: string;
      filename: string;
      count: number;
      lastMessageId: number;
      bySender: Record<string, { count: number; lastMessageId: number }>;
    }
  >,
  linkItems: Array<{ url: string; message: ChatMessage }>,
  missingFilesCount: number,
  explicitTitle?: string,
): ParseResult {
  // Compute grouping flags (same sender, same day, within 2 min) & build timeline
  const timeline: TimelineItem[] = [];
  const dateIndexMap = new Map<string, number>();
  let lastDateKey = '';

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const prev = i > 0 ? messages[i - 1] : null;
    const next = i < messages.length - 1 ? messages[i + 1] : null;

    if (msg.dateKey !== lastDateKey) {
      lastDateKey = msg.dateKey;
      dateIndexMap.set(msg.dateKey, timeline.length);
      timeline.push({
        type: 'date',
        key: `date-${msg.dateKey}`,
        dateKey: msg.dateKey,
        label: formatDateLabel(msg.timestamp),
      });
    }

    const samePrevSender =
      msg.kind !== 'system' &&
      prev !== null &&
      prev.kind !== 'system' &&
      prev.sender === msg.sender &&
      prev.dateKey === msg.dateKey &&
      Math.abs(msg.timestamp.getTime() - prev.timestamp.getTime()) <= GROUP_WINDOW_MS;
    const sameNextSender =
      msg.kind !== 'system' &&
      next !== null &&
      next.kind !== 'system' &&
      next.sender === msg.sender &&
      next.dateKey === msg.dateKey &&
      Math.abs(next.timestamp.getTime() - msg.timestamp.getTime()) <= GROUP_WINDOW_MS;

    msg.isFirstInGroup = !samePrevSender;
    msg.isLastInGroup = !sameNextSender;

    timeline.push({
      type: 'message',
      key: `msg-${msg.id}`,
      message: msg,
    });
  }

  const title = explicitTitle?.trim() || cleanChatTitle(sourceFilename);
  let defaultMeSender: string | null = null;
  if (senderOrder.length === 2) {
    const titleLower = title.toLowerCase();
    if (senderOrder[0].toLowerCase() === titleLower) {
      defaultMeSender = senderOrder[1];
    } else if (senderOrder[1].toLowerCase() === titleLower) {
      defaultMeSender = senderOrder[0];
    } else {
      defaultMeSender = senderOrder[0];
    }
  } else if (senderOrder.length === 1) {
    defaultMeSender = senderOrder[0];
  } else if (senderOrder.length > 2) {
    const you = senderOrder.find((s) => s.toLowerCase() === 'you');
    defaultMeSender = you ?? senderOrder[0];
  }

  const senderStatsMap = new Map<string, SenderStats>();
  senderOrder.forEach((s, idx) => {
    senderStatsMap.set(s, {
      sender: s,
      count: 0,
      words: 0,
      mediaCount: 0,
      stickerCount: 0,
      voiceCount: 0,
      imageCount: 0,
      videoCount: 0,
      documentCount: 0,
      deletedCount: 0,
      hourlyCounts: Array(24).fill(0),
      weekdayCounts: Array(7).fill(0),
      topEmojis: [],
      color: getSenderColor(s, idx),
    });
  });

  const hourlyCounts = Array(24).fill(0);
  const weekdayCounts = Array(7).fill(0);
  const dateCountMap = new Map<string, number>();
  const emojiFreq = new Map<string, number>();
  const senderEmojiFreq = new Map<string, Map<string, number>>();
  let totalWords = 0;
  let totalMedia = 0;
  let systemMessages = 0;
  let totalMessages = 0;

  for (const msg of messages) {
    if (msg.kind === 'system') {
      systemMessages++;
      continue;
    }
    totalMessages++;
    const hour = msg.timestamp.getHours();
    const weekday = msg.timestamp.getDay();
    hourlyCounts[hour]++;
    weekdayCounts[weekday]++;
    dateCountMap.set(msg.dateKey, (dateCountMap.get(msg.dateKey) ?? 0) + 1);

    const sStats = msg.sender ? senderStatsMap.get(msg.sender) : null;
    if (sStats) {
      sStats.count++;
      sStats.hourlyCounts[hour]++;
      sStats.weekdayCounts[weekday]++;
    }

    if (msg.kind === 'deleted' && sStats) sStats.deletedCount++;
    if (msg.attachment) {
      totalMedia++;
      if (sStats) {
        sStats.mediaCount++;
        if (msg.attachment.kind === 'sticker') sStats.stickerCount++;
        else if (msg.attachment.kind === 'voice') sStats.voiceCount++;
        else if (msg.attachment.kind === 'image') sStats.imageCount++;
        else if (msg.attachment.kind === 'video') sStats.videoCount++;
        else if (msg.attachment.kind === 'document') sStats.documentCount++;
      }
    }

    if (msg.text && (msg.kind === 'text' || msg.kind === 'media')) {
      const words = msg.text.trim().split(/\s+/).filter(Boolean).length;
      totalWords += words;
      if (sStats) sStats.words += words;
      const emojis = msg.text.match(EMOJI_EXTRACT_RE);
      if (emojis) {
        let sMap = msg.sender ? senderEmojiFreq.get(msg.sender) : undefined;
        if (msg.sender && !sMap) {
          sMap = new Map<string, number>();
          senderEmojiFreq.set(msg.sender, sMap);
        }
        for (const e of emojis) {
          emojiFreq.set(e, (emojiFreq.get(e) ?? 0) + 1);
          if (sMap) sMap.set(e, (sMap.get(e) ?? 0) + 1);
        }
      }
    }
  }

  const dateCounts = Array.from(dateCountMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, count]) => ({
      dateKey,
      label: formatShortDateLabel(dateKey),
      count,
    }));

  const busiestDay = dateCounts.reduce<{ dateKey: string; label: string; count: number } | null>(
    (best, cur) => (!best || cur.count > best.count ? cur : best),
    null,
  );

  let longestStreakDays = 0;
  let currentStreak = 0;
  let prevDayMs: number | null = null;
  for (const dc of dateCounts) {
    const [y, m, d] = dc.dateKey.split('-').map(Number);
    const ms = new Date(y, m - 1, d).getTime();
    if (prevDayMs !== null && Math.round((ms - prevDayMs) / 86_400_000) === 1) {
      currentStreak++;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > longestStreakDays) longestStreakDays = currentStreak;
    prevDayMs = ms;
  }

  const topEmojis = Array.from(emojiFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([emoji, count]) => ({ emoji, count }));

  for (const sStats of senderStatsMap.values()) {
    const sMap = senderEmojiFreq.get(sStats.sender);
    if (sMap) {
      sStats.topEmojis = Array.from(sMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([emoji, count]) => ({ emoji, count }));
    }
  }

  const firstMsg = messages.find((m) => m.kind !== 'system') ?? messages[0] ?? null;
  const lastMsg = [...messages].reverse().find((m) => m.kind !== 'system') ?? messages[messages.length - 1] ?? null;
  const uniqueFilesInZip = zipIndex ? Math.max(0, zipIndex.sizes.size - 1) : 0;

  const stats: ChatStats = {
    totalMessages,
    systemMessages,
    dateCount: dateCounts.length,
    firstDate: firstMsg?.timestamp ?? null,
    lastDate: lastMsg?.timestamp ?? null,
    busiestDay,
    hourlyCounts,
    weekdayCounts,
    topEmojis,
    totalWords,
    totalLinks: linkItems.length,
    totalMedia,
    uniqueFilesInZip,
    missingFilesCount,
    longestStreakDays,
    senderStats: Array.from(senderStatsMap.values()).sort((a, b) => b.count - a.count),
    dateCounts,
  };

  const stickerItems = Array.from(stickerCounts.values()).sort((a, b) => b.count - a.count);

  return {
    title,
    isGroup: senderOrder.length > 2,
    participants: senderOrder,
    defaultMeSender,
    messages,
    timeline,
    mediaItems,
    audioItems,
    documentItems,
    stickerItems,
    linkItems,
    dateIndexMap,
    stats,
    dateOrder,
  };
}

/**
 * Parses structured JSON WhatsApp exports (e.g. from browser extensions or companion scripts)
 * that preserve `replyTo` / `quoted` references and emoji `reactions`.
 */
export function parseWhatsAppJson(rawJson: string, sourceFilename: string): ParseResult {
  const data = JSON.parse(rawJson) as unknown;
  const rawList: Array<Record<string, unknown>> = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { messages?: unknown[] }).messages)
      ? ((data as { messages: Array<Record<string, unknown>> }).messages)
      : [];

  if (rawList.length === 0) {
    throw new Error('No messages array found inside this JSON file.');
  }

  const explicitTitle =
    !Array.isArray(data) && data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
      ? (data as { title: string }).title
      : undefined;

  const senderOrder: string[] = [];
  const senderSet = new Set<string>();
  const messages: ChatMessage[] = [];
  const linkItems: Array<{ url: string; message: ChatMessage }> = [];
  const externalIdToMsg = new Map<string, ChatMessage>();

  // First pass: construct ChatMessage objects
  const pendingReplies: Array<{ msg: ChatMessage; rawReply: unknown }> = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rawSender = item.sender ?? item.author ?? item.from ?? null;
    const sender = typeof rawSender === 'string' && rawSender.trim() ? rawSender.trim() : null;
    const isSystem = Boolean(item.isSystem || item.type === 'system' || !sender);
    const rawText = item.text ?? item.body ?? item.message ?? '';
    const text = typeof rawText === 'string' ? stripBidi(rawText) : '';
    const rawTs = item.timestamp ?? item.date ?? item.time;
    let timestamp = new Date();
    if (typeof rawTs === 'number') {
      timestamp = new Date(rawTs < 1e12 ? rawTs * 1000 : rawTs);
    } else if (typeof rawTs === 'string') {
      const parsed = new Date(rawTs);
      if (!Number.isNaN(parsed.getTime())) timestamp = parsed;
    }

    if (sender && !isSystem && !senderSet.has(sender)) {
      senderSet.add(sender);
      senderOrder.push(sender);
    }

    // Parse optional reactions (array of { emoji, count?, sender?/senders? } or Record<emoji, count>)
    let reactions: MessageReaction[] | undefined;
    if (Array.isArray(item.reactions) && item.reactions.length > 0) {
      const grouped = new Map<string, { count: number; senders: string[] }>();
      for (const r of item.reactions) {
        if (!r || typeof r !== 'object') continue;
        const ro = r as Record<string, unknown>;
        const emoji = typeof ro.emoji === 'string' ? ro.emoji : '';
        if (!emoji) continue;
        const inc = typeof ro.count === 'number' && ro.count > 0 ? ro.count : 1;
        const g = grouped.get(emoji) ?? { count: 0, senders: [] };
        g.count += inc;
        if (typeof ro.sender === 'string') g.senders.push(ro.sender);
        if (Array.isArray(ro.senders)) {
          for (const s of ro.senders) if (typeof s === 'string') g.senders.push(s);
        }
        grouped.set(emoji, g);
      }
      if (grouped.size > 0) {
        reactions = Array.from(grouped.entries()).map(([emoji, g]) => ({
          emoji,
          count: g.count,
          senders: g.senders.length > 0 ? g.senders : undefined,
        }));
      }
    } else if (item.reactions && typeof item.reactions === 'object') {
      const entries = Object.entries(item.reactions as Record<string, unknown>);
      const parsed = entries
        .filter(([, v]) => typeof v === 'number' && v > 0)
        .map(([emoji, count]) => ({ emoji, count: count as number }));
      if (parsed.length > 0) reactions = parsed;
    }

    const links = !isSystem ? extractLinks(text) : [];
    const emojiCheck = !isSystem && !links.length ? analyzeEmojiOnly(text) : { isEmojiOnly: false, count: 0 };

    const msg: ChatMessage = {
      id: messages.length,
      timestamp,
      dateKey: formatDateKey(timestamp),
      timeLabel: formatTimeLabel(timestamp),
      sender: isSystem ? null : sender,
      text,
      kind: isSystem ? 'system' : 'text',
      edited: Boolean(item.edited),
      reactions,
      isEmojiOnly: emojiCheck.isEmojiOnly,
      emojiCount: emojiCheck.count,
      attachment: null,
      location: null,
      links,
      isFirstInGroup: true,
      isLastInGroup: true,
    };

    messages.push(msg);
    if (item.id !== undefined && item.id !== null) {
      externalIdToMsg.set(String(item.id), msg);
    }
    const rawReply = item.replyTo ?? item.reply_to ?? item.quoted ?? item.quotedMessage;
    if (rawReply !== undefined && rawReply !== null) {
      pendingReplies.push({ msg, rawReply });
    }
    for (const url of links) {
      linkItems.push({ url, message: msg });
    }
  }

  // Second pass: resolve replyTo previews (by ID reference or inline { sender, text })
  for (const { msg, rawReply } of pendingReplies) {
    let preview: ReplyPreview | undefined;
    if (typeof rawReply === 'string' || typeof rawReply === 'number') {
      const target = externalIdToMsg.get(String(rawReply));
      if (target) {
        preview = {
          messageId: target.id,
          sender: target.sender ?? 'Contact',
          text: target.text || (target.attachment?.displayName ?? 'Message'),
        };
      }
    } else if (typeof rawReply === 'object') {
      const ro = rawReply as Record<string, unknown>;
      const refId = ro.id ?? ro.messageId ?? ro.message_id;
      const target = refId !== undefined ? externalIdToMsg.get(String(refId)) : undefined;
      const qSender =
        (typeof ro.sender === 'string' && ro.sender) ||
        (typeof ro.author === 'string' && ro.author) ||
        target?.sender ||
        'Message';
      const qText =
        (typeof ro.text === 'string' && ro.text) ||
        (typeof ro.body === 'string' && ro.body) ||
        target?.text ||
        '';
      if (qText || target) {
        preview = {
          messageId: target?.id,
          sender: qSender,
          text: qText,
        };
      }
    }
    if (preview) msg.replyTo = preview;
  }

  return finalizeParsedChat(
    messages,
    senderOrder,
    sourceFilename.replace(/\.json$/i, ''),
    null,
    'DMY',
    [],
    [],
    [],
    new Map(),
    linkItems,
    0,
    explicitTitle,
  );
}
