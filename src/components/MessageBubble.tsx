import {
  Ban,
  BarChart2,
  Check,
  Download,
  ExternalLink,
  FileText,
  ImageOff,
  Lock,
  MapPin,
  Phone,
  PhoneMissed,
  Play,
  Star,
  UserRound,
  Video,
} from 'lucide-react';
import { memo, useRef } from 'react';
import { useMediaUrl } from '../hooks/useMediaUrl';
import { formatWhatsAppText } from '../lib/formatText';
import type { ChatMessage, MediaStore } from '../lib/types';
import { formatFileSize } from '../lib/whatsappParser';
import { VoiceNoteBubble } from './VoiceNoteBubble';
import { DoubleTick, TailIn, TailOut, ViewOnceIcon } from './WhatsAppGlyphs';

interface MessageBubbleProps {
  chatId: string;
  message: ChatMessage;
  mediaStore: MediaStore;
  isOutgoing: boolean;
  isGroup: boolean;
  isStarred?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (messageId: number) => void;
  onOpenSticker?: (message: ChatMessage) => void;
  senderDisplayName: string;
  senderColor: string;
  replySenderDisplayName?: string;
  replyAccentColor?: string;
  searchQuery: string;
  isActiveMatch: boolean;
  onOpenMedia: (messageId: number) => void;
  onPreviewDoc: (message: ChatMessage) => void;
  onJumpToMessage?: (messageId: number) => void;
  onMentionClick?: (mention: string, beforeMessageId: number) => void;
  onContextMenu?: (e: React.MouseEvent, message: ChatMessage) => void;
  onLongPress?: (x: number, y: number, message: ChatMessage) => void;
}

function getDocBadge(ext: string, name: string): { label: string; bg: string } {
  const e = ext.toLowerCase();
  const n = name.toLowerCase();
  if (e === 'pdf' || n.endsWith('.pdf')) return { label: 'PDF', bg: '#e53935' };
  if (e === 'docx' || e === 'doc' || n.endsWith('.docx') || n.endsWith('.doc'))
    return { label: 'DOC', bg: '#1e88e5' };
  if (e === 'xlsx' || e === 'xls' || e === 'csv') return { label: 'XLS', bg: '#2e7d32' };
  if (e === 'pptx' || e === 'ppt') return { label: 'PPT', bg: '#ef6c00' };
  if (e === 'zip' || e === 'rar' || e === '7z') return { label: 'ZIP', bg: '#6d4c41' };
  return { label: (e || 'FILE').slice(0, 4).toUpperCase(), bg: '#546e7a' };
}

function formatCompactTime(timeLabel: string): string {
  return timeLabel.toLowerCase();
}

function ImageAttachment({
  mediaStore,
  zipPath,
  alt,
  hasCaption,
  onClick,
}: {
  mediaStore: MediaStore;
  zipPath: string;
  alt: string;
  hasCaption: boolean;
  onClick: () => void;
}) {
  const { url, loading } = useMediaUrl(mediaStore, zipPath);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`block relative overflow-hidden bg-black/15 cursor-pointer text-left w-full ${
        hasCaption ? 'rounded-t-[15px]' : 'rounded-[15px]'
      }`}
      aria-label={`Open image ${alt}`}
    >
      {url ? (
        <img
          src={url}
          alt={alt}
          decoding="async"
          className="block max-w-full w-[min(264px,74vw)] sm:w-[320px] max-h-[340px] object-cover"
        />
      ) : (
        <div className="w-[260px] sm:w-[300px] h-[180px] flex items-center justify-center text-xs opacity-60">
          {loading ? 'Loading photo…' : 'Photo unavailable'}
        </div>
      )}
    </button>
  );
}

function VideoAttachment({
  mediaStore,
  zipPath,
  alt,
  hasCaption,
  onClick,
}: {
  mediaStore: MediaStore;
  zipPath: string;
  alt: string;
  hasCaption: boolean;
  onClick: () => void;
}) {
  const { url, loading } = useMediaUrl(mediaStore, zipPath);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative block overflow-hidden bg-black/80 cursor-pointer w-[min(264px,74vw)] sm:w-[320px] ${
        hasCaption ? 'rounded-t-[15px]' : 'rounded-[15px]'
      }`}
      aria-label={`Play video ${alt}`}
    >
      {url ? (
        <video
          src={`${url}#t=0.5`}
          preload="auto"
          muted
          playsInline
          className="block w-full max-h-[320px] object-cover"
        />
      ) : (
        <div className="w-full h-[190px] flex items-center justify-center text-xs text-white/70">
          {loading ? 'Loading video…' : 'Video unavailable'}
        </div>
      )}
      <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors">
        <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-xs text-white flex items-center justify-center shadow-lg">
          <Play className="w-6 h-6 fill-current translate-x-[1px]" />
        </span>
      </div>
      <span className="absolute bottom-2 left-2.5 flex items-center gap-1 text-[11px] text-white/95 drop-shadow">
        <Video className="w-3.5 h-3.5" /> Video
      </span>
    </button>
  );
}

/**
 * Modern WhatsApp sticker layout:
 * Borderless sticker with the timestamp sitting in a separate compact pill
 * directly underneath the bottom-right corner (green for outgoing, charcoal for incoming).
 */
function StickerAttachment({
  mediaStore,
  zipPath,
  alt,
  timeLabel,
  isOutgoing,
  onOpenSticker,
}: {
  mediaStore: MediaStore;
  zipPath: string;
  alt: string;
  timeLabel: string;
  isOutgoing: boolean;
  onOpenSticker?: () => void;
}) {
  const { url, loading } = useMediaUrl(mediaStore, zipPath);
  return (
    <div className={`flex flex-col ${isOutgoing ? 'items-end' : 'items-start'} gap-1`}>
      {url ? (
        <button
          type="button"
          onClick={onOpenSticker}
          className="cursor-pointer transition-transform hover:scale-105 active:scale-95 bg-transparent border-0 p-0 rounded-lg focus:outline-2 focus:outline-offset-2"
          style={{ outlineColor: 'var(--wa-teal)' }}
          title="Click to view sticker larger"
          aria-label={`View sticker ${alt}`}
        >
          <img
            src={url}
            alt={alt}
            decoding="async"
            className="w-[132px] h-[132px] sm:w-[158px] sm:h-[158px] object-contain select-none rounded-lg"
          />
        </button>
      ) : (
        <div className="w-[132px] h-[132px] rounded-xl border border-dashed border-current/25 flex items-center justify-center text-xs opacity-60">
          {loading ? 'Loading…' : 'Sticker'}
        </div>
      )}
      <span
        className="px-2 py-[3px] rounded-full text-[11px] leading-none flex items-center gap-1 tabular-nums shadow-xs"
        style={{
          backgroundColor: isOutgoing ? 'var(--wa-bubble-out)' : 'var(--wa-bubble-in)',
          color: isOutgoing ? 'var(--wa-text-meta-out)' : 'var(--wa-text-meta)',
        }}
      >
        {formatCompactTime(timeLabel)}
        {isOutgoing && <DoubleTick className="w-[14px] h-[10px]" />}
      </span>
    </div>
  );
}

function MetaBadge({
  timeLabel,
  edited,
  starred = false,
  isOutgoing,
  overlay = false,
}: {
  timeLabel: string;
  edited: boolean;
  starred?: boolean;
  isOutgoing: boolean;
  overlay?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] leading-none whitespace-nowrap select-none tabular-nums ${
        overlay ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]' : ''
      }`}
      style={
        overlay
          ? undefined
          : { color: isOutgoing ? 'var(--wa-text-meta-out)' : 'var(--wa-text-meta)' }
      }
    >
      {starred && <Star className="w-[11px] h-[11px] fill-current opacity-85" />}
      {edited && <span className="italic opacity-90">Edited</span>}
      <span>{formatCompactTime(timeLabel)}</span>
      {isOutgoing && <DoubleTick className="w-[15px] h-[10px]" />}
    </span>
  );
}

export const MessageBubble = memo(function MessageBubble({
  chatId,
  message,
  mediaStore,
  isOutgoing,
  isGroup,
  isStarred = false,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onOpenSticker,
  senderDisplayName,
  senderColor,
  replySenderDisplayName,
  replyAccentColor,
  searchQuery,
  isActiveMatch,
  onOpenMedia,
  onPreviewDoc,
  onJumpToMessage,
  onMentionClick,
  onContextMenu,
  onLongPress,
}: MessageBubbleProps) {
  const displayTime = formatCompactTime(message.timeLabel);
  const handleMention = (mention: string) => onMentionClick?.(mention, message.id);

  // Mobile touch long-press support (~480ms, cancels cleanly if user scrolls)
  const lpTimerRef = useRef<number | null>(null);
  const lpStartRef = useRef<{ x: number; y: number } | null>(null);
  const cancelLongPress = () => {
    if (lpTimerRef.current !== null) {
      window.clearTimeout(lpTimerRef.current);
      lpTimerRef.current = null;
    }
    lpStartRef.current = null;
  };
  const touchHandlers = onLongPress
    ? {
        onTouchStart: (e: React.TouchEvent) => {
          const touch = e.touches[0];
          if (!touch) return;
          lpStartRef.current = { x: touch.clientX, y: touch.clientY };
          lpTimerRef.current = window.setTimeout(() => {
            onLongPress(touch.clientX, touch.clientY, message);
            lpTimerRef.current = null;
          }, 480);
        },
        onTouchMove: (e: React.TouchEvent) => {
          const start = lpStartRef.current;
          const touch = e.touches[0];
          if (!start || !touch) return;
          if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) {
            cancelLongPress();
          }
        },
        onTouchEnd: cancelLongPress,
        onTouchCancel: cancelLongPress,
      }
    : {};

  // 1. System notice pill
  if (message.kind === 'system') {
    const isEncryption = message.text.toLowerCase().includes('end-to-end encrypted');
    return (
      <div className="flex justify-center px-6 py-1.5">
        <div
          className="inline-flex items-center gap-1.5 max-w-[85%] rounded-xl px-3 py-1.5 text-[12px] leading-[1.35] text-center shadow-[0_1px_1px_rgba(0,0,0,0.16)]"
          style={{
            backgroundColor: isEncryption ? 'var(--wa-system-bg)' : 'var(--wa-system-neutral-bg)',
            color: isEncryption ? 'var(--wa-system-text)' : 'var(--wa-system-neutral-text)',
          }}
        >
          {isEncryption && <Lock className="w-3 h-3 shrink-0" />}
          <span>{message.text}</span>
        </div>
      </div>
    );
  }

  const rowGapClass = message.isFirstInGroup ? 'mt-2.5' : 'mt-[3px]';
  const reactionBottomGap = message.reactions?.length ? 'mb-3.5' : '';
  const alignClass = isOutgoing ? 'justify-end' : 'justify-start';
  const isShortSingleLine =
    message.kind === 'text' && !message.text.includes('\n') && message.text.length <= 36;

  // Modern rounded WhatsApp pill corners
  const bubbleRadius = message.isFirstInGroup
    ? isOutgoing
      ? isShortSingleLine
        ? 'rounded-[20px] rounded-tr-[4px]'
        : 'rounded-[16px] rounded-tr-[4px]'
      : isShortSingleLine
        ? 'rounded-[20px] rounded-tl-[4px]'
        : 'rounded-[16px] rounded-tl-[4px]'
    : isShortSingleLine
      ? 'rounded-[20px]'
      : 'rounded-[16px]';

  const selectionCheckbox = selectionMode ? (
    <span
      className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0 self-center mr-2 transition-colors"
      style={{
        backgroundColor: isSelected ? 'var(--wa-brand-fill)' : 'transparent',
        borderColor: isSelected ? 'var(--wa-brand-fill)' : 'var(--wa-border-strong)',
        color: '#ffffff',
      }}
    >
      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
    </span>
  ) : null;

  const rowSelectHandlers = selectionMode
    ? {
        onClick: (e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          onToggleSelect?.(message.id);
        },
        style: isSelected ? { backgroundColor: 'var(--wa-teal-soft)' } : undefined,
      }
    : {};

  // 2. Borderless Sticker (with timestamp pill underneath)
  if (message.kind === 'media' && message.attachment?.kind === 'sticker') {
    return (
      <div
        className={`flex items-center px-2.5 sm:px-[5%] xl:px-[6%] ${rowGapClass} ${
          selectionMode ? 'py-1 cursor-pointer' : ''
        } ${isActiveMatch ? 'wa-bubble-active-match rounded-xl' : ''}`}
        {...rowSelectHandlers}
      >
        {selectionCheckbox}
        <div className={`flex flex-1 ${alignClass}`}>
        <div
          className="flex flex-col"
          onContextMenu={(e) => {
            if (onContextMenu) {
              e.preventDefault();
              onContextMenu(e, message);
            }
          }}
        >
          {!isOutgoing && isGroup && message.isFirstInGroup && message.sender && (
            <span
              className="self-start text-[12px] font-semibold mb-1 px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: 'var(--wa-bubble-in)',
                color: senderColor,
                boxShadow: 'var(--wa-bubble-shadow)',
              }}
            >
              {senderDisplayName}
            </span>
          )}
          {message.attachment.zipPath ? (
            <StickerAttachment
              mediaStore={mediaStore}
              zipPath={message.attachment.zipPath}
              alt={message.attachment.displayName}
              timeLabel={displayTime}
              isOutgoing={isOutgoing}
              onOpenSticker={selectionMode ? undefined : () => onOpenSticker?.(message)}
            />
          ) : (
            <div
              className={`relative px-3.5 py-2 text-[13px] italic ${bubbleRadius}`}
              style={{
                backgroundColor: isOutgoing ? 'var(--wa-bubble-out)' : 'var(--wa-bubble-in)',
                color: 'var(--wa-text-secondary)',
                boxShadow: 'var(--wa-bubble-shadow)',
              }}
            >
              Sticker unavailable
            </div>
          )}
        </div>
        </div>
      </div>
    );
  }

  // 3. Standard Bubble Wrapper
  const showSenderHeader = !isOutgoing && isGroup && message.isFirstInGroup && message.sender;
  const isVoice = message.kind === 'media' && message.attachment?.kind === 'voice';
  const isMediaVisual =
    message.kind === 'media' &&
    (message.attachment?.kind === 'image' || message.attachment?.kind === 'video') &&
    Boolean(message.attachment?.zipPath);
  const isDoc = message.kind === 'media' && message.attachment?.kind === 'document';
  const isEmojiJumbo = message.kind === 'text' && message.isEmojiOnly;

  const bubbleBg = isOutgoing ? 'var(--wa-bubble-out)' : 'var(--wa-bubble-in)';
  const innerCardBg = isOutgoing ? 'var(--wa-bubble-out-inner)' : 'var(--wa-bubble-in-inner)';

  return (
    <div
      className={`flex items-center px-2.5 sm:px-[5%] xl:px-[6%] ${rowGapClass} ${reactionBottomGap} ${
        selectionMode ? 'py-1 cursor-pointer' : ''
      }`}
      {...rowSelectHandlers}
    >
      {selectionCheckbox}
      <div className={`flex flex-1 min-w-0 ${alignClass}`}>
      <div
        onContextMenu={(e) => {
          if (onContextMenu) {
            e.preventDefault();
            onContextMenu(e, message);
          }
        }}
        {...touchHandlers}
        className={`relative max-w-[90%] sm:max-w-[74%] xl:max-w-[68%] ${bubbleRadius} ${
          isMediaVisual
            ? 'p-0 overflow-visible'
            : isVoice
              ? 'px-2.5 py-2'
              : 'px-3.5 pt-[7px] pb-[8px]'
        } ${isActiveMatch ? 'wa-bubble-active-match' : ''}`}
        style={{
          backgroundColor: bubbleBg,
          color: 'var(--wa-text-primary)',
          boxShadow: 'var(--wa-bubble-shadow)',
        }}
      >
        {message.isFirstInGroup && !isMediaVisual && (isOutgoing ? <TailOut /> : <TailIn />)}

        {showSenderHeader && (
          <div
            className={`text-[12.5px] font-semibold leading-tight mb-0.5 ${
              isMediaVisual ? 'px-3 pt-2 pb-1' : ''
            }`}
            style={{ color: senderColor }}
          >
            {senderDisplayName}
          </div>
        )}

        {/* Quoted Reply Card (shown when structured .json export includes replyTo) */}
        {message.replyTo && (
          <button
            type="button"
            disabled={message.replyTo.messageId === undefined}
            onClick={() => {
              if (message.replyTo?.messageId !== undefined) {
                onJumpToMessage?.(message.replyTo.messageId);
              }
            }}
            className={`w-full text-left rounded-lg overflow-hidden mb-1.5 flex items-stretch transition-opacity ${
              message.replyTo.messageId !== undefined ? 'cursor-pointer hover:opacity-90' : 'cursor-default'
            } ${isMediaVisual ? 'mx-1.5 mt-1.5 w-[calc(100%-12px)]' : ''}`}
            style={{ backgroundColor: innerCardBg }}
            title={message.replyTo.messageId !== undefined ? 'Jump to quoted message' : undefined}
          >
            <span
              className="w-[3.5px] shrink-0"
              style={{ backgroundColor: replyAccentColor ?? 'var(--wa-teal)' }}
            />
            <div className="px-2.5 py-1.5 min-w-0 flex-1">
              <div
                className="text-[12px] font-semibold leading-tight truncate"
                style={{ color: replyAccentColor ?? 'var(--wa-teal)' }}
              >
                {replySenderDisplayName ?? message.replyTo.sender}
              </div>
              <div
                className="text-[12.5px] leading-snug line-clamp-2 mt-0.5"
                style={{ color: 'var(--wa-text-secondary)' }}
              >
                {message.replyTo.text}
              </div>
            </div>
          </button>
        )}

        {/* DELETED */}
        {message.kind === 'deleted' && (
          <div className="flex items-end gap-3 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 text-[14px] italic"
              style={{ color: 'var(--wa-text-secondary)' }}
            >
              <Ban className="w-3.5 h-3.5 shrink-0 opacity-80" />
              {message.text}
            </span>
            <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
          </div>
        )}

        {/* MEDIA OMITTED */}
        {message.kind === 'omitted' && (
          <div className={message.text ? 'space-y-1.5' : 'flex items-end gap-3 flex-wrap'}>
            <div
              className={`inline-flex items-center gap-1.5 text-[13.5px] italic ${
                message.text ? 'rounded-xl px-2.5 py-1.5 w-full' : ''
              }`}
              style={{
                color: 'var(--wa-text-secondary)',
                backgroundColor: message.text ? innerCardBg : undefined,
              }}
            >
              <ImageOff className="w-3.5 h-3.5 shrink-0 opacity-80" />
              <span>Media omitted</span>
            </div>
            {message.text ? (
              <div className="text-[14.2px] leading-[1.36] break-words whitespace-pre-wrap">
                {formatWhatsAppText(message.text, searchQuery, handleMention)}
                <span
                  className="inline-block align-bottom"
                  style={{ width: isOutgoing ? '72px' : '54px' }}
                  aria-hidden="true"
                />
                <span className="absolute bottom-[7px] right-[12px]">
                  <MetaBadge timeLabel={displayTime} edited={message.edited} starred={isStarred} isOutgoing={isOutgoing} />
                </span>
              </div>
            ) : (
              <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
            )}
          </div>
        )}

        {/* VIEW ONCE / NULL — authentic modern half-dashed green `1` icon */}
        {message.kind === 'view_once' && (
          <div className="flex items-center gap-4 min-w-[160px]">
            <span className="inline-flex items-center gap-2 text-[14.2px] font-medium">
              <span style={{ color: 'var(--wa-teal)' }}>
                <ViewOnceIcon className="w-[19px] h-[19px]" />
              </span>
              <span>View once</span>
            </span>
            <span className="ml-auto self-end pt-1">
              <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
            </span>
          </div>
        )}

        {/* CALL */}
        {message.kind === 'call' && (
          <div className="flex items-center gap-3 min-w-[200px]">
            <span
              className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
              style={{
                backgroundColor: innerCardBg,
                color: message.callInfo?.missed ? 'var(--wa-danger)' : 'var(--wa-teal-bright)',
              }}
            >
              {message.callInfo?.missed ? (
                <PhoneMissed className="w-4 h-4" />
              ) : message.callInfo?.video ? (
                <Video className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
            </span>
            <div className="flex-1 min-w-0">
              <div className="text-[14px] font-medium leading-tight">
                {message.callInfo?.missed
                  ? `Missed ${message.callInfo.video ? 'video' : 'voice'} call`
                  : `${message.callInfo?.video ? 'Video' : 'Voice'} call`}
              </div>
              <div className="mt-0.5 flex justify-end">
                <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
              </div>
            </div>
          </div>
        )}

        {/* LOCATION */}
        {message.kind === 'location' && message.location && (
          <div className="w-[min(260px,74vw)] sm:w-[290px]">
            <a
              href={message.location.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl overflow-hidden no-underline group"
              style={{ backgroundColor: innerCardBg }}
            >
              <div
                className="relative h-[126px] flex items-center justify-center overflow-hidden"
                style={{
                  background:
                    'linear-gradient(135deg, #d7ead2 0%, #c6dfec 50%, #e5e8df 100%)',
                }}
              >
                <svg
                  className="absolute inset-0 w-full h-full opacity-45"
                  viewBox="0 0 280 126"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M0 30h280M0 78h280M0 105h280" stroke="#fff" strokeWidth="6" />
                  <path d="M55 0v126M140 0v126M220 0v126" stroke="#fff" strokeWidth="5" />
                  <path d="M0 118 280 14" stroke="#f5d98e" strokeWidth="3" />
                </svg>
                <div className="relative flex flex-col items-center">
                  <span className="w-10 h-10 rounded-full bg-[#e53935] text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                    <MapPin className="w-5 h-5 fill-current" />
                  </span>
                  <span className="w-3 h-1 rounded-full bg-black/25 mt-0.5 blur-[1px]" />
                </div>
              </div>
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium flex items-center gap-1" style={{ color: 'var(--wa-text-primary)' }}>
                    Shared location
                    <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                  </div>
                  {message.location.lat !== null && message.location.lng !== null && (
                    <div className="text-[11.5px] truncate tabular-nums" style={{ color: 'var(--wa-text-secondary)' }}>
                      {message.location.lat.toFixed(5)}, {message.location.lng.toFixed(5)}
                    </div>
                  )}
                </div>
              </div>
            </a>
            <div className="flex justify-end mt-1.5 px-0.5">
              <MetaBadge timeLabel={displayTime} edited={message.edited} isOutgoing={isOutgoing} />
            </div>
          </div>
        )}

        {/* VOICE NOTE */}
        {isVoice && message.attachment && (
          message.attachment.zipPath ? (
            <VoiceNoteBubble
              chatId={chatId}
              messageId={message.id}
              mediaStore={mediaStore}
              zipPath={message.attachment.zipPath}
              filename={message.attachment.filename}
              senderName={senderDisplayName}
              senderColor={senderColor}
              isOutgoing={isOutgoing}
              timeLabel={displayTime}
            />
          ) : (
            <div className="flex items-end gap-3 px-1 py-1">
              <span className="text-[13px] italic" style={{ color: 'var(--wa-text-secondary)' }}>
                Voice message unavailable
              </span>
              <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
            </div>
          )
        )}

        {/* IMAGE / VIDEO — edge-to-edge full-bleed rounded media card */}
        {isMediaVisual && message.attachment?.zipPath && (
          <div className="relative">
            {message.attachment.kind === 'image' ? (
              <ImageAttachment
                mediaStore={mediaStore}
                zipPath={message.attachment.zipPath}
                alt={message.attachment.displayName}
                hasCaption={Boolean(message.text)}
                onClick={() => onOpenMedia(message.id)}
              />
            ) : (
              <VideoAttachment
                mediaStore={mediaStore}
                zipPath={message.attachment.zipPath}
                alt={message.attachment.displayName}
                hasCaption={Boolean(message.text)}
                onClick={() => onOpenMedia(message.id)}
              />
            )}

            {message.text ? (
              <div className="px-3.5 pt-2 pb-2 text-[14.2px] leading-[1.36] break-words whitespace-pre-wrap">
                {formatWhatsAppText(message.text, searchQuery, handleMention)}
                <span className="float-right ml-3 mt-1.5">
                  <MetaBadge timeLabel={displayTime} edited={message.edited} starred={isStarred} isOutgoing={isOutgoing} />
                </span>
              </div>
            ) : (
              <span className="absolute bottom-2 right-2.5 px-1.5 py-[2px] rounded-full bg-black/45 backdrop-blur-[2px]">
                <MetaBadge
                  timeLabel={displayTime}
                  edited={message.edited}
                  isOutgoing={isOutgoing}
                  overlay
                />
              </span>
            )}
          </div>
        )}

        {/* DOCUMENT */}
        {isDoc && message.attachment && (
          <div className="w-[min(260px,74vw)] sm:w-[300px]">
            {(() => {
              const badge = getDocBadge(message.attachment.extension, message.attachment.displayName);
              const isPdf =
                message.attachment.extension === 'pdf' ||
                message.attachment.displayName.toLowerCase().endsWith('.pdf');
              return (
                <div
                  className="flex items-center gap-3 rounded-xl p-2.5"
                  style={{ backgroundColor: innerCardBg }}
                >
                  <div
                    className="w-9 h-11 rounded-[6px] shrink-0 flex flex-col items-center justify-center text-white font-bold text-[10px] tracking-wide shadow-xs"
                    style={{ backgroundColor: badge.bg }}
                  >
                    <FileText className="w-4 h-4 mb-0.5 opacity-90" />
                    <span>{badge.label}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-medium truncate" title={message.attachment.displayName}>
                      {message.attachment.displayName}
                    </div>
                    <div className="text-[11.5px] mt-0.5 flex items-center gap-1.5" style={{ color: 'var(--wa-text-secondary)' }}>
                      <span>{badge.label}</span>
                      {message.attachment.sizeBytes ? (
                        <>
                          <span>•</span>
                          <span>{formatFileSize(message.attachment.sizeBytes)}</span>
                        </>
                      ) : null}
                      {message.attachment.missing && (
                        <>
                          <span>•</span>
                          <span style={{ color: 'var(--wa-danger)' }}>Missing in zip</span>
                        </>
                      )}
                    </div>
                  </div>
                  {message.attachment.zipPath && (
                    <div className="flex items-center gap-1 shrink-0">
                      {isPdf && (
                        <button
                          type="button"
                          onClick={() => onPreviewDoc(message)}
                          className="p-1.5 rounded-full hover:bg-black/10 transition-colors cursor-pointer text-[11px] font-semibold"
                          style={{ color: 'var(--wa-teal)' }}
                          title="Preview PDF"
                          aria-label={`Preview ${message.attachment.displayName}`}
                        >
                          View
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          mediaStore.downloadFile(
                            message.attachment!.zipPath!,
                            message.attachment!.displayName,
                          )
                        }
                        className="w-8 h-8 rounded-full border border-current/25 flex items-center justify-center hover:bg-black/10 transition-colors cursor-pointer"
                        style={{ color: 'var(--wa-text-secondary)' }}
                        title="Download document"
                        aria-label={`Download ${message.attachment.displayName}`}
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
            {message.text && (
              <div className="mt-1.5 text-[14.2px] leading-[1.35] break-words whitespace-pre-wrap">
                {formatWhatsAppText(message.text, searchQuery, handleMention)}
              </div>
            )}
            <div className="flex justify-end mt-1.5">
              <MetaBadge timeLabel={displayTime} edited={message.edited} isOutgoing={isOutgoing} />
            </div>
          </div>
        )}

        {/* MISSING IMAGE/VIDEO FALLBACK */}
        {message.kind === 'media' &&
          message.attachment &&
          !isVoice &&
          !isDoc &&
          !message.attachment.zipPath && (
            <div className="flex items-end gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[13px] italic" style={{ color: 'var(--wa-text-secondary)' }}>
                <ImageOff className="w-3.5 h-3.5 shrink-0" />
                {message.attachment.displayName} (missing)
              </span>
              <MetaBadge timeLabel={displayTime} edited={false} isOutgoing={isOutgoing} />
            </div>
          )}

        {/* CONTACT VCARD */}
        {message.kind === 'contact' && message.contactCard && (
          <div className="w-[min(260px,74vw)] sm:w-[290px]">
            <div
              className="rounded-xl p-3 flex items-center gap-3"
              style={{ backgroundColor: innerCardBg }}
            >
              <span
                className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: 'var(--wa-brand-fill)' }}
              >
                <UserRound className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium truncate">
                  {message.contactCard.name}
                </div>
                {message.contactCard.phones.map((num) => (
                  <a
                    key={num}
                    href={`tel:${num.replace(/\s+/g, '')}`}
                    className="block text-[12px] wa-link truncate tabular-nums mt-0.5"
                  >
                    {num}
                  </a>
                ))}
              </div>
            </div>
            <div className="flex justify-end mt-1.5">
              <MetaBadge timeLabel={displayTime} edited={false} starred={isStarred} isOutgoing={isOutgoing} />
            </div>
          </div>
        )}

        {/* POLL CARD */}
        {message.kind === 'poll' && message.poll && (() => {
          const totalVotes = Math.max(
            1,
            message.poll.options.reduce((sum, o) => sum + o.votes, 0),
          );
          return (
            <div className="w-[min(260px,74vw)] sm:w-[290px] space-y-2">
              <div className="flex items-start gap-2">
                <BarChart2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--wa-teal)' }} />
                <div className="text-[14px] font-semibold leading-snug">
                  {message.poll.question}
                </div>
              </div>
              <div className="space-y-1.5">
                {message.poll.options.map((opt, idx) => {
                  const pct = Math.round((opt.votes / totalVotes) * 100);
                  return (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[12.5px]">
                        <span className="truncate">{opt.text}</span>
                        <span className="tabular-nums text-[11px] shrink-0" style={{ color: 'var(--wa-text-secondary)' }}>
                          {opt.votes}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: innerCardBg }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--wa-teal)' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <MetaBadge timeLabel={displayTime} edited={false} starred={isStarred} isOutgoing={isOutgoing} />
              </div>
            </div>
          );
        })()}

        {/* TEXT MESSAGE */}
        {message.kind === 'text' && (
          <div className={isEmojiJumbo ? 'text-center' : 'text-[length:var(--wa-body-size)] leading-[var(--wa-body-lh)] break-words whitespace-pre-wrap'}>
            {isEmojiJumbo ? (
              <div className="flex flex-col items-end">
                <span
                  className={
                    message.emojiCount === 1
                      ? 'text-[46px] leading-[1.1] px-2 py-0.5'
                      : message.emojiCount === 2
                        ? 'text-[38px] leading-[1.1] px-1.5 py-0.5'
                        : 'text-[30px] leading-[1.15] px-1 py-0.5'
                  }
                >
                  {message.text}
                </span>
                <MetaBadge timeLabel={displayTime} edited={message.edited} isOutgoing={isOutgoing} />
              </div>
            ) : (
              <>
                {formatWhatsAppText(message.text, searchQuery, handleMention)}
                <span
                  className="inline-block align-bottom"
                  style={{
                    width: isOutgoing ? (message.edited ? '104px' : '74px') : message.edited ? '86px' : '54px',
                  }}
                  aria-hidden="true"
                />
                <span className="absolute bottom-[6px] right-[11px]">
                  <MetaBadge timeLabel={displayTime} edited={message.edited} starred={isStarred} isOutgoing={isOutgoing} />
                </span>
              </>
            )}
          </div>
        )}
        {/* Reaction pills (from structured .json exports) */}
        {message.reactions && message.reactions.length > 0 && (
          <div
            className={`absolute -bottom-3 ${isOutgoing ? 'right-2.5' : 'left-2.5'} flex items-center gap-0.5 px-1.5 py-[1px] rounded-full border shadow-sm z-10 text-[12px]`}
            style={{
              backgroundColor: 'var(--wa-panel-bg)',
              borderColor: 'var(--wa-border-strong)',
            }}
            title={message.reactions
              .map((r) => `${r.emoji}${r.senders?.length ? ` ${r.senders.join(', ')}` : ` ×${r.count}`}`)
              .join(' • ')}
          >
            {message.reactions.slice(0, 4).map((r) => (
              <span key={r.emoji} className="inline-flex items-center gap-0.5 leading-none">
                <span>{r.emoji}</span>
                {r.count > 1 && (
                  <span className="text-[10.5px] tabular-nums" style={{ color: 'var(--wa-text-secondary)' }}>
                    {r.count}
                  </span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>
      </div>
    </div>
  );
});
