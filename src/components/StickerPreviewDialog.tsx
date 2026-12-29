import { Download, MessageSquare, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useMediaUrl } from '../hooks/useMediaUrl';
import type { ChatMessage, MediaStore } from '../lib/types';
import { formatShortDateLabel } from '../lib/whatsappParser';

interface StickerPreviewDialogProps {
  message: ChatMessage | null;
  mediaStore: MediaStore;
  senderDisplayName: string;
  onClose: () => void;
  onJumpToMessage?: (messageId: number) => void;
}

/**
 * WhatsApp-style larger sticker preview modal (preserves animated .webp playback),
 * with quick Export and Jump-to-message actions.
 */
export function StickerPreviewDialog({
  message,
  mediaStore,
  senderDisplayName,
  onClose,
  onJumpToMessage,
}: StickerPreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const zipPath = message?.attachment?.zipPath;
  const { url } = useMediaUrl(mediaStore, zipPath);
  const isOpen = Boolean(message && zipPath);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without native `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-label="Sticker preview"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="m-auto p-0 border rounded-2xl shadow-2xl w-[min(360px,calc(100vw-2rem))] overflow-hidden backdrop:bg-black/70 backdrop:backdrop-blur-xs"
      style={{
        backgroundColor: 'var(--wa-panel-bg)',
        borderColor: 'var(--wa-border-strong)',
        color: 'var(--wa-text-primary)',
      }}
    >
      {message && zipPath && (
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[14px] font-medium truncate">{senderDisplayName}</div>
              <div className="text-[11.5px]" style={{ color: 'var(--wa-text-secondary)' }}>
                {formatShortDateLabel(message.dateKey)} at {message.timeLabel.toLowerCase()}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer shrink-0"
              style={{ color: 'var(--wa-text-secondary)' }}
              aria-label="Close sticker preview"
              autoFocus
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            className="flex items-center justify-center rounded-xl p-5 min-h-[260px]"
            style={{ backgroundColor: 'var(--wa-card-bg)' }}
          >
            {url ? (
              <img
                src={url}
                alt={message.attachment?.displayName ?? 'Sticker'}
                className="w-[240px] h-[240px] sm:w-[272px] sm:h-[272px] object-contain select-none"
              />
            ) : (
              <span className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
                Loading sticker…
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onJumpToMessage && (
              <button
                type="button"
                onClick={() => {
                  onJumpToMessage(message.id);
                  onClose();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-[12.5px] font-medium cursor-pointer hover:bg-black/5"
                style={{
                  backgroundColor: 'var(--wa-input-bg)',
                  borderColor: 'var(--wa-border-strong)',
                  color: 'var(--wa-text-primary)',
                }}
              >
                <MessageSquare className="w-4 h-4" />
                Jump to chat
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                mediaStore.downloadFile(zipPath, message.attachment!.displayName)
              }
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-medium text-white cursor-pointer"
              style={{ backgroundColor: 'var(--wa-brand-fill)' }}
            >
              <Download className="w-4 h-4" />
              Export sticker
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
