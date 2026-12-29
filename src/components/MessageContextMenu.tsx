import {
  Check,
  CheckSquare,
  Copy,
  CornerDownRight,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Maximize2,
  Pencil,
  Star,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatMessage, MediaStore } from '../lib/types';

export interface ContextMenuState {
  message: ChatMessage;
  x: number;
  y: number;
}

interface MessageContextMenuProps {
  state: ContextMenuState;
  mediaStore: MediaStore;
  senderDisplayName: string;
  isStarred: boolean;
  onToggleStar: (messageId: number) => void;
  onSharePng: (message: ChatMessage) => void;
  onStartSelect: (messageId: number) => void;
  onClose: () => void;
  onOpenMedia: (messageId: number) => void;
  onPreviewDoc: (message: ChatMessage) => void;
  onJumpToMessage: (messageId: number) => void;
  onRenameSender: (rawSender: string) => void;
}

function getExportLabel(msg: ChatMessage): string {
  switch (msg.attachment?.kind) {
    case 'image':
      return 'Export photo';
    case 'video':
      return 'Export video';
    case 'voice':
      return 'Export voice note';
    case 'sticker':
      return 'Export sticker';
    case 'document':
      return 'Export document';
    default:
      return 'Export file';
  }
}

export function MessageContextMenu({
  state,
  mediaStore,
  senderDisplayName,
  isStarred,
  onToggleStar,
  onSharePng,
  onStartSelect,
  onClose,
  onOpenMedia,
  onPreviewDoc,
  onJumpToMessage,
  onRenameSender,
}: MessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: state.x, top: state.y });
  const [copied, setCopied] = useState(false);

  const { message } = state;
  const hasDownload = Boolean(message.attachment?.zipPath);
  const isImageOrVideo =
    hasDownload &&
    (message.attachment?.kind === 'image' || message.attachment?.kind === 'video');
  const isPdf =
    hasDownload &&
    message.attachment?.kind === 'document' &&
    (message.attachment.extension === 'pdf' ||
      message.attachment.displayName.toLowerCase().endsWith('.pdf'));
  const hasText = Boolean(message.text?.trim());
  const firstLink = message.links?.[0];

  // Clamp inside viewport after measuring
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const left = Math.min(state.x, window.innerWidth - rect.width - pad);
    const top = Math.min(state.y, window.innerHeight - rect.height - pad);
    setPos({
      left: Math.max(pad, left),
      top: Math.max(pad, top),
    });
  }, [state.x, state.y]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onScroll = () => onClose();

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      window.setTimeout(onClose, 260);
    } catch {
      onClose();
    }
  };

  const handleExport = async () => {
    if (!message.attachment?.zipPath) return;
    await mediaStore.downloadFile(
      message.attachment.zipPath,
      message.attachment.displayName,
    );
    onClose();
  };

  const itemClass =
    'w-full px-3.5 py-2 flex items-center gap-2.5 text-[13px] text-left transition-colors hover:bg-black/10 cursor-pointer';

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Message actions"
      className="fixed z-50 min-w-[205px] rounded-xl border shadow-2xl py-1.5 backdrop-blur-sm"
      style={{
        left: `${pos.left}px`,
        top: `${pos.top}px`,
        backgroundColor: 'var(--wa-panel-bg)',
        borderColor: 'var(--wa-border-strong)',
        color: 'var(--wa-text-primary)',
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {message.kind !== 'system' && (
        <>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              onSharePng(message);
              onClose();
            }}
          >
            <ImageIcon className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-teal)' }} />
            <span className="font-medium">Share as PNG</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              onStartSelect(message.id);
              onClose();
            }}
          >
            <CheckSquare className="w-4 h-4 shrink-0 opacity-75" />
            <span>Select messages</span>
          </button>
        </>
      )}

      {message.kind !== 'system' && (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onToggleStar(message.id);
            onClose();
          }}
        >
          <Star
            className={`w-4 h-4 shrink-0 ${isStarred ? 'fill-amber-400 text-amber-400' : 'opacity-75'}`}
          />
          <span>{isStarred ? 'Unstar message' : 'Star message'}</span>
        </button>
      )}

      {hasDownload && (
        <button type="button" role="menuitem" className={itemClass} onClick={handleExport}>
          <Download className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-teal)' }} />
          <span className="font-medium">{getExportLabel(message)}</span>
        </button>
      )}

      {isImageOrVideo && (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onOpenMedia(message.id);
            onClose();
          }}
        >
          <Maximize2 className="w-4 h-4 shrink-0 opacity-75" />
          <span>Open in viewer</span>
        </button>
      )}

      {isPdf && (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onPreviewDoc(message);
            onClose();
          }}
        >
          <Maximize2 className="w-4 h-4 shrink-0 opacity-75" />
          <span>Preview PDF</span>
        </button>
      )}

      {hasText && (
        <button type="button" role="menuitem" className={itemClass} onClick={handleCopy}>
          {copied ? (
            <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-teal)' }} />
          ) : (
            <Copy className="w-4 h-4 shrink-0 opacity-75" />
          )}
          <span>{copied ? 'Copied!' : 'Copy text'}</span>
        </button>
      )}

      {firstLink && (
        <a
          role="menuitem"
          href={firstLink}
          target="_blank"
          rel="noopener noreferrer"
          className={`${itemClass} no-underline`}
          style={{ color: 'var(--wa-text-primary)' }}
          onClick={onClose}
        >
          <ExternalLink className="w-4 h-4 shrink-0 opacity-75" />
          <span>Open link</span>
        </a>
      )}

      {message.replyTo?.messageId !== undefined && (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => {
            onJumpToMessage(message.replyTo!.messageId!);
            onClose();
          }}
        >
          <CornerDownRight className="w-4 h-4 shrink-0 opacity-75" />
          <span>Jump to reply</span>
        </button>
      )}

      {message.sender && (
        <>
          <div className="my-1 border-t" style={{ borderColor: 'var(--wa-border)' }} />
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => {
              onRenameSender(message.sender!);
              onClose();
            }}
          >
            <Pencil className="w-3.5 h-3.5 shrink-0 opacity-75" />
            <span className="truncate">Rename {senderDisplayName}</span>
          </button>
        </>
      )}
    </div>
  );
}
