import { CalendarRange, X } from 'lucide-react';
import type { ChatStats } from '../../lib/types';

export interface DateRangeFilter {
  from: string;
  to: string;
}

interface CalendarHeatmapSectionProps {
  dateCounts: ChatStats['dateCounts'];
  dateRange: DateRangeFilter;
  onChangeDateRange: (next: DateRangeFilter) => void;
  onJumpToDate: (dateKey: string) => void;
}

function getHeatColor(ratio: number): string {
  if (ratio <= 0) return 'var(--wa-border)';
  if (ratio < 0.25) return 'rgba(19, 77, 55, 0.38)';
  if (ratio < 0.5) return 'rgba(19, 77, 55, 0.65)';
  if (ratio < 0.75) return '#1a6649';
  return '#2d8a64';
}

/**
 * Reusable mini activity heatmap + From/To date-range filter.
 * Click any cell to jump straight to that date in the conversation.
 */
export function CalendarHeatmapSection({
  dateCounts,
  dateRange,
  onChangeDateRange,
  onJumpToDate,
}: CalendarHeatmapSectionProps) {
  if (dateCounts.length === 0) return null;

  const maxCount = Math.max(1, ...dateCounts.map((d) => d.count));
  const minKey = dateCounts[0].dateKey;
  const maxKey = dateCounts[dateCounts.length - 1].dateKey;
  const hasFilter = Boolean(dateRange.from || dateRange.to);

  // Cap visual heatmap to most recent 140 active days so it stays snappy
  const cells = dateCounts.slice(-140);

  return (
    <section
      className="rounded-xl p-3.5 space-y-3"
      style={{ backgroundColor: 'var(--wa-card-bg)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--wa-text-secondary)' }}
        >
          <CalendarRange className="w-3.5 h-3.5" style={{ color: 'var(--wa-teal)' }} />
          Calendar & date range
        </div>
        {hasFilter && (
          <button
            type="button"
            onClick={() => onChangeDateRange({ from: '', to: '' })}
            className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
            style={{ color: 'var(--wa-teal)' }}
          >
            <X className="w-3 h-3" /> Clear
          </button>
        )}
      </div>

      {/* Activity heatmap grid */}
      <div className="flex flex-wrap gap-[3px]" aria-label="Daily activity heatmap">
        {cells.map((dc) => {
          const inRange =
            (!dateRange.from || dc.dateKey >= dateRange.from) &&
            (!dateRange.to || dc.dateKey <= dateRange.to);
          return (
            <button
              key={dc.dateKey}
              type="button"
              onClick={() => onJumpToDate(dc.dateKey)}
              className="w-[11px] h-[11px] rounded-[2px] cursor-pointer transition-transform hover:scale-125"
              style={{
                backgroundColor: getHeatColor(dc.count / maxCount),
                opacity: inRange ? 1 : 0.28,
              }}
              title={`${dc.label}: ${dc.count} messages (click to jump)`}
              aria-label={`Jump to ${dc.label}, ${dc.count} messages`}
            />
          );
        })}
      </div>

      {/* Date range filter inputs */}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[11px] space-y-1" style={{ color: 'var(--wa-text-secondary)' }}>
          <span>From</span>
          <input
            type="date"
            value={dateRange.from}
            min={minKey}
            max={dateRange.to || maxKey}
            onChange={(e) => onChangeDateRange({ ...dateRange, from: e.target.value })}
            className="w-full rounded-lg px-2 py-1 text-[12px] border"
            style={{
              backgroundColor: 'var(--wa-input-bg)',
              borderColor: 'var(--wa-border-strong)',
              color: 'var(--wa-text-primary)',
            }}
          />
        </label>
        <label className="text-[11px] space-y-1" style={{ color: 'var(--wa-text-secondary)' }}>
          <span>To</span>
          <input
            type="date"
            value={dateRange.to}
            min={dateRange.from || minKey}
            max={maxKey}
            onChange={(e) => onChangeDateRange({ ...dateRange, to: e.target.value })}
            className="w-full rounded-lg px-2 py-1 text-[12px] border"
            style={{
              backgroundColor: 'var(--wa-input-bg)',
              borderColor: 'var(--wa-border-strong)',
              color: 'var(--wa-text-primary)',
            }}
          />
        </label>
      </div>

      {hasFilter && (
        <div className="text-[11px]" style={{ color: 'var(--wa-teal)' }}>
          Filtering chat timeline{dateRange.from ? ` from ${dateRange.from}` : ''}
          {dateRange.to ? ` to ${dateRange.to}` : ''}.
        </div>
      )}
    </section>
  );
}
