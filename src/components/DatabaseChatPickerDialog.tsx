import { Database as DbIcon, Search, Users, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DbChatSummary, LoadedMsgstoreDb } from '../lib/sqlite/msgstoreParser';
import { formatFileSize } from '../lib/whatsappParser';
import { getInitials } from './WhatsAppGlyphs';

interface DatabaseChatPickerDialogProps {
  loadedDb: LoadedMsgstoreDb | null;
  onClose: () => void;
  onImportChats: (chats: DbChatSummary[]) => void;
}

/**
 * Native modal dialog letting users pick one or more chats to load
 * from a decrypted Android WhatsApp `msgstore.db` SQLite backup.
 */
export function DatabaseChatPickerDialog({
  loadedDb,
  onClose,
  onImportChats,
}: DatabaseChatPickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (loadedDb && !dialog.open) {
      setQuery('');
      setSelectedIds(new Set());
      dialog.showModal();
    } else if (!loadedDb && dialog.open) {
      dialog.close();
    }
  }, [loadedDb]);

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

  const filtered = useMemo(() => {
    if (!loadedDb) return [];
    const q = query.trim().toLowerCase();
    if (!q) return loadedDb.chats;
    return loadedDb.chats.filter(
      (c) => c.title.toLowerCase().includes(q) || c.jid.toLowerCase().includes(q),
    );
  }, [loadedDb, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="db-picker-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="m-auto p-0 border rounded-2xl shadow-2xl w-[min(560px,calc(100vw-2rem))] max-h-[82dvh] overflow-hidden backdrop:bg-black/60 backdrop:backdrop-blur-xs"
      style={{
        backgroundColor: 'var(--wa-panel-bg)',
        borderColor: 'var(--wa-border-strong)',
        color: 'var(--wa-text-primary)',
      }}
    >
      {loadedDb && (
        <div className="flex flex-col max-h-[82dvh]">
          {/* Header */}
          <div
            className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: 'var(--wa-header-bg)',
              borderColor: 'var(--wa-border)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white"
                style={{ backgroundColor: 'var(--wa-brand-fill)' }}
              >
                <DbIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 id="db-picker-title" className="text-[15.5px] font-semibold truncate">
                  Choose chats from {loadedDb.filename}
                </h2>
                <p className="text-[11.5px]" style={{ color: 'var(--wa-text-secondary)' }}>
                  {loadedDb.chats.length} chats • {loadedDb.schemaKind} schema •{' '}
                  {formatFileSize(loadedDb.fileSizeBytes)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer shrink-0"
              style={{ color: 'var(--wa-text-secondary)' }}
              aria-label="Close database picker"
              autoFocus
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search */}
          <div className="px-4 py-2.5 border-b shrink-0" style={{ borderColor: 'var(--wa-border)' }}>
            <div
              className="flex items-center gap-2.5 rounded-lg px-3 py-1.5"
              style={{ backgroundColor: 'var(--wa-search-bg)' }}
            >
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-text-secondary)' }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search contacts or groups…"
                className="w-full bg-transparent outline-none text-[13.5px]"
                style={{ color: 'var(--wa-text-primary)' }}
              />
            </div>
          </div>

          {/* Chat list */}
          <div className="flex-1 overflow-y-auto wa-scroll divide-y" style={{ borderColor: 'var(--wa-border)' }}>
            {filtered.map((chat) => {
              const checked = selectedIds.has(chat.id);
              return (
                <div
                  key={chat.id}
                  className="px-4 py-2.5 flex items-center gap-3 hover:bg-black/5 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(chat.id)}
                    className="w-4 h-4 shrink-0 cursor-pointer"
                    aria-label={`Select ${chat.title}`}
                  />
                  <button
                    type="button"
                    onClick={() => onImportChats([chat])}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <div
                      className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-semibold"
                      style={{ backgroundColor: 'var(--wa-brand-fill)' }}
                    >
                      {chat.isGroup ? <Users className="w-4 h-4" /> : getInitials(chat.title)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-medium truncate">{chat.title}</span>
                        {chat.lastTimestamp && (
                          <span
                            className="text-[11px] shrink-0 tabular-nums"
                            style={{ color: 'var(--wa-text-secondary)' }}
                          >
                            {new Date(chat.lastTimestamp).toLocaleDateString(undefined, {
                              day: 'numeric',
                              month: 'short',
                              year: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[12px] truncate"
                        style={{ color: 'var(--wa-text-secondary)' }}
                      >
                        {chat.messageCount.toLocaleString()} messages •{' '}
                        {chat.isGroup ? 'Group' : 'Direct'} • Real replies & reactions
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-8 text-center text-[13px]" style={{ color: 'var(--wa-text-muted)' }}>
                No matching chats found.
              </div>
            )}
          </div>

          {/* Footer */}
          <div
            className="px-4 py-3 border-t flex items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: 'var(--wa-header-bg)',
              borderColor: 'var(--wa-border)',
            }}
          >
            <span className="text-[12px]" style={{ color: 'var(--wa-text-secondary)' }}>
              Click a chat to open immediately, or select multiple.
            </span>
            <button
              type="button"
              disabled={selectedIds.size === 0}
              onClick={() => {
                const chosen = loadedDb.chats.filter((c) => selectedIds.has(c.id));
                if (chosen.length > 0) onImportChats(chosen);
              }}
              className="px-4 py-1.5 rounded-lg text-[13px] font-medium text-white cursor-pointer disabled:opacity-40 shrink-0"
              style={{ backgroundColor: 'var(--wa-brand-fill)' }}
            >
              Load {selectedIds.size > 0 ? `(${selectedIds.size})` : ''}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
