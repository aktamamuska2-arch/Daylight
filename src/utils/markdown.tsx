import React from 'react';

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b_${keyCounter++}`} className="font-semibold text-[var(--dl-text-main)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c_${keyCounter++}`}
          className="font-mono text-[0.88em] px-1.5 py-0.5 rounded bg-[var(--dl-bg-elevated)] text-[var(--dl-accent-secondary)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i_${keyCounter++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

interface MarkdownViewProps {
  content: string;
  className?: string;
}

export const MarkdownView: React.FC<MarkdownViewProps> = ({ content, className = '' }) => {
  const lines = content.split('\n');
  const elements: React.ReactNode[] = [];
  let i = 0;
  let keyIdx = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code blocks
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      elements.push(
        <div
          key={`code_${keyIdx++}`}
          className="my-2.5 rounded-[10px] border border-[var(--dl-border)] bg-[var(--dl-bg-main)] overflow-hidden"
        >
          {lang ? (
            <div className="px-3 py-1.5 text-[11px] font-mono text-[var(--dl-text-secondary)] border-b border-[var(--dl-border)] bg-[var(--dl-bg-secondary)]">
              {lang}
            </div>
          ) : null}
          <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-[var(--dl-text-main)]">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      elements.push(
        <h4 key={`h3_${keyIdx++}`} className="text-sm font-semibold text-[var(--dl-text-main)] mt-3 mb-1">
          {renderInlineFormatting(line.slice(4))}
        </h4>
      );
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h3 key={`h2_${keyIdx++}`} className="text-base font-semibold text-[var(--dl-text-main)] mt-3.5 mb-1.5">
          {renderInlineFormatting(line.slice(3))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h2 key={`h1_${keyIdx++}`} className="text-lg font-semibold text-[var(--dl-text-main)] mt-4 mb-2">
          {renderInlineFormatting(line.slice(2))}
        </h2>
      );
      i++;
      continue;
    }

    // Checklist items
    if (/^\s*-\s+\[[ xX]\]\s+/.test(line)) {
      const checked = /^\s*-\s+\[[xX]\]/.test(line);
      const label = line.replace(/^\s*-\s+\[[ xX]\]\s+/, '');
      elements.push(
        <div key={`chk_${keyIdx++}`} className="flex items-start gap-2 my-1 text-sm">
          <span
            className={`mt-1 inline-flex w-3.5 h-3.5 items-center justify-center rounded border text-[10px] ${
              checked
                ? 'border-[var(--dl-success)] bg-[var(--dl-success)]/20 text-[var(--dl-success)]'
                : 'border-[var(--dl-border-strong)] text-transparent'
            }`}
            aria-hidden="true"
          >
            ✓
          </span>
          <span className={checked ? 'line-through text-[var(--dl-text-secondary)]' : ''}>
            {renderInlineFormatting(label)}
          </span>
        </div>
      );
      i++;
      continue;
    }

    // Unordered lists
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      elements.push(
        <ul key={`ul_${keyIdx++}`} className="list-disc pl-5 my-1.5 space-y-1 text-sm">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered lists
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      elements.push(
        <ol key={`ol_${keyIdx++}`} className="list-decimal pl-5 my-1.5 space-y-1 text-sm">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Blank lines
    if (line.trim() === '') {
      elements.push(<div key={`sp_${keyIdx++}`} className="h-2" />);
      i++;
      continue;
    }

    // Standard paragraph
    elements.push(
      <p key={`p_${keyIdx++}`} className="text-sm leading-relaxed text-[var(--dl-text-main)]/95">
        {renderInlineFormatting(line)}
      </p>
    );
    i++;
  }

  return <div className={`space-y-0.5 break-words ${className}`}>{elements}</div>;
};
