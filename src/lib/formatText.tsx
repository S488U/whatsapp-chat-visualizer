import type { ReactNode } from 'react';

function highlightTerm(text: string, query: string, keyPrefix: string): ReactNode {
  if (!query) return text;
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let matchIdx = lowerText.indexOf(lowerQuery, cursor);
  let n = 0;

  while (matchIdx !== -1) {
    if (matchIdx > cursor) {
      parts.push(text.slice(cursor, matchIdx));
    }
    parts.push(
      <mark key={`${keyPrefix}-h-${n++}`} className="wa-highlight">
        {text.slice(matchIdx, matchIdx + query.length)}
      </mark>,
    );
    cursor = matchIdx + query.length;
    matchIdx = lowerText.indexOf(lowerQuery, cursor);
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts.length === 1 ? parts[0] : parts;
}

// Combined tokenizer for code blocks, inline code, URLs, @mentions, bold, italic, strikethrough
const TOKEN_RE =
  /(```[\s\S]+?```|`[^`\n]+`|https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)?|@(?:\+?\d[\d\s-]{5,}\d|[A-Za-z0-9_.-]+)|\*[^*\n]+?\*|_[^_\n]+?_|~[^~\n]+?~)/g;

export function formatWhatsAppText(
  text: string,
  searchQuery = '',
  onMentionClick?: (mention: string) => void,
): ReactNode {
  if (!text) return null;
  const lines = text.split('\n');
  const out: ReactNode[] = [];

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) out.push(<br key={`br-${lineIdx}`} />);
    if (!line) return;

    const nodes: ReactNode[] = [];
    let lastIndex = 0;
    let m: RegExpExecArray | null;
    TOKEN_RE.lastIndex = 0;

    while ((m = TOKEN_RE.exec(line)) !== null) {
      if (m.index > lastIndex) {
        nodes.push(
          <span key={`t-${lineIdx}-${lastIndex}`}>
            {highlightTerm(line.slice(lastIndex, m.index), searchQuery, `t-${lineIdx}-${lastIndex}`)}
          </span>,
        );
      }

      const token = m[0];
      const key = `tok-${lineIdx}-${m.index}`;

      if (token.startsWith('```') && token.endsWith('```') && token.length > 6) {
        nodes.push(
          <code key={key} className="wa-codeblock">
            {highlightTerm(token.slice(3, -3), searchQuery, key)}
          </code>,
        );
      } else if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
        nodes.push(
          <code key={key} className="wa-code">
            {highlightTerm(token.slice(1, -1), searchQuery, key)}
          </code>,
        );
      } else if (token.startsWith('http://') || token.startsWith('https://')) {
        const cleanUrl = token.replace(/[.,;:!?]+$/, '');
        const trailing = token.slice(cleanUrl.length);
        nodes.push(
          <a
            key={key}
            href={cleanUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="wa-link"
            onClick={(e) => e.stopPropagation()}
          >
            {highlightTerm(cleanUrl, searchQuery, key)}
          </a>,
        );
        if (trailing) nodes.push(trailing);
      } else if (token.startsWith('@') && token.length > 1) {
        const prevChar = m.index > 0 ? line[m.index - 1] : ' ';
        if (/[A-Za-z0-9]/.test(prevChar)) {
          // Part of an email address (not a mention)
          nodes.push(highlightTerm(token, searchQuery, key));
        } else {
          const cleanMention = token.slice(1).trim();
          nodes.push(
            <button
              key={key}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMentionClick?.(cleanMention);
              }}
              className="wa-link font-medium cursor-pointer inline p-0 bg-transparent border-0"
              title={`Jump to ${cleanMention}'s previous message`}
            >
              {highlightTerm(token, searchQuery, key)}
            </button>,
          );
        }
      } else if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
        nodes.push(
          <strong key={key} className="font-semibold">
            {highlightTerm(token.slice(1, -1), searchQuery, key)}
          </strong>,
        );
      } else if (token.startsWith('_') && token.endsWith('_') && token.length > 2) {
        // Avoid turning snake_case words into italics
        const prevChar = m.index > 0 ? line[m.index - 1] : ' ';
        const nextChar = m.index + token.length < line.length ? line[m.index + token.length] : ' ';
        if (/\w/.test(prevChar) || /\w/.test(nextChar)) {
          nodes.push(highlightTerm(token, searchQuery, key));
        } else {
          nodes.push(
            <em key={key} className="italic">
              {highlightTerm(token.slice(1, -1), searchQuery, key)}
            </em>,
          );
        }
      } else if (token.startsWith('~') && token.endsWith('~') && token.length > 2) {
        nodes.push(
          <del key={key} className="line-through">
            {highlightTerm(token.slice(1, -1), searchQuery, key)}
          </del>,
        );
      } else {
        nodes.push(highlightTerm(token, searchQuery, key));
      }

      lastIndex = m.index + token.length;
    }

    if (lastIndex < line.length) {
      nodes.push(
        <span key={`tail-${lineIdx}-${lastIndex}`}>
          {highlightTerm(line.slice(lastIndex), searchQuery, `tail-${lineIdx}`)}
        </span>,
      );
    }

    out.push(...nodes);
  });

  return out;
}
