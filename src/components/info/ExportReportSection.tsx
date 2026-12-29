import { FileCode2, FileSpreadsheet, Printer } from 'lucide-react';
import { exportChatCsv, exportChatHtml, printChatReport } from '../../lib/exportReport';
import type { ParsedChat } from '../../lib/types';
import type { DateRangeFilter } from './CalendarHeatmapSection';

interface ExportReportSectionProps {
  chat: ParsedChat;
  displayTitle: string;
  nameOf: (raw: string | null | undefined) => string;
  meSender: string | null;
  dateRange: DateRangeFilter;
}

export function ExportReportSection({
  chat,
  displayTitle,
  nameOf,
  meSender,
  dateRange,
}: ExportReportSectionProps) {
  const activeRange =
    dateRange.from || dateRange.to ? dateRange : undefined;

  return (
    <section
      className="rounded-xl p-3.5 space-y-2.5"
      style={{ backgroundColor: 'var(--wa-card-bg)' }}
    >
      <div
        className="text-[12px] font-semibold uppercase tracking-wider"
        style={{ color: 'var(--wa-text-secondary)' }}
      >
        Export report {activeRange ? '(filtered range)' : ''}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => exportChatCsv(chat, nameOf, activeRange)}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11.5px] font-medium cursor-pointer hover:bg-black/5 transition-colors"
          style={{
            backgroundColor: 'var(--wa-panel-bg)',
            borderColor: 'var(--wa-border)',
            color: 'var(--wa-text-primary)',
          }}
        >
          <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--wa-teal)' }} />
          <span>CSV</span>
        </button>
        <button
          type="button"
          onClick={() => exportChatHtml(chat, displayTitle, nameOf, meSender, activeRange)}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11.5px] font-medium cursor-pointer hover:bg-black/5 transition-colors"
          style={{
            backgroundColor: 'var(--wa-panel-bg)',
            borderColor: 'var(--wa-border)',
            color: 'var(--wa-text-primary)',
          }}
        >
          <FileCode2 className="w-4 h-4" style={{ color: 'var(--wa-teal)' }} />
          <span>HTML</span>
        </button>
        <button
          type="button"
          onClick={() => printChatReport(chat, displayTitle, nameOf, meSender, activeRange)}
          className="flex flex-col items-center gap-1 py-2 px-1 rounded-lg border text-[11.5px] font-medium cursor-pointer hover:bg-black/5 transition-colors"
          style={{
            backgroundColor: 'var(--wa-panel-bg)',
            borderColor: 'var(--wa-border)',
            color: 'var(--wa-text-primary)',
          }}
        >
          <Printer className="w-4 h-4" style={{ color: 'var(--wa-teal)' }} />
          <span>Print / PDF</span>
        </button>
      </div>
    </section>
  );
}
