import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { RefObject } from 'react';

export type SearchMediaFilter =
  | 'ALL'
  | 'image'
  | 'video'
  | 'voice'
  | 'document'
  | 'links'
  | 'deleted'
  | 'starred';

const FILTER_CHIPS: Array<{ id: SearchMediaFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'image', label: 'Photos' },
  { id: 'video', label: 'Videos' },
  { id: 'voice', label: 'Voice' },
  { id: 'document', label: 'Docs' },
  { id: 'links', label: 'Links' },
  { id: 'deleted', label: 'Deleted' },
  { id: 'starred', label: 'Starred' },
];

interface ChatSearchBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onChangeQuery: (q: string) => void;
  useRegex: boolean;
  onToggleRegex: () => void;
  regexError: boolean;
  senderFilter: string;
  onChangeSender: (s: string) => void;
  mediaFilter: SearchMediaFilter;
  onChangeMediaFilter: (f: SearchMediaFilter) => void;
  dateJump: string;
  onJumpToDate: (dateKey: string) => void;
  participants: string[];
  nameOf: (raw: string | null | undefined) => string;
  matchCount: number;
  activeMatchIdx: number;
  hasActiveFilter: boolean;
  onNavigate: (delta: number) => void;
  onClose: () => void;
}

export function ChatSearchBar({
  inputRef,
  searchQuery,
  onChangeQuery,
  useRegex,
  onToggleRegex,
  regexError,
  senderFilter,
  onChangeSender,
  mediaFilter,
  onChangeMediaFilter,
  dateJump,
  onJumpToDate,
  participants,
  nameOf,
  matchCount,
  activeMatchIdx,
  hasActiveFilter,
  onNavigate,
  onClose,
}: ChatSearchBarProps) {
  return (
    <div
      className="px-2.5 sm:px-4 py-2 border-b space-y-2 shrink-0 z-10"
      style={{
        backgroundColor: 'var(--wa-subheader-bg)',
        borderColor: 'var(--wa-border)',
      }}
    >
      {/* Row 1: Search input + regex toggle + sender + arrows */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap sm:flex-nowrap">
        <div
          className="flex items-center gap-1.5 flex-1 min-w-[160px] rounded-lg px-2.5 py-1.5 border"
          style={{
            backgroundColor: 'var(--wa-input-bg)',
            borderColor: regexError ? 'var(--wa-danger)' : 'transparent',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--wa-text-secondary)' }} />
          <input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onNavigate(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder={useRegex ? 'Regex search…' : 'Search messages, filenames…'}
            className="w-full bg-transparent outline-none text-[13.5px]"
            style={{ color: 'var(--wa-text-primary)' }}
          />
          <button
            type="button"
            onClick={onToggleRegex}
            className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold cursor-pointer shrink-0 border"
            style={{
              backgroundColor: useRegex ? 'var(--wa-teal-soft)' : 'transparent',
              borderColor: useRegex ? 'var(--wa-teal)' : 'transparent',
              color: useRegex ? 'var(--wa-teal)' : 'var(--wa-text-muted)',
            }}
            title="Toggle regular expression search"
            aria-label="Toggle regex search"
            aria-pressed={useRegex}
          >
            .*
          </button>
        </div>

        <select
          value={senderFilter}
          onChange={(e) => onChangeSender(e.target.value)}
          className="rounded-lg px-2 py-1.5 text-[12px] border cursor-pointer max-w-[130px]"
          style={{
            backgroundColor: 'var(--wa-input-bg)',
            borderColor: 'var(--wa-border-strong)',
            color: 'var(--wa-text-primary)',
          }}
          aria-label="Filter by sender"
        >
          <option value="ALL">All senders</option>
          {participants.map((p) => (
            <option key={p} value={p}>
              {nameOf(p)}
            </option>
          ))}
        </select>

        <input
          type="date"
          value={dateJump}
          onChange={(e) => {
            if (e.target.value) onJumpToDate(e.target.value);
          }}
          className="rounded-lg px-2 py-1 text-[12px] border cursor-pointer hidden md:block"
          style={{
            backgroundColor: 'var(--wa-input-bg)',
            borderColor: 'var(--wa-border-strong)',
            color: 'var(--wa-text-primary)',
          }}
          title="Jump to date"
          aria-label="Jump to date"
        />

        <div className="flex items-center gap-0.5 shrink-0 ml-auto">
          <span
            className="text-[11.5px] tabular-nums min-w-[50px] text-center"
            style={{ color: regexError ? 'var(--wa-danger)' : 'var(--wa-text-secondary)' }}
          >
            {regexError
              ? 'Bad regex'
              : matchCount > 0
                ? `${activeMatchIdx + 1} / ${matchCount}`
                : hasActiveFilter
                  ? '0 found'
                  : ''}
          </span>
          <button
            type="button"
            disabled={matchCount === 0}
            onClick={() => onNavigate(-1)}
            className="p-1 rounded-full hover:bg-black/10 disabled:opacity-35 cursor-pointer"
            aria-label="Previous match"
            title="Previous (Shift+Enter)"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={matchCount === 0}
            onClick={() => onNavigate(1)}
            className="p-1 rounded-full hover:bg-black/10 disabled:opacity-35 cursor-pointer"
            aria-label="Next match"
            title="Next (Enter)"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/10 cursor-pointer ml-0.5"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Row 2: Quick media/type filter chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto wa-scroll pb-0.5">
        {FILTER_CHIPS.map((chip) => {
          const active = mediaFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onChangeMediaFilter(chip.id)}
              className="px-2.5 py-0.5 rounded-full text-[11.5px] font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--wa-brand-fill)' : 'var(--wa-input-bg)',
                borderColor: active ? 'var(--wa-brand-fill)' : 'var(--wa-border-strong)',
                color: active ? '#f2f5f7' : 'var(--wa-text-secondary)',
              }}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
