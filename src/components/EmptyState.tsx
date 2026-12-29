import { FileArchive, Lock, ShieldCheck, Upload } from 'lucide-react';
import { WhatsAppLogo } from './WhatsAppGlyphs';

interface EmptyStateProps {
  onPickFile: () => void;
  showDoodle: boolean;
}

export function EmptyState({ onPickFile, showDoodle }: EmptyStateProps) {
  return (
    <div
      className={`flex-1 h-full overflow-y-auto wa-scroll flex flex-col items-center justify-center p-4 sm:p-10 wa-wallpaper ${
        showDoodle ? '' : 'wa-wallpaper-solid'
      }`}
    >
      <div
        className="relative max-w-[490px] w-full rounded-2xl p-6 sm:p-10 text-center shadow-lg border my-auto"
        style={{
          backgroundColor: 'var(--wa-panel-bg)',
          borderColor: 'var(--wa-border)',
        }}
      >
        <div className="flex justify-center mb-5">
          <WhatsAppLogo className="w-16 h-16 drop-shadow-sm" />
        </div>

        <h1 className="text-[24px] font-normal tracking-tight">
          WhatsApp Chat Visualizer
        </h1>
        <p
          className="mt-2.5 text-[14px] leading-relaxed"
          style={{ color: 'var(--wa-text-secondary)' }}
        >
          Drop any exported WhatsApp <code className="wa-code">.zip</code> archive (with photos,
          videos, stickers, voice notes & documents) or <code className="wa-code">.txt</code> file
          to explore it inside a faithful WhatsApp Web replica.
        </p>

        <button
          type="button"
          onClick={onPickFile}
          className="mt-7 w-full flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed py-8 px-4 transition-colors cursor-pointer group hover:border-[#134d37]"
          style={{
            borderColor: 'var(--wa-border-strong)',
            backgroundColor: 'var(--wa-card-bg)',
          }}
        >
          <span
            className="w-12 h-12 rounded-full flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform"
            style={{ backgroundColor: 'var(--wa-brand-fill)' }}
          >
            <Upload className="w-6 h-6" />
          </span>
          <span className="text-[14.5px] font-medium mt-1">
            Click to choose .zip, .txt, .json, or .db
          </span>
          <span className="text-[12px] flex items-center gap-1.5" style={{ color: 'var(--wa-text-secondary)' }}>
            <FileArchive className="w-3.5 h-3.5" />
            Or drag and drop anywhere on this window
          </span>
        </button>

        <div
          className="mt-6 pt-5 border-t grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-[12px]"
          style={{ borderColor: 'var(--wa-border)', color: 'var(--wa-text-secondary)' }}
        >
          <div>
            <div className="font-semibold mb-0.5" style={{ color: 'var(--wa-text-primary)' }}>
              Android & iOS exports
            </div>
            <div>Supports media, stickers, voice notes, locations, edits, mentions & deleted notices.</div>
          </div>
          <div>
            <div className="font-semibold mb-0.5 flex items-center gap-1" style={{ color: 'var(--wa-text-primary)' }}>
              <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--wa-teal)' }} />
              100% private & local
            </div>
            <div>Everything is unpacked inside your browser. Zero server uploads.</div>
          </div>
        </div>

        <p
          className="mt-4 pt-3 border-t text-[11.5px] leading-relaxed text-left"
          style={{ borderColor: 'var(--wa-border)', color: 'var(--wa-text-muted)' }}
        >
          <strong style={{ color: 'var(--wa-text-secondary)' }}>Note on replies & reactions:</strong>{' '}
          WhatsApp&apos;s standard <code className="wa-code">.zip</code> / <code className="wa-code">.txt</code>{' '}
          export omits reply quotes and emoji reactions. For full quoted reply threads and reactions,
          upload a structured <code className="wa-code">.json</code> export or a decrypted Android{' '}
          <code className="wa-code">msgstore.db</code> backup (parsed locally via lazy-loaded WebAssembly SQLite).
        </p>
      </div>

      <div
        className="relative mt-6 flex items-center gap-1.5 text-[12px]"
        style={{ color: 'var(--wa-text-secondary)' }}
      >
        <Lock className="w-3.5 h-3.5" />
        <span>Your chat files never leave your device</span>
      </div>
    </div>
  );
}
