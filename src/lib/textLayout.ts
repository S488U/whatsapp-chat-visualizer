import {
  clearCache,
  layout,
  layoutWithLines,
  prepare,
  prepareWithSegments,
  type PreparedText,
} from '@chenglou/pretext';
import type { ChatMessage } from './types';

/**
 * Single source of truth for chat typography metrics shared between
 * CSS (via index.css vars), Pretext virtualizer height estimation,
 * and the 2x Retina PNG Canvas exporter.
 */
export const CHAT_FONT_FAMILY =
  "'Segoe UI', 'Roboto', 'Helvetica Neue', Helvetica, Arial, sans-serif";
export const CHAT_BODY_FONT_SIZE = 14.2;
export const CHAT_BODY_LINE_HEIGHT = 19.6; // 14.2 * 1.38
export const CHAT_BODY_FONT = `${CHAT_BODY_FONT_SIZE}px ${CHAT_FONT_FAMILY}`;
export const CHAT_SYSTEM_FONT = `12px ${CHAT_FONT_FAMILY}`;
export const CHAT_SYSTEM_LINE_HEIGHT = 16.2; // 12 * 1.35

export const PNG_BODY_FONT_SIZE = 14.5;
export const PNG_BODY_LINE_HEIGHT = 20;
export const PNG_BODY_FONT = `${PNG_BODY_FONT_SIZE}px ${CHAT_FONT_FAMILY}`;
export const PNG_REPLY_FONT = `12px ${CHAT_FONT_FAMILY}`;
export const PNG_REPLY_LINE_HEIGHT = 16;
export const PNG_SENDER_FONT = `600 12px ${CHAT_FONT_FAMILY}`;
export const PNG_META_FONT = `11px ${CHAT_FONT_FAMILY}`;

// Cache prepared handles so resize & virtual scroll only run cheap arithmetic layout()
const bodyPrepCache = new Map<string, PreparedText>();
const systemPrepCache = new Map<string, PreparedText>();
const MAX_CACHE_ENTRIES = 6000;

function getOrPrepare(
  cache: Map<string, PreparedText>,
  text: string,
  font: string,
): PreparedText {
  const existing = cache.get(text);
  if (existing) return existing;
  if (cache.size >= MAX_CACHE_ENTRIES) {
    cache.clear();
  }
  const handle = prepare(text, font, { whiteSpace: 'pre-wrap' });
  cache.set(text, handle);
  return handle;
}

export function clearTextLayoutCache() {
  bodyPrepCache.clear();
  systemPrepCache.clear();
  clearCache();
}

function measureHeightSafe(
  text: string,
  maxWidth: number,
  font: string,
  lineHeight: number,
  cache: Map<string, PreparedText>,
): number {
  const safeWidth = Math.max(80, maxWidth);
  if (typeof document === 'undefined') {
    const charsPerLine = Math.max(12, Math.floor(safeWidth / 7.6));
    const lines = text
      .split('\n')
      .reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / charsPerLine)), 0);
    return lines * lineHeight;
  }
  const prepared = getOrPrepare(cache, text, font);
  return layout(prepared, safeWidth, lineHeight).height;
}

/**
 * Estimates exact pixel height for a timeline message row using Pretext
 * arithmetic (zero DOM reflow) synced to our CSS bubble typography.
 */
export function estimateMessageRowHeight(
  msg: ChatMessage,
  containerWidth: number,
  isGroup: boolean,
  isOutgoing: boolean,
): number {
  const rowGap = msg.isFirstInGroup ? 10 : 3;
  const reactionExtra = msg.reactions?.length ? 14 : 0;

  if (msg.kind === 'system') {
    const maxSysW = Math.max(160, containerWidth * 0.85 - 24);
    const h = measureHeightSafe(
      msg.text,
      maxSysW,
      CHAT_SYSTEM_FONT,
      CHAT_SYSTEM_LINE_HEIGHT,
      systemPrepCache,
    );
    return Math.ceil(h + 24);
  }

  // Max bubble width mirrors MessageBubble responsive Tailwind rules
  const isWide = containerWidth >= 1280;
  const isMedium = containerWidth >= 640;
  const maxBubbleRatio = isWide ? 0.68 : isMedium ? 0.74 : 0.9;
  const sidePadding = isWide ? containerWidth * 0.12 : isMedium ? containerWidth * 0.1 : 20;
  const maxBubbleW = Math.max(160, (containerWidth - sidePadding) * maxBubbleRatio);
  const bubbleTextMaxW = Math.max(120, maxBubbleW - 28); // px-3.5 = 14px each side

  const groupHeaderH = !isOutgoing && isGroup && msg.isFirstInGroup ? 18 : 0;
  const replyCardH = msg.replyTo ? 54 : 0;
  const chrome = rowGap + reactionExtra + groupHeaderH + replyCardH;

  if (msg.kind === 'media' && msg.attachment) {
    switch (msg.attachment.kind) {
      case 'sticker':
        return chrome + (isMedium ? 186 : 160);
      case 'voice':
        return chrome + 68;
      case 'document': {
        const capH = msg.text
          ? measureHeightSafe(msg.text, Math.min(280, bubbleTextMaxW), CHAT_BODY_FONT, CHAT_BODY_LINE_HEIGHT, bodyPrepCache) + 6
          : 0;
        return chrome + 92 + Math.ceil(capH);
      }
      case 'image':
      case 'video': {
        const baseMediaH = msg.attachment.zipPath ? 248 : 36;
        const capH = msg.text
          ? measureHeightSafe(msg.text, Math.min(300, bubbleTextMaxW), CHAT_BODY_FONT, CHAT_BODY_LINE_HEIGHT, bodyPrepCache) + 16
          : 0;
        return chrome + baseMediaH + Math.ceil(capH);
      }
    }
  }

  if (msg.kind === 'location') return chrome + 190;
  if (msg.kind === 'contact') return chrome + 88;
  if (msg.kind === 'poll' && msg.poll) {
    return chrome + 64 + msg.poll.options.length * 28;
  }
  if (msg.kind === 'call') return chrome + 58;
  if (msg.kind === 'deleted' || msg.kind === 'view_once') return chrome + 38;
  if (msg.kind === 'omitted') {
    const capH = msg.text
      ? measureHeightSafe(msg.text, bubbleTextMaxW, CHAT_BODY_FONT, CHAT_BODY_LINE_HEIGHT, bodyPrepCache) + 6
      : 0;
    return chrome + 42 + Math.ceil(capH);
  }

  // Jumbo 1–3 emoji bubble
  if (msg.isEmojiOnly) {
    const emojiH = msg.emojiCount === 1 ? 56 : msg.emojiCount === 2 ? 48 : 40;
    return chrome + emojiH + 28;
  }

  // Reserve inline trailing timestamp spacer width so line wraps match DOM closely
  const spacerW = isOutgoing ? (msg.edited ? 104 : 74) : msg.edited ? 86 : 54;
  const textWithSpacer = `${msg.text}${'\u00a0'.repeat(Math.ceil(spacerW / 4.2))}`;
  const textH = measureHeightSafe(
    textWithSpacer,
    bubbleTextMaxW,
    CHAT_BODY_FONT,
    CHAT_BODY_LINE_HEIGHT,
    bodyPrepCache,
  );
  // pt-[7px] + pb-[8px] = 15px vertical bubble padding
  return Math.ceil(chrome + textH + 15);
}

/**
 * Pixel-accurate multiline text wrapper powered by Pretext for the 2x PNG Canvas exporter.
 * Handles multilingual scripts (Malayalam, Hindi, Arabic, CJK), emoji grapheme clusters,
 * ZWJ sequences, and long URLs identically to the browser font engine.
 */
export function wrapTextForCanvas(
  text: string,
  maxWidth: number,
  font: string,
  lineHeight: number,
): { lines: string[]; maxLineWidth: number; height: number } {
  const safeW = Math.max(40, maxWidth);
  const prepared = prepareWithSegments(text, font, { whiteSpace: 'pre-wrap' });
  const result = layoutWithLines(prepared, safeW, lineHeight);
  let maxLineWidth = 0;
  const lines = result.lines.map((line) => {
    if (line.width > maxLineWidth) maxLineWidth = line.width;
    return line.text;
  });
  return {
    lines: lines.length > 0 ? lines : [''],
    maxLineWidth,
    height: result.height,
  };
}
