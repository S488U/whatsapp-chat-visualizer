import {
  ChevronLeft,
  ChevronRight,
  Download,
  MessageSquare,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMediaUrl } from '../hooks/useMediaUrl';
import type { ChatMessage, MediaStore } from '../lib/types';
import { formatShortDateLabel } from '../lib/whatsappParser';
import { getInitials } from './WhatsAppGlyphs';

function FilmstripThumb({
  mediaStore,
  msg,
  active,
  onClick,
}: {
  mediaStore: MediaStore;
  msg: ChatMessage;
  active: boolean;
  onClick: () => void;
}) {
  const { url } = useMediaUrl(mediaStore, msg.attachment?.zipPath);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 w-11 h-11 sm:w-14 sm:h-14 rounded-md overflow-hidden border-2 transition-all cursor-pointer bg-black/20 ${
        active ? 'scale-105 opacity-100' : 'border-transparent opacity-60 hover:opacity-90'
      }`}
      style={active ? { borderColor: 'var(--wa-teal-bright)' } : undefined}
      aria-label={`View media ${msg.attachment?.displayName ?? ''}`}
    >
      {url &&
        (msg.attachment?.kind === 'video' ? (
          <video src={`${url}#t=0.1`} muted preload="metadata" className="w-full h-full object-cover" />
        ) : (
          <img src={url} alt="" className="w-full h-full object-cover" />
        ))}
    </button>
  );
}

interface MediaLightboxProps {
  items: ChatMessage[];
  activeIndex: number | null;
  mediaStore: MediaStore;
  senderColorMap: Map<string, string>;
  contactAliases: Record<string, string>;
  onClose: () => void;
  onChangeIndex: (idx: number) => void;
  onJumpToMessage: (messageId: number) => void;
}

export function MediaLightbox({
  items,
  activeIndex,
  mediaStore,
  senderColorMap,
  contactAliases,
  onClose,
  onChangeIndex,
  onJumpToMessage,
}: MediaLightboxProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [zoomed, setZoomed] = useState(false);

  const isOpen = activeIndex !== null && activeIndex >= 0 && activeIndex < items.length;
  const current = isOpen ? items[activeIndex] : null;
  const { url, loading } = useMediaUrl(mediaStore, current?.attachment?.zipPath);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
    setZoomed(false);
  }, [isOpen, activeIndex]);

  // Fallback for browsers without native <dialog closedby="any">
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

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && activeIndex < items.length - 1) {
        onChangeIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft' && activeIndex > 0) {
        onChangeIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeIndex, items.length, onChangeIndex]);

  const rawSender = current?.sender ?? 'Contact';
  const senderName = contactAliases[rawSender]?.trim() || rawSender;
  const senderColor = senderColorMap.get(rawSender) ?? '#134d37';
  const kind = current?.attachment?.kind;
  const isPdf = kind === 'document';
  const [ctxPos, setCtxPos] = useState<{ x: number; y: number } | null>(null);

  return (
    <dialog
      ref={dialogRef}
      className="wa-lightbox"
      aria-label="Media preview"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      {current && activeIndex !== null && (
        <>
          {/* Header */}
          <div
            className="flex items-center justify-between gap-2 sm:gap-4 px-2.5 sm:px-4 h-14 sm:h-16 shrink-0 border-b"
            style={{
              backgroundColor: 'var(--wa-header-bg)',
              borderColor: 'var(--wa-border)',
              color: 'var(--wa-text-primary)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white text-sm font-semibold"
                style={{ backgroundColor: senderColor }}
              >
                {getInitials(senderName)}
              </div>
              <div className="min-w-0">
                <div className="text-[14.5px] font-medium truncate">{senderName}</div>
                <div className="text-[12px] truncate" style={{ color: 'var(--wa-text-secondary)' }}>
                  {formatShortDateLabel(current.dateKey)} at {current.timeLabel}
                  {items.length > 1 ? ` • ${activeIndex + 1} / ${items.length}` : ''}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0" style={{ color: 'var(--wa-text-secondary)' }}>
              {kind === 'image' && (
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
                  title={zoomed ? 'Zoom out' : 'Zoom in'}
                  aria-label={zoomed ? 'Zoom out' : 'Zoom in'}
                >
                  {zoomed ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onJumpToMessage(current.id);
                  onClose();
                }}
                className="p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
                title="Go to message in chat"
                aria-label="Go to message in chat"
              >
                <MessageSquare className="w-5 h-5" />
              </button>
              {current.attachment?.zipPath && (
                <button
                  type="button"
                  onClick={() =>
                    mediaStore.downloadFile(
                      current.attachment!.zipPath!,
                      current.attachment!.displayName,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[12px] font-medium text-white transition-opacity hover:opacity-90 cursor-pointer ml-1"
                  style={{ backgroundColor: 'var(--wa-brand-fill)' }}
                  title="Export / save media file"
                  aria-label="Export media"
                >
                  <Download className="w-4 h-4" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full hover:bg-black/10 transition-colors cursor-pointer ml-1"
                title="Close (Esc)"
                aria-label="Close media preview"
                autoFocus
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Stage */}
          <div
            className="relative flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 overflow-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
          >
            {activeIndex > 0 && (
              <button
                type="button"
                onClick={() => onChangeIndex(activeIndex - 1)}
                className="absolute left-2 sm:left-5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer"
                style={{
                  backgroundColor: 'var(--wa-header-bg)',
                  color: 'var(--wa-text-primary)',
                }}
                aria-label="Previous media"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {url ? (
              isPdf ? (
                <iframe
                  src={url}
                  title={current.attachment?.displayName ?? 'Document preview'}
                  className="w-full h-full max-w-5xl rounded-lg border shadow-2xl bg-white"
                  style={{ borderColor: 'var(--wa-border)' }}
                />
              ) : kind === 'video' ? (
                <video
                  key={url}
                  src={url}
                  controls
                  autoPlay
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxPos({ x: e.clientX, y: e.clientY });
                  }}
                  className="max-w-full max-h-full rounded-lg shadow-2xl bg-black"
                />
              ) : (
                <img
                  src={url}
                  alt={current.attachment?.displayName ?? 'Image'}
                  onClick={() => {
                    setCtxPos(null);
                    setZoomed((z) => !z);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxPos({ x: e.clientX, y: e.clientY });
                  }}
                  className={`rounded-md shadow-2xl transition-transform duration-200 select-none ${
                    zoomed
                      ? 'max-w-none w-auto h-auto cursor-zoom-out scale-125'
                      : 'max-w-full max-h-full object-contain cursor-zoom-in'
                  }`}
                />
              )
            ) : (
              <div className="text-sm" style={{ color: 'var(--wa-text-secondary)' }}>
                {loading ? 'Loading media…' : 'Could not load media file.'}
              </div>
            )}

            {activeIndex < items.length - 1 && (
              <button
                type="button"
                onClick={() => onChangeIndex(activeIndex + 1)}
                className="absolute right-2 sm:right-5 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-11 sm:h-11 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer"
                style={{
                  backgroundColor: 'var(--wa-header-bg)',
                  color: 'var(--wa-text-primary)',
                }}
                aria-label="Next media"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Caption */}
          {current.text && (
            <div
              className="px-6 py-2 text-center text-[14px] max-w-3xl mx-auto"
              style={{ color: 'var(--wa-text-primary)' }}
            >
              {current.text}
            </div>
          )}

          {/* Right-click quick export menu inside lightbox */}
          {ctxPos && current.attachment?.zipPath && (
            <div
              className="fixed inset-0 z-50"
              onClick={() => setCtxPos(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setCtxPos(null);
              }}
            >
              <div
                className="fixed rounded-xl border shadow-2xl py-1.5 min-w-[180px]"
                style={{
                  left: `${Math.min(ctxPos.x, window.innerWidth - 196)}px`,
                  top: `${Math.min(ctxPos.y, window.innerHeight - 90)}px`,
                  backgroundColor: 'var(--wa-panel-bg)',
                  borderColor: 'var(--wa-border-strong)',
                  color: 'var(--wa-text-primary)',
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => {
                    mediaStore.downloadFile(
                      current.attachment!.zipPath!,
                      current.attachment!.displayName,
                    );
                    setCtxPos(null);
                  }}
                  className="w-full px-3.5 py-2 flex items-center gap-2.5 text-[13px] hover:bg-black/10 cursor-pointer"
                >
                  <Download className="w-4 h-4" style={{ color: 'var(--wa-teal)' }} />
                  <span className="font-medium">
                    Export {kind === 'video' ? 'video' : 'photo'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Filmstrip (only when multiple media items) */}
          {items.length > 1 && !isPdf && (
            <div
              className="flex items-center justify-center gap-2 px-4 py-3 border-t overflow-x-auto wa-scroll shrink-0"
              style={{
                backgroundColor: 'var(--wa-header-bg)',
                borderColor: 'var(--wa-border)',
              }}
            >
              {items.slice(Math.max(0, activeIndex - 8), Math.min(items.length, activeIndex + 9)).map((item) => {
                const realIdx = items.indexOf(item);
                return (
                  <FilmstripThumb
                    key={item.id}
                    mediaStore={mediaStore}
                    msg={item}
                    active={realIdx === activeIndex}
                    onClick={() => onChangeIndex(realIdx)}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
