export function WhatsAppLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="22" fill="#134d37" />
      <path
        d="M24 11C16.82 11 11 16.65 11 23.62c0 2.48.74 4.8 2.02 6.75L11.2 37l6.85-1.78A13.17 13.17 0 0 0 24 36.24c7.18 0 13-5.65 13-12.62S31.18 11 24 11Z"
        fill="#ffffff"
      />
      <path
        d="M20.47 18.62c-.32-.72-.67-.73-.98-.75-.25-.01-.54-.01-.83-.01-.29 0-.75.11-1.15.54-.39.43-1.51 1.48-1.51 3.6 0 2.13 1.55 4.18 1.77 4.47.22.29 2.99 4.79 7.38 6.53 3.65 1.44 4.39 1.15 5.18 1.08.79-.07 2.55-1.04 2.91-2.05.36-1.01.36-1.87.25-2.05-.11-.18-.39-.29-.83-.5-.43-.22-2.55-1.26-2.95-1.4-.39-.14-.68-.22-.97.22-.29.43-1.11 1.4-1.36 1.69-.25.29-.5.32-.93.11-.43-.22-1.82-.67-3.46-2.14-1.28-1.14-2.14-2.55-2.39-2.98-.25-.43-.03-.66.19-.88.19-.19.43-.5.65-.75.22-.25.29-.43.43-.72.14-.29.07-.54-.04-.75-.11-.22-.94-2.34-1.32-3.2Z"
        fill="#134d37"
      />
    </svg>
  );
}

/** Authentic WhatsApp double-check read receipt tick */
export function DoubleTick({ className = 'w-[16px] h-[11px]', read = true }: { className?: string; read?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 11"
      width="16"
      height="11"
      fill="none"
      className={className}
      style={{ color: read ? 'var(--wa-tick-read)' : 'currentColor' }}
      aria-hidden="true"
    >
      <path
        d="M11.071.653a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-2.405-2.272a.463.463 0 0 0-.336-.146.47.47 0 0 0-.343.146l-.311.31a.445.445 0 0 0-.14.337c0 .136.047.25.14.343l2.996 2.996a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.36-.273Zm3.68 0a.457.457 0 0 0-.304-.102.493.493 0 0 0-.381.178l-6.19 7.636-1.2-1.134-.643.789 1.655 1.655a.724.724 0 0 0 .501.203.697.697 0 0 0 .546-.266l6.646-8.417a.497.497 0 0 0 .108-.299.441.441 0 0 0-.19-.374l-.36-.273Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Modern rounded incoming (left) bubble tail */
export function TailIn() {
  return (
    <svg
      viewBox="0 0 10 14"
      width="10"
      height="14"
      className="pointer-events-none select-none"
      aria-hidden="true"
      style={{ position: 'absolute', top: 0, left: -7, color: 'var(--wa-bubble-in)' }}
    >
      <path
        fill="currentColor"
        d="M2.2 0H10v13.2L1.1 2.9C.1 1.7.8 0 2.2 0Z"
      />
    </svg>
  );
}

/** Modern rounded outgoing (right) bubble tail */
export function TailOut() {
  return (
    <svg
      viewBox="0 0 10 14"
      width="10"
      height="14"
      className="pointer-events-none select-none"
      aria-hidden="true"
      style={{ position: 'absolute', top: 0, right: -7, color: 'var(--wa-bubble-out)' }}
    >
      <path
        fill="currentColor"
        d="M7.8 0H0v13.2L8.9 2.9C9.9 1.7 9.2 0 7.8 0Z"
      />
    </svg>
  );
}

/** Authentic WhatsApp half-dashed View Once circle with `1` */
export function ViewOnceIcon({ className = 'w-[18px] h-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3a9 9 0 0 0 0 18"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M12 3a9 9 0 0 1 0 18"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeDasharray="2.5 3.6"
      />
      <path
        d="M12.3 8.2v7.6M10.4 9.7l1.9-1.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  if (/^\+?\d[\d\s\-()]+$/.test(cleaned)) {
    return '#';
  }
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
