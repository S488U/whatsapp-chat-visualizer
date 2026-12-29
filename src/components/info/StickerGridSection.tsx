import { Smile } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import type { ChatMessage, MediaStore, ParsedChat, SenderStats } from '../../lib/types';
import { StickerPreviewDialog } from '../StickerPreviewDialog';
import { FilterPills } from './FilterPills';

function StickerTile({
  mediaStore,
  zipPath,
  count,
  onClick,
}: {
  mediaStore: MediaStore;
  zipPath: string;
  count: number;
  onClick: () => void;
}) {
  const { url } = useMediaUrl(mediaStore, zipPath);
  return (
    <button
      type="button"
      onClick={onClick}
      className="relative aspect-square rounded-lg p-2 flex items-center justify-center cursor-pointer transition-colors hover:bg-black/5"
      style={{ backgroundColor: 'var(--wa-card-bg)' }}
      title={`Used ${count} time${count === 1 ? '' : 's'} — click to view larger`}
    >
      {url && <img src={url} alt="Sticker" loading="lazy" className="w-full h-full object-contain" />}
      {count > 1 && (
        <span
          className="absolute top-1 right-1 px-1.5 py-[1px] rounded-full text-[10px] font-bold text-white tabular-nums"
          style={{ backgroundColor: 'var(--wa-brand-fill)' }}
        >
          ×{count}
        </span>
      )}
    </button>
  );
}

interface StickerGridSectionProps {
  chatId: string;
  messages: ChatMessage[];
  stickerItems: ParsedChat['stickerItems'];
  senderStats: SenderStats[];
  mediaStore: MediaStore;
  nameOf: (raw: string | null | undefined) => string;
  onJumpToMessage: (messageId: number) => void;
}

export function StickerGridSection({
  chatId,
  messages,
  stickerItems,
  senderStats,
  mediaStore,
  nameOf,
  onJumpToMessage,
}: StickerGridSectionProps) {
  const [selectedPerson, setSelectedPerson] = useState('ALL');
  const [previewMsg, setPreviewMsg] = useState<ChatMessage | null>(null);

  useEffect(() => {
    setSelectedPerson('ALL');
    setPreviewMsg(null);
  }, [chatId]);

  if (stickerItems.length === 0) {
    return (
      <div className="h-48 flex flex-col items-center justify-center text-center gap-2 opacity-65">
        <Smile className="w-9 h-9" style={{ color: 'var(--wa-text-muted)' }} />
        <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
          No stickers in this archive.
        </p>
      </div>
    );
  }

  const filtered =
    selectedPerson === 'ALL'
      ? stickerItems.map((st) => ({
          zipPath: st.zipPath,
          count: st.count,
          lastMessageId: st.lastMessageId,
        }))
      : stickerItems
          .filter((st) => Boolean(st.bySender[selectedPerson]))
          .map((st) => ({
            zipPath: st.zipPath,
            count: st.bySender[selectedPerson].count,
            lastMessageId: st.bySender[selectedPerson].lastMessageId,
          }))
          .sort((a, b) => b.count - a.count);

  return (
    <div className="space-y-3">
      <FilterPills
        title="Filter stickers"
        summaryText={`${filtered.length} unique`}
        selected={selectedPerson}
        items={senderStats.map((s) => ({
          value: s.sender,
          label: nameOf(s.sender),
          color: s.color,
          count: s.stickerCount,
        }))}
        onSelect={setSelectedPerson}
      />

      {filtered.length === 0 ? (
        <div className="h-40 flex flex-col items-center justify-center text-center gap-2 opacity-65">
          <Smile className="w-8 h-8" style={{ color: 'var(--wa-text-muted)' }} />
          <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
            No stickers sent by {nameOf(selectedPerson)}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {filtered.map((st) => (
            <StickerTile
              key={st.zipPath}
              mediaStore={mediaStore}
              zipPath={st.zipPath}
              count={st.count}
              onClick={() => {
                const msg = messages.find((m) => m.id === st.lastMessageId) ?? null;
                if (msg) setPreviewMsg(msg);
                else onJumpToMessage(st.lastMessageId);
              }}
            />
          ))}
        </div>
      )}

      <StickerPreviewDialog
        message={previewMsg}
        mediaStore={mediaStore}
        senderDisplayName={nameOf(previewMsg?.sender)}
        onClose={() => setPreviewMsg(null)}
        onJumpToMessage={onJumpToMessage}
      />
    </div>
  );
}
