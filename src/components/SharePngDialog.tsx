import { Check, Copy, Download, Moon, Sun, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { renderChatMessagesToPng } from '../lib/exportChatPng';
import type { ChatMessage, MediaStore } from '../lib/types';

interface SharePngDialogProps {
  messages: ChatMessage[] | null;
  title: string;
  isGroup: boolean;
  meSender: string | null;
  defaultTheme: 'dark' | 'light';
  nameOf: (raw: string | null | undefined) => string;
  getSenderColor: (raw: string) => string;
  mediaStore: MediaStore;
  onClose: () => void;
}

/**
 * X-style share-chat-as-PNG preview dialog with Dark/Light card toggle,
 * optional header toggle, Copy Image to clipboard, and Download PNG.
 */
export function SharePngDialog({
  messages,
  title,
  isGroup,
  meSender,
  defaultTheme,
  nameOf,
  getSenderColor,
  mediaStore,
  onClose,
}: SharePngDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(defaultTheme);
  const [showHeader, setShowHeader] = useState(true);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isOpen = Boolean(messages && messages.length > 0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      setTheme(defaultTheme);
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen, defaultTheme]);

  useEffect(() => {
    if (!isOpen || !messages) return;
    let active = true;
    let createdUrl: string | null = null;
    renderChatMessagesToPng({
      messages,
      title,
      isGroup,
      meSender,
      theme,
      showHeader,
      nameOf,
      getSenderColor,
      mediaStore,
    }).then((pngBlob) => {
      if (!active) return;
      createdUrl = URL.createObjectURL(pngBlob);
      setBlob(pngBlob);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return createdUrl;
      });
    });
    return () => {
      active = false;
    };
  }, [isOpen, messages, title, isGroup, meSender, theme, showHeader, nameOf, getSenderColor, mediaStore]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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

  const handleDownload = () => {
    if (!previewUrl) return;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chat';
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `${slug}-whatsapp.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCopy = async () => {
    if (!blob || typeof ClipboardItem === 'undefined') return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      handleDownload();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="share-png-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="m-auto p-0 border rounded-2xl shadow-2xl w-[min(620px,calc(100vw-2rem))] max-h-[90dvh] overflow-hidden backdrop:bg-black/70 backdrop:backdrop-blur-xs"
      style={{
        backgroundColor: 'var(--wa-panel-bg)',
        borderColor: 'var(--wa-border-strong)',
        color: 'var(--wa-text-primary)',
      }}
    >
      {isOpen && (
        <div className="flex flex-col max-h-[90dvh]">
          <div
            className="px-4 py-3 border-b flex items-center justify-between gap-2 shrink-0"
            style={{ backgroundColor: 'var(--wa-header-bg)', borderColor: 'var(--wa-border)' }}
          >
            <div>
              <h2 id="share-png-title" className="text-[15px] font-semibold">
                Share chat as PNG
              </h2>
              <p className="text-[11.5px]" style={{ color: 'var(--wa-text-secondary)' }}>
                {messages?.length} message{messages?.length === 1 ? '' : 's'} • 2× high-res card
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
              style={{ color: 'var(--wa-text-secondary)' }}
              aria-label="Close share dialog"
              autoFocus
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-auto wa-scroll p-4 flex items-start justify-center bg-black/25">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="WhatsApp chat PNG preview"
                className="max-w-full rounded-xl shadow-2xl border"
                style={{ borderColor: 'var(--wa-border)' }}
              />
            ) : (
              <div className="py-16 text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
                Rendering crisp PNG…
              </div>
            )}
          </div>

          <div
            className="px-4 py-3 border-t flex items-center justify-between gap-2 flex-wrap shrink-0"
            style={{ backgroundColor: 'var(--wa-header-bg)', borderColor: 'var(--wa-border)' }}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--wa-input-bg)',
                  borderColor: 'var(--wa-border-strong)',
                  color: 'var(--wa-text-primary)',
                }}
              >
                {theme === 'dark' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Dark card' : 'Light card'}
              </button>
              <label className="inline-flex items-center gap-1.5 text-[12px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={showHeader}
                  onChange={(e) => setShowHeader(e.target.checked)}
                  className="w-3.5 h-3.5 cursor-pointer"
                />
                Header
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!blob}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12.5px] font-medium cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--wa-input-bg)',
                  borderColor: 'var(--wa-border-strong)',
                  color: 'var(--wa-text-primary)',
                }}
              >
                {copied ? <Check className="w-4 h-4" style={{ color: 'var(--wa-teal)' }} /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!previewUrl}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium text-white cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--wa-brand-fill)' }}
              >
                <Download className="w-4 h-4" />
                Download PNG
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
