import type { ChatMessage, MediaStore } from './types';
import { formatShortDateLabel } from './whatsappParser';

export interface RenderPngOptions {
  messages: ChatMessage[];
  title: string;
  isGroup: boolean;
  meSender: string | null;
  theme: 'dark' | 'light';
  showHeader: boolean;
  nameOf: (raw: string | null | undefined) => string;
  getSenderColor: (raw: string) => string;
  mediaStore: MediaStore;
}

const PALETTES = {
  dark: {
    bg: '#0b1014',
    headerBg: '#12181c',
    border: '#1f2930',
    bubbleIn: '#1f272a',
    bubbleOut: '#134d37',
    innerIn: '#151b1f',
    innerOut: '#0e3f2d',
    text: '#f2f5f7',
    metaIn: '#8e9ba2',
    metaOut: '#a3c2b5',
    sub: '#8a969d',
    tick: '#53bdeb',
    brand: '#134d37',
  },
  light: {
    bg: '#f2ece3',
    headerBg: '#ffffff',
    border: '#dfe5e8',
    bubbleIn: '#ffffff',
    bubbleOut: '#d8fdd2',
    innerIn: '#f2f4f5',
    innerOut: '#c5f4be',
    text: '#0f171a',
    metaIn: '#667781',
    metaOut: '#4e6e58',
    sub: '#5f6d75',
    tick: '#53bdeb',
    brand: '#134d37',
  },
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const result: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) {
      result.push('');
      continue;
    }
    const words = para.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        line = test;
      } else {
        if (line) result.push(line);
        // Break overly long single words/URLs
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              result.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
        } else {
          line = word;
        }
      }
    }
    if (line) result.push(line);
  }
  return result.length > 0 ? result : [''];
}

function drawDoubleTick(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // First tick
  ctx.beginPath();
  ctx.moveTo(x, y + 4);
  ctx.lineTo(x + 3, y + 7);
  ctx.lineTo(x + 8.5, y + 1);
  ctx.stroke();
  // Second tick
  ctx.beginPath();
  ctx.moveTo(x + 4.5, y + 4);
  ctx.lineTo(x + 7.5, y + 7);
  ctx.lineTo(x + 13, y + 1);
  ctx.stroke();
  ctx.restore();
}

async function loadImageFromStore(
  mediaStore: MediaStore,
  zipPath: string | null | undefined,
): Promise<HTMLImageElement | null> {
  if (!zipPath) return null;
  const url = await mediaStore.getUrl(zipPath);
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function getFallbackLabel(m: ChatMessage): string {
  if (m.attachment) {
    switch (m.attachment.kind) {
      case 'voice':
        return '🎤 Voice message';
      case 'video':
        return `🎬 Video: ${m.attachment.displayName}`;
      case 'document':
        return `📄 ${m.attachment.displayName}`;
      case 'sticker':
        return 'Sticker';
      default:
        return m.attachment.displayName;
    }
  }
  if (m.kind === 'deleted') return m.text || 'This message was deleted';
  if (m.kind === 'view_once') return '① View once media';
  if (m.kind === 'location') return '📍 Shared location';
  if (m.kind === 'contact' && m.contactCard) {
    return `👤 ${m.contactCard.name}${m.contactCard.phones[0] ? ` (${m.contactCard.phones[0]})` : ''}`;
  }
  if (m.kind === 'poll' && m.poll) {
    return `📊 ${m.poll.question}\n${m.poll.options.map((o) => `• ${o.text} (${o.votes})`).join('\n')}`;
  }
  return m.text;
}

/**
 * Renders one or more selected WhatsApp messages onto a crisp 2x Retina PNG canvas.
 */
export async function renderChatMessagesToPng(
  options: RenderPngOptions,
): Promise<Blob> {
  const { messages, title, isGroup, meSender, theme, showHeader, nameOf, getSenderColor, mediaStore } =
    options;
  const p = PALETTES[theme];
  const dpr = 2;
  const width = 560;
  const padX = 28;
  const headerH = showHeader ? 62 : 0;
  const footerH = 38;
  const maxBubbleW = Math.round(width * 0.78);
  const bubblePadX = 14;
  const bubblePadY = 10;
  const fontBody = '14.5px "Segoe UI", Roboto, system-ui, sans-serif';
  const fontSender = '600 12px "Segoe UI", Roboto, system-ui, sans-serif';
  const fontMeta = '11px "Segoe UI", Roboto, system-ui, sans-serif';

  // Sort chronologically
  const sorted = [...messages].sort((a, b) => a.id - b.id);

  // Preload image/sticker bitmaps cleanly
  const imgMap = new Map<number, HTMLImageElement>();
  await Promise.all(
    sorted.map(async (m) => {
      if (
        m.attachment?.zipPath &&
        (m.attachment.kind === 'image' || m.attachment.kind === 'sticker')
      ) {
        const img = await loadImageFromStore(mediaStore, m.attachment.zipPath);
        if (img) imgMap.set(m.id, img);
      }
    }),
  );

  // Measure pass using a scratch canvas
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;

  interface LaidOutBubble {
    msg: ChatMessage;
    isOut: boolean;
    w: number;
    h: number;
    lines: string[];
    replyLines: string[];
    img: HTMLImageElement | null;
    imgW: number;
    imgH: number;
    showSender: boolean;
    y: number;
  }

  const laidOut: LaidOutBubble[] = [];
  let cursorY = headerH + 24;
  let lastSender: string | null = null;
  let lastDateKey = '';

  const dateLabels: Array<{ label: string; y: number }> = [];

  for (const m of sorted) {
    if (m.dateKey !== lastDateKey) {
      lastDateKey = m.dateKey;
      dateLabels.push({ label: formatShortDateLabel(m.dateKey), y: cursorY });
      cursorY += 32;
      lastSender = null;
    }

    const isOut = m.sender !== null && m.sender === meSender;
    const showSender = Boolean(!isOut && isGroup && m.sender && m.sender !== lastSender);
    const gap = m.sender === lastSender ? 5 : 12;
    if (laidOut.length > 0 && dateLabels[dateLabels.length - 1]?.y !== cursorY - 32) {
      cursorY += gap;
    }
    lastSender = m.sender;

    const img = imgMap.get(m.id) ?? null;
    let imgW = 0;
    let imgH = 0;
    if (img) {
      const targetMaxW = m.attachment?.kind === 'sticker' ? 148 : maxBubbleW - 12;
      const targetMaxH = m.attachment?.kind === 'sticker' ? 148 : 260;
      const scale = Math.min(1, targetMaxW / img.width, targetMaxH / img.height);
      imgW = Math.round(img.width * scale);
      imgH = Math.round(img.height * scale);
    }

    mctx.font = fontBody;
    const textContent = img
      ? m.text
      : m.text || getFallbackLabel(m);
    const lines = textContent
      ? wrapText(mctx, textContent, maxBubbleW - bubblePadX * 2)
      : [];

    let replyLines: string[] = [];
    if (m.replyTo) {
      replyLines = wrapText(mctx, m.replyTo.text, maxBubbleW - bubblePadX * 2 - 14).slice(0, 2);
    }

    mctx.font = fontMeta;
    const metaText = `${m.edited ? 'Edited ' : ''}${m.timeLabel.toLowerCase()}`;
    const metaW = mctx.measureText(metaText).width + (isOut ? 20 : 4);

    mctx.font = fontBody;
    let contentW = Math.max(metaW, imgW);
    for (const ln of lines) {
      contentW = Math.max(contentW, mctx.measureText(ln).width);
    }
    if (showSender && m.sender) {
      mctx.font = fontSender;
      contentW = Math.max(contentW, mctx.measureText(nameOf(m.sender)).width);
    }
    if (replyLines.length > 0) {
      contentW = Math.max(contentW, 180);
    }

    const isPureSticker = m.attachment?.kind === 'sticker' && img && !textContent;
    const bubbleW = isPureSticker
      ? Math.max(imgW, metaW + 16)
      : Math.min(maxBubbleW, Math.max(92, contentW + bubblePadX * 2 + (lines.length === 1 ? metaW + 12 : 0)));

    let h = isPureSticker ? imgH + 26 : bubblePadY * 2;
    if (!isPureSticker) {
      if (showSender) h += 18;
      if (replyLines.length > 0) h += 24 + replyLines.length * 16 + 8;
      if (img) h += imgH + (lines.length > 0 ? 8 : 16);
      if (lines.length > 0) h += lines.length * 20;
      if (lines.length > 1) h += 14;
      if (!img && lines.length === 0) h += 18;
    }

    laidOut.push({
      msg: m,
      isOut,
      w: bubbleW,
      h,
      lines,
      replyLines,
      img,
      imgW,
      imgH,
      showSender,
      y: cursorY,
    });
    cursorY += h + (m.reactions?.length ? 16 : 0);
  }

  const totalH = Math.max(180, cursorY + 20 + footerH);
  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = totalH * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  // Background
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, totalH);

  // Optional header
  if (showHeader) {
    ctx.fillStyle = p.headerBg;
    ctx.fillRect(0, 0, width, headerH);
    ctx.fillStyle = p.border;
    ctx.fillRect(0, headerH - 1, width, 1);

    // Avatar circle
    ctx.fillStyle = p.brand;
    ctx.beginPath();
    ctx.arc(padX + 18, headerH / 2, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 13px "Segoe UI", Roboto, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials = title
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('');
    ctx.fillText(initials || '#', padX + 18, headerH / 2 + 1);

    // Title & count
    ctx.textAlign = 'left';
    ctx.fillStyle = p.text;
    ctx.font = '600 15px "Segoe UI", Roboto, system-ui, sans-serif';
    ctx.fillText(title.slice(0, 40), padX + 46, headerH / 2 - 7);
    ctx.fillStyle = p.sub;
    ctx.font = '12px "Segoe UI", Roboto, system-ui, sans-serif';
    ctx.fillText(
      `${sorted.length} message${sorted.length === 1 ? '' : 's'}`,
      padX + 46,
      headerH / 2 + 11,
    );
  }

  // Date pills
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const dp of dateLabels) {
    ctx.font = '500 11.5px "Segoe UI", Roboto, system-ui, sans-serif';
    const dw = ctx.measureText(dp.label).width + 24;
    ctx.fillStyle = p.headerBg;
    drawRoundRect(ctx, width / 2 - dw / 2, dp.y, dw, 22, 8);
    ctx.fill();
    ctx.fillStyle = p.sub;
    ctx.fillText(dp.label, width / 2, dp.y + 11.5);
  }

  // Draw bubbles
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const b of laidOut) {
    const bx = b.isOut ? width - padX - b.w : padX;
    const isPureSticker = b.msg.attachment?.kind === 'sticker' && b.img && b.lines.length === 0;

    if (isPureSticker && b.img) {
      const sx = b.isOut ? bx + b.w - b.imgW : bx;
      ctx.drawImage(b.img, sx, b.y, b.imgW, b.imgH);
      const pillText = b.msg.timeLabel.toLowerCase();
      ctx.font = fontMeta;
      const pw = ctx.measureText(pillText).width + (b.isOut ? 32 : 16);
      const px = b.isOut ? bx + b.w - pw : bx;
      ctx.fillStyle = b.isOut ? p.bubbleOut : p.bubbleIn;
      drawRoundRect(ctx, px, b.y + b.imgH + 4, pw, 19, 10);
      ctx.fill();
      ctx.fillStyle = b.isOut ? p.metaOut : p.metaIn;
      ctx.fillText(pillText, px + 8, b.y + b.imgH + 8);
      if (b.isOut) {
        drawDoubleTick(ctx, px + pw - 20, b.y + b.imgH + 9, p.tick);
      }
      continue;
    }

    // Bubble fill
    ctx.fillStyle = b.isOut ? p.bubbleOut : p.bubbleIn;
    drawRoundRect(ctx, bx, b.y, b.w, b.h, 15);
    ctx.fill();

    let innerY = b.y + bubblePadY;

    if (b.showSender && b.msg.sender) {
      ctx.font = fontSender;
      ctx.fillStyle = getSenderColor(b.msg.sender);
      ctx.fillText(nameOf(b.msg.sender), bx + bubblePadX, innerY);
      innerY += 18;
    }

    if (b.replyLines.length > 0 && b.msg.replyTo) {
      const rh = 20 + b.replyLines.length * 16;
      ctx.fillStyle = b.isOut ? p.innerOut : p.innerIn;
      drawRoundRect(ctx, bx + bubblePadX - 4, innerY, b.w - bubblePadX * 2 + 8, rh, 8);
      ctx.fill();
      ctx.fillStyle = getSenderColor(b.msg.replyTo.sender);
      drawRoundRect(ctx, bx + bubblePadX - 4, innerY, 3.5, rh, 2);
      ctx.fill();
      ctx.font = fontSender;
      ctx.fillText(nameOf(b.msg.replyTo.sender), bx + bubblePadX + 6, innerY + 4);
      ctx.font = '12px "Segoe UI", Roboto, system-ui, sans-serif';
      ctx.fillStyle = p.sub;
      b.replyLines.forEach((rl, i) => {
        ctx.fillText(rl, bx + bubblePadX + 6, innerY + 20 + i * 16);
      });
      innerY += rh + 8;
    }

    if (b.img) {
      ctx.save();
      drawRoundRect(ctx, bx + bubblePadX - 4, innerY, b.imgW, b.imgH, 10);
      ctx.clip();
      ctx.drawImage(b.img, bx + bubblePadX - 4, innerY, b.imgW, b.imgH);
      ctx.restore();
      innerY += b.imgH + 8;
    }

    ctx.font = fontBody;
    ctx.fillStyle = p.text;
    for (const ln of b.lines) {
      ctx.fillText(ln, bx + bubblePadX, innerY);
      innerY += 20;
    }

    // Timestamp + ticks
    ctx.font = fontMeta;
    const metaText = `${b.msg.edited ? 'Edited ' : ''}${b.msg.timeLabel.toLowerCase()}`;
    const metaW = ctx.measureText(metaText).width;
    const metaX = bx + b.w - bubblePadX - metaW - (b.isOut ? 17 : 0);
    const metaY = b.y + b.h - 17;
    ctx.fillStyle = b.isOut ? p.metaOut : p.metaIn;
    ctx.fillText(metaText, metaX, metaY);
    if (b.isOut) {
      drawDoubleTick(ctx, metaX + metaW + 4, metaY + 2, p.tick);
    }

    // Reaction pills
    if (b.msg.reactions?.length) {
      const rText = b.msg.reactions
        .slice(0, 4)
        .map((r) => (r.count > 1 ? `${r.emoji}${r.count}` : r.emoji))
        .join(' ');
      ctx.font = '12px "Segoe UI", Roboto, system-ui, sans-serif';
      const rw = ctx.measureText(rText).width + 14;
      const rx = b.isOut ? bx + b.w - rw - 8 : bx + 8;
      const ry = b.y + b.h - 4;
      ctx.fillStyle = p.headerBg;
      drawRoundRect(ctx, rx, ry, rw, 20, 10);
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = p.text;
      ctx.fillText(rText, rx + 7, ry + 4);
    }
  }

  // Subtle watermark footer
  ctx.fillStyle = p.sub;
  ctx.globalAlpha = 0.65;
  ctx.font = '11px "Segoe UI", Roboto, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WhatsApp Chat Visualizer', width / 2, totalH - 22);
  ctx.globalAlpha = 1;

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate PNG image.'));
    }, 'image/png');
  });
}
