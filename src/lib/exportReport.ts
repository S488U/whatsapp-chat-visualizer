import type { ParsedChat } from './types';

function escapeCsv(val: string): string {
  const needsQuote = /[",\n\r]/.test(val);
  const safe = val.replace(/"/g, '""');
  return needsQuote ? `"${safe}"` : safe;
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'whatsapp-chat';
}

export function exportChatCsv(
  chat: ParsedChat,
  nameOf: (raw: string | null | undefined) => string,
  dateRange?: { from?: string; to?: string },
) {
  const rows = [
    ['Date', 'Time', 'Sender', 'Type', 'Message', 'Attachment', 'Links'].join(','),
  ];

  for (const m of chat.messages) {
    if (dateRange?.from && m.dateKey < dateRange.from) continue;
    if (dateRange?.to && m.dateKey > dateRange.to) continue;
    rows.push(
      [
        escapeCsv(m.dateKey),
        escapeCsv(m.timeLabel),
        escapeCsv(m.sender ? nameOf(m.sender) : 'System'),
        escapeCsv(m.attachment ? `media:${m.attachment.kind}` : m.kind),
        escapeCsv(m.text || m.contactCard?.name || m.poll?.question || ''),
        escapeCsv(m.attachment?.displayName ?? ''),
        escapeCsv(m.links.join(' ')),
      ].join(','),
    );
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  triggerDownload(blob, `${safeSlug(chat.title)}-export.csv`);
}

function buildHtmlReport(
  chat: ParsedChat,
  displayTitle: string,
  nameOf: (raw: string | null | undefined) => string,
  meSender: string | null,
  dateRange?: { from?: string; to?: string },
): string {
  const { stats } = chat;
  const filtered = chat.messages.filter((m) => {
    if (dateRange?.from && m.dateKey < dateRange.from) return false;
    if (dateRange?.to && m.dateKey > dateRange.to) return false;
    return true;
  });

  const senderSummary = stats.senderStats
    .map(
      (s) =>
        `<li><strong>${escapeHtml(nameOf(s.sender))}</strong>: ${s.count.toLocaleString()} msgs, ${s.words.toLocaleString()} words, ${s.voiceCount} voice, ${s.stickerCount} stickers</li>`,
    )
    .join('');

  const msgHtml = filtered
    .slice(0, 5000)
    .map((m) => {
      if (m.kind === 'system') {
        return `<div class="sys">${escapeHtml(m.text)}</div>`;
      }
      const isOut = m.sender !== null && m.sender === meSender;
      const body =
        m.text ||
        (m.attachment ? `[${m.attachment.kind}: ${m.attachment.displayName}]` : m.kind);
      return `<div class="row ${isOut ? 'out' : 'in'}">
        <div class="bubble">
          ${!isOut && chat.isGroup && m.sender ? `<div class="sender">${escapeHtml(nameOf(m.sender))}</div>` : ''}
          <div class="text">${escapeHtml(body).replace(/\n/g, '<br/>')}</div>
          <div class="meta">${escapeHtml(m.dateKey)} ${escapeHtml(m.timeLabel)}</div>
        </div>
      </div>`;
    })
    .join('');

  const truncatedNote =
    filtered.length > 5000
      ? `<p class="note">Showing first 5,000 of ${filtered.length.toLocaleString()} messages. Use CSV export for the complete dataset.</p>`
      : '';

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(displayTitle)} — WhatsApp Chat Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0b1014; color: #f2f5f7; margin: 0; padding: 24px; }
  .wrap { max-width: 820px; margin: 0 auto; }
  h1 { margin: 0 0 6px; font-size: 22px; }
  .sub { color: #8a969d; font-size: 13px; margin-bottom: 18px; }
  .card { background: #161d22; border-radius: 12px; padding: 14px 18px; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 10px; }
  .stat { background: #1f272a; padding: 10px 12px; border-radius: 8px; }
  .stat .l { font-size: 11px; color: #8a969d; }
  .stat .v { font-size: 18px; font-weight: 600; margin-top: 2px; }
  ul { margin: 8px 0 0; padding-left: 18px; font-size: 13px; color: #cbd3d8; }
  .row { display: flex; margin: 4px 0; }
  .row.out { justify-content: flex-end; }
  .bubble { max-width: 72%; padding: 8px 12px; border-radius: 14px; font-size: 13.5px; line-height: 1.4; }
  .in .bubble { background: #1f272a; }
  .out .bubble { background: #134d37; }
  .sender { font-size: 11px; font-weight: 600; color: #48ad83; margin-bottom: 2px; }
  .meta { font-size: 10.5px; opacity: 0.7; text-align: right; margin-top: 3px; }
  .sys { text-align: center; font-size: 11.5px; color: #9ba6ad; margin: 10px 0; }
  .note { color: #8a969d; font-size: 12px; text-align: center; margin-top: 16px; }
  @media print {
    body { background: #fff; color: #111; padding: 10px; }
    .card { background: #f4f6f7; }
    .stat, .in .bubble { background: #eee; color: #111; }
    .out .bubble { background: #d8fdd2; color: #111; }
    .sub, .stat .l, .meta, .sys, ul { color: #444; }
  }
</style>
</head>
<body>
<div class="wrap">
  <h1>${escapeHtml(displayTitle)}</h1>
  <div class="sub">${filtered.length.toLocaleString()} messages exported • Generated ${new Date().toLocaleString()}${dateRange?.from || dateRange?.to ? ` • Range: ${dateRange?.from || 'start'} to ${dateRange?.to || 'latest'}` : ''}</div>
  <div class="card">
    <div class="grid">
      <div class="stat"><div class="l">Total Messages</div><div class="v">${stats.totalMessages.toLocaleString()}</div></div>
      <div class="stat"><div class="l">Total Words</div><div class="v">${stats.totalWords.toLocaleString()}</div></div>
      <div class="stat"><div class="l">Active Days</div><div class="v">${stats.dateCount}</div></div>
      <div class="stat"><div class="l">Longest Streak</div><div class="v">${stats.longestStreakDays}d</div></div>
    </div>
    <ul>${senderSummary}</ul>
  </div>
  ${msgHtml}
  ${truncatedNote}
</div>
</body>
</html>`;
}

export function exportChatHtml(
  chat: ParsedChat,
  displayTitle: string,
  nameOf: (raw: string | null | undefined) => string,
  meSender: string | null,
  dateRange?: { from?: string; to?: string },
) {
  const html = buildHtmlReport(chat, displayTitle, nameOf, meSender, dateRange);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `${safeSlug(displayTitle)}-report.html`);
}

export function printChatReport(
  chat: ParsedChat,
  displayTitle: string,
  nameOf: (raw: string | null | undefined) => string,
  meSender: string | null,
  dateRange?: { from?: string; to?: string },
) {
  const html = buildHtmlReport(chat, displayTitle, nameOf, meSender, dateRange);
  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    // Fallback if popup blocked: download HTML so user can print it
    exportChatHtml(chat, displayTitle, nameOf, meSender, dateRange);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => win.print(), 350);
}
