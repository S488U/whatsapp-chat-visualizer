export interface FilterPillItem {
  value: string;
  label: string;
  color: string;
  count?: number;
}

interface FilterPillsProps {
  title: string;
  summaryText?: string;
  selected: string;
  items: FilterPillItem[];
  onSelect: (value: string) => void;
}

/**
 * Reusable `All` + per-participant filter pill row used across
 * Activity charts, Emojis, Audio, and Stickers sections.
 */
export function FilterPills({
  title,
  summaryText,
  selected,
  items,
  onSelect,
}: FilterPillsProps) {
  if (items.length <= 1) return null;

  return (
    <section className="space-y-1.5 px-0.5">
      <div
        className="flex items-center justify-between text-[11px] uppercase tracking-wider font-semibold"
        style={{ color: 'var(--wa-text-secondary)' }}
      >
        <span>{title}</span>
        {summaryText && (
          <span
            className="normal-case font-normal tabular-nums"
            style={{ color: 'var(--wa-text-muted)' }}
          >
            {summaryText}
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto wa-scroll py-0.5">
        <button
          type="button"
          onClick={() => onSelect('ALL')}
          className="px-2.5 py-1 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer"
          style={{
            backgroundColor: selected === 'ALL' ? 'var(--wa-brand-fill)' : 'var(--wa-card-bg)',
            borderColor:
              selected === 'ALL' ? 'var(--wa-brand-fill)' : 'var(--wa-border-strong)',
            color: selected === 'ALL' ? '#f2f5f7' : 'var(--wa-text-primary)',
          }}
        >
          All
        </button>
        {items.map((item) => {
          const active = selected === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => onSelect(item.value)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium border transition-colors cursor-pointer max-w-full"
              style={{
                backgroundColor: active ? 'var(--wa-teal-soft)' : 'var(--wa-card-bg)',
                borderColor: active ? item.color : 'var(--wa-border-strong)',
                color: 'var(--wa-text-primary)',
              }}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate max-w-[130px]">{item.label}</span>
              {item.count !== undefined && (
                <span className="text-[10.5px] tabular-nums opacity-70">{item.count}</span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
