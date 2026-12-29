import { Download, Mic, Pause, Play } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useMediaUrl } from '../../hooks/useMediaUrl';
import type { ChatMessage, MediaStore, SenderStats } from '../../lib/types';
import { voicePlayerStore } from '../../lib/voicePlayerStore';
import { formatFileSize, formatShortDateLabel } from '../../lib/whatsappParser';
import { FilterPills } from './FilterPills';

function AudioRow({
  chatId,
  mediaStore,
  msg,
  senderColor,
  senderDisplayName,
  isActive,
  isPlaying,
  onJumpToMessage,
}: {
  chatId: string;
  mediaStore: MediaStore;
  msg: ChatMessage;
  senderColor: string;
  senderDisplayName: string;
  isActive: boolean;
  isPlaying: boolean;
  onJumpToMessage: (messageId: number) => void;
}) {
  const zipPath = msg.attachment?.zipPath;
  const { url, loading } = useMediaUrl(mediaStore, zipPath);

  return (
    <div
      className="rounded-xl p-2.5 flex items-center gap-2.5 border transition-colors"
      style={{
        backgroundColor: isActive ? 'var(--wa-teal-soft)' : 'var(--wa-card-bg)',
        borderColor: isActive ? 'var(--wa-teal)' : 'transparent',
      }}
    >
      <button
        type="button"
        disabled={!url || loading || !zipPath}
        onClick={() => {
          if (!url || !zipPath) return;
          const cached = mediaStore.waveformCache.get(zipPath);
          voicePlayerStore.toggleTrack({
            chatId,
            messageId: msg.id,
            zipPath,
            senderName: msg.sender ?? 'Contact',
            senderColor,
            url,
            duration: cached?.duration ?? 0,
          });
        }}
        className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white cursor-pointer disabled:opacity-40 transition-transform hover:scale-105"
        style={{ backgroundColor: 'var(--wa-brand-fill)' }}
        aria-label={isPlaying ? 'Pause voice message' : 'Play voice message'}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current translate-x-[1px]" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium truncate flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: senderColor }}
          />
          <span className="truncate">{senderDisplayName}</span>
        </div>
        <div
          className="text-[11px] mt-0.5 flex items-center gap-1.5 tabular-nums truncate"
          style={{ color: 'var(--wa-text-secondary)' }}
        >
          <span>{formatShortDateLabel(msg.dateKey)}</span>
          <span>•</span>
          <span>{msg.timeLabel.toLowerCase()}</span>
          {msg.attachment?.sizeBytes ? (
            <>
              <span>•</span>
              <span>{formatFileSize(msg.attachment.sizeBytes)}</span>
            </>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onJumpToMessage(msg.id)}
          className="px-2 py-1 rounded text-[11px] font-medium hover:bg-black/10 cursor-pointer"
          style={{ color: 'var(--wa-teal)' }}
          title="Jump to message in chat"
        >
          Jump
        </button>
        {zipPath && (
          <button
            type="button"
            onClick={() => mediaStore.downloadFile(zipPath, msg.attachment!.displayName)}
            className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
            style={{ color: 'var(--wa-text-secondary)' }}
            aria-label={`Download ${msg.attachment!.displayName}`}
          >
            <Download className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

interface AudioListSectionProps {
  chatId: string;
  audioItems: ChatMessage[];
  senderStats: SenderStats[];
  senderColorMap: Map<string, string>;
  mediaStore: MediaStore;
  nameOf: (raw: string | null | undefined) => string;
  onJumpToMessage: (messageId: number) => void;
}

export function AudioListSection({
  chatId,
  audioItems,
  senderStats,
  senderColorMap,
  mediaStore,
  nameOf,
  onJumpToMessage,
}: AudioListSectionProps) {
  const [selectedPerson, setSelectedPerson] = useState('ALL');
  const activeVoice = useSyncExternalStore(voicePlayerStore.subscribe, voicePlayerStore.getTrack);

  useEffect(() => {
    setSelectedPerson('ALL');
  }, [chatId]);

  if (audioItems.length === 0) {
    return (
      <div className="h-48 flex flex-col items-center justify-center text-center gap-2 opacity-65">
        <Mic className="w-9 h-9" style={{ color: 'var(--wa-text-muted)' }} />
        <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
          No voice notes or audio files in this archive.
        </p>
      </div>
    );
  }

  const filtered =
    selectedPerson === 'ALL'
      ? audioItems
      : audioItems.filter((m) => m.sender === selectedPerson);

  return (
    <div className="space-y-3">
      <FilterPills
        title="Filter audio"
        summaryText={`${filtered.length} clip${filtered.length === 1 ? '' : 's'}`}
        selected={selectedPerson}
        items={senderStats.map((s) => ({
          value: s.sender,
          label: nameOf(s.sender),
          color: s.color,
          count: s.voiceCount,
        }))}
        onSelect={setSelectedPerson}
      />

      {filtered.length === 0 ? (
        <div className="h-40 flex flex-col items-center justify-center text-center gap-2 opacity-65">
          <Mic className="w-8 h-8" style={{ color: 'var(--wa-text-muted)' }} />
          <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
            No audio sent by {nameOf(selectedPerson)}.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((msg) => {
            const isTrackActive = Boolean(
              activeVoice?.active &&
                activeVoice.chatId === chatId &&
                activeVoice.messageId === msg.id,
            );
            const isPlaying = isTrackActive && Boolean(activeVoice?.playing);
            return (
              <AudioRow
                key={msg.id}
                chatId={chatId}
                mediaStore={mediaStore}
                msg={msg}
                senderColor={senderColorMap.get(msg.sender ?? '') ?? '#134d37'}
                senderDisplayName={nameOf(msg.sender)}
                isActive={isTrackActive}
                isPlaying={isPlaying}
                onJumpToMessage={onJumpToMessage}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
