import { Star, Trash2 } from 'lucide-react';
import type { ChatMessage } from '../../lib/types';
import { formatShortDateLabel } from '../../lib/whatsappParser';

interface StarredSectionProps {
  messages: ChatMessage[];
  starredIds: Set<number>;
  nameOf: (raw: string | null | undefined) => string;
  onJumpToMessage: (messageId: number) => void;
  onToggleStar: (messageId: number) => void;
}

export function StarredSection({
  messages,
  starredIds,
  nameOf,
  onJumpToMessage,
  onToggleStar,
}: StarredSectionProps) {
  const starred = messages.filter((m) => starredIds.has(m.id));

  if (starred.length === 0) {
    return (
      <div className="h-48 flex flex-col items-center justify-center text-center gap-2 opacity-65 px-4">
        <Star className="w-9 h-9" style={{ color: 'var(--wa-text-muted)' }} />
        <p className="text-[13px]" style={{ color: 'var(--wa-text-secondary)' }}>
          No starred messages yet.
        </p>
        <p className="text-[11.5px]" style={{ color: 'var(--wa-text-muted)' }}>
          Right-click (or long-press on mobile) any message and choose <strong>Star message</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {starred.map((msg) => {
        const snippet =
          msg.text ||
          (msg.attachment
            ? `[${msg.attachment.kind}: ${msg.attachment.displayName}]`
            : msg.contactCard?.name || msg.poll?.question || msg.kind);
        return (
          <div
            key={msg.id}
            className="rounded-xl p-3 space-y-1.5"
            style={{ backgroundColor: 'var(--wa-card-bg)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onJumpToMessage(msg.id)}
                className="flex-1 min-w-0 text-left cursor-pointer group"
              >
                <div className="text-[12px] font-semibold flex items-center gap-1.5">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                  <span className="truncate">{nameOf(msg.sender)}</span>
                </div>
                <p
                  className="text-[13px] mt-1 line-clamp-3 group-hover:underline decoration-1 underline-offset-2"
                  style={{ color: 'var(--wa-text-primary)' }}
                >
                  {snippet}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onToggleStar(msg.id)}
                className="p-1.5 rounded-full hover:bg-black/10 shrink-0 cursor-pointer"
                style={{ color: 'var(--wa-text-muted)' }}
                title="Unstar message"
                aria-label="Unstar message"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--wa-text-muted)' }}>
              {formatShortDateLabel(msg.dateKey)} • {msg.timeLabel.toLowerCase()}
            </div>
          </div>
        );
      })}
    </div>
  );
}
