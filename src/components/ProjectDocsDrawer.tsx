import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import overviewDoc from '../../docs/01-project-overview.md?raw';
import userGuideDoc from '../../docs/02-user-guide.md?raw';
import techArchDoc from '../../docs/03-tech-architecture.md?raw';
import skillsDoc from '../../docs/04-engineering-skills.md?raw';
import type { Language } from '../types/horology';
import { CloseIcon, CopyIcon, CrestIcon, DocumentIcon } from './Icons';

export interface ProjectDocEntry {
  id: string;
  index: number;
  code: string;
  filename: string;
  tabLabelVi: string;
  tabLabelEn: string;
  titleVi: string;
  titleEn: string;
  content: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: 'overview',
    index: 0,
    code: '01',
    filename: 'docs/01-project-overview.md',
    tabLabelVi: '01 Tổng Quan',
    tabLabelEn: '01 Overview',
    titleVi: 'Tổng Quan Dự Án & Giá Trị Kinh Doanh',
    titleEn: 'Project Overview & Domain ROI',
    content: overviewDoc,
  },
  {
    id: 'user-guide',
    index: 1,
    code: '02',
    filename: 'docs/02-user-guide.md',
    tabLabelVi: '02 Hướng Dẫn',
    tabLabelEn: '02 User Guide',
    titleVi: 'Hướng Dẫn Tương Tác Bàn Chế Tác 3D',
    titleEn: 'Interactive 3D Workbench User Guide',
    content: userGuideDoc,
  },
  {
    id: 'tech-architecture',
    index: 2,
    code: '03',
    filename: 'docs/03-tech-architecture.md',
    tabLabelVi: '03 Công Nghệ',
    tabLabelEn: '03 Tech Stack',
    titleVi: 'Công Nghệ Bên Trong & Kiến Trúc 60 FPS',
    titleEn: 'Tech Stack, Shaders & 60 FPS Architecture',
    content: techArchDoc,
  },
  {
    id: 'engineering-skills',
    index: 3,
    code: '04',
    filename: 'docs/04-engineering-skills.md',
    tabLabelVi: '04 Kỹ Năng',
    tabLabelEn: '04 Skills',
    titleVi: 'Ma Trận Kỹ Năng Solution Architect',
    titleEn: 'Engineering Skills Matrix',
    content: skillsDoc,
  },
] as const;

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string; slug: string }
  | { type: 'hr' }
  | { type: 'code'; lang: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'paragraph'; text: string };

export interface DocSectionAnchor {
  slug: string;
  text: string;
}

function slugifyHeading(raw: string, ordinal: number): string {
  const ascii = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `doc-sec-${ordinal}-${ascii || 'section'}`;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Pure deterministic GitHub-Flavored Markdown parser (zero innerHTML / zero eval).
 */
export function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;
  let headingSeq = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^```([a-zA-Z0-9_+-]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1] || 'text';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings # .. ####
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      headingSeq += 1;
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      blocks.push({
        type: 'heading',
        level,
        text,
        slug: slugifyHeading(text, headingSeq),
      });
      i += 1;
      continue;
    }

    // GFM Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, '').trim());
        i += 1;
      }
      blocks.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        /^```/.test(curTrim) ||
        /^#{1,4}\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        curTrim.startsWith('> ') ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        (curTrim.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    } else {
      i += 1;
    }
  }

  return blocks;
}

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('#')
  );
}

/**
 * Pure React JSX inline Markdown formatter (bold, italic, inline code, safe links).
 */
function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let seq = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    seq += 1;
    const key = `${keyPrefix}-t-${seq}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded-[2px] border border-[var(--border)] bg-[var(--bg-subtle)] px-1 py-0.5 font-mono-tech text-[11.5px] font-medium text-[var(--gold-text)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--ink)]">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic text-[var(--ink-secondary)]">
          {renderInlineMarkdown(token.slice(1, -1), `${key}-i`)}
        </em>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch && isSafeHref(linkMatch[2])) {
        const isExternal = !linkMatch[2].startsWith('#');
        nodes.push(
          <a
            key={key}
            href={linkMatch[2]}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="font-medium text-[var(--gold-text)] underline decoration-[var(--gold)]/60 underline-offset-2 hover:text-[var(--ink)]"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  open?: boolean;
  onClose?: () => void;
  language?: Language;
  initialTabIndex?: number;
}

export function ProjectDocsDrawer({
  open: controlledOpen,
  onClose,
  language = 'en',
  initialTabIndex = 0,
}: ProjectDocsDrawerProps) {
  const isControlled = typeof controlledOpen === 'boolean';
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const [activeTabIndex, setActiveTabIndex] = useState(() =>
    Math.max(0, Math.min(PROJECT_DOCS.length - 1, initialTabIndex)),
  );
  const [copiedNotice, setCopiedNotice] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const handleClose = useCallback(() => {
    if (onClose) {
      onClose();
    } else {
      setInternalOpen(false);
    }
  }, [onClose]);

  // Pause background WebGL stage cleanly while reading documentation (0% background GPU)
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: isOpen } }),
    );
    return () => {
      if (isOpen) {
        window.dispatchEvent(
          new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: false } }),
        );
      }
    };
  }, [isOpen]);

  // Escape key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const activeDoc = PROJECT_DOCS[activeTabIndex] ?? PROJECT_DOCS[0];

  const blocks = useMemo(
    () => parseMarkdownBlocks(activeDoc.content),
    [activeDoc.content],
  );

  const sections = useMemo<DocSectionAnchor[]>(() => {
    return blocks
      .filter(
        (b): b is Extract<MarkdownBlock, { type: 'heading' }> =>
          b.type === 'heading' && b.level === 2,
      )
      .map((b) => ({ slug: b.slug, text: b.text }));
  }, [blocks]);

  const handleSelectTab = (idx: number) => {
    setActiveTabIndex(idx);
    setCopiedNotice(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  };

  const handleJumpSection = (slug: string) => {
    const target = document.getElementById(slug);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyMarkdown = () => {
    const text = activeDoc.content;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopiedNotice(true);
          window.setTimeout(() => setCopiedNotice(false), 1800);
        })
        .catch(() => {
          setCopiedNotice(false);
        });
    }
  };

  return (
    <>
      {!isControlled && (
        <button
          type="button"
          data-testid="project-docs-launcher"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => setInternalOpen(true)}
          className="no-print fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-3 py-2 font-mono-tech text-[10.5px] font-semibold tracking-wider text-[#f7f3eb] shadow-xl transition hover:bg-[#143d2e] cursor-pointer"
        >
          <DocumentIcon className="h-3.5 w-3.5 shrink-0 text-[#d8b263]" />
          <span>{language === 'vi' ? 'Tài Liệu Dự Án' : 'Docs & Tech'}</span>
        </button>
      )}

      {isOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex justify-end bg-[#040e0a]/72"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleClose();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={
              language === 'vi'
                ? 'Hồ sơ tài liệu kỹ thuật dự án CHRONOS HOROLOGY'
                : 'CHRONOS HOROLOGY Engineering Documentation Dossier'
            }
            data-testid="project-docs-drawer"
            className="flex h-full w-full max-w-[880px] flex-col overflow-hidden border-l-2 border-[#b58931] bg-[var(--surface)] text-[var(--ink)] shadow-2xl"
          >
            {/* Deep Geneva Racing Emerald Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-[#b58931] bg-[#0d2b20] px-4 py-3 text-[#f7f3eb] sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <CrestIcon className="h-6 w-6 shrink-0 text-[#d8b263]" />
                <div className="min-w-0">
                  <p className="font-mono-tech text-[9px] font-semibold tracking-[0.2em] uppercase text-[#d8b263]">
                    {language === 'vi'
                      ? 'HỒ SƠ KỸ THUẬT GENÈVE • 4 TÀI LIỆU ĐỘC LẬP'
                      : 'CHRONOS GENÈVE • ENGINEERING DOSSIER (4 FILES)'}
                  </p>
                  <h2 className="truncate text-[17px] font-semibold leading-tight tracking-tight text-[#fffdf9] sm:text-[19px]">
                    {language === 'vi' ? activeDoc.titleVi : activeDoc.titleEn}
                  </h2>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-testid="project-docs-copy-btn"
                  onClick={handleCopyMarkdown}
                  className="inline-flex h-[30px] items-center gap-1.5 rounded-[2px] border border-[#b58931]/65 bg-[#12382a] px-2.5 font-mono-tech text-[10px] font-semibold tracking-wider text-[#f7f3eb] transition hover:border-[#e8c97e] hover:bg-[#194c39] cursor-pointer"
                >
                  <CopyIcon className="h-3.5 w-3.5 shrink-0 text-[#d8b263]" />
                  <span>
                    {copiedNotice
                      ? language === 'vi'
                        ? 'Đã Chép'
                        : 'Copied'
                      : language === 'vi'
                        ? 'Chép MD'
                        : 'Copy MD'}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="project-docs-close-btn"
                  onClick={handleClose}
                  aria-label={language === 'vi' ? 'Đóng tài liệu' : 'Close documentation'}
                  className="inline-flex h-[30px] items-center gap-1 rounded-[2px] border border-[#b58931]/55 bg-[#061811] px-2 font-mono-tech text-[10px] font-semibold tracking-wider text-[#e8dfcf] transition hover:border-[#e8c97e] hover:text-white cursor-pointer"
                >
                  <CloseIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">ESC</span>
                </button>
              </div>
            </div>

            {/* 4 Standalone Document Tabs */}
            <div
              role="tablist"
              aria-label={language === 'vi' ? 'Danh mục tài liệu dự án' : 'Project documentation tabs'}
              className="grid shrink-0 grid-cols-2 gap-1.5 border-b border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2 sm:grid-cols-4 sm:px-5"
            >
              {PROJECT_DOCS.map((doc) => {
                const selected = doc.index === activeTabIndex;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    data-testid={`project-docs-tab-${doc.index}`}
                    onClick={() => handleSelectTab(doc.index)}
                    className={`rounded-[2px] border px-2.5 py-1.5 text-left font-mono-tech text-[10.5px] font-semibold tracking-wide transition cursor-pointer ${
                      selected
                        ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb] shadow-sm'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="block truncate">
                      {language === 'vi' ? doc.tabLabelVi : doc.tabLabelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* File Provenance + Quick Section Jump Bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 sm:px-5">
              <span className="font-mono-tech text-[10px] font-semibold tracking-wider text-[var(--gold-text)]">
                FILE: {activeDoc.filename}
              </span>
              {sections.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {sections.map((sec, idx) => (
                    <button
                      key={sec.slug}
                      type="button"
                      onClick={() => handleJumpSection(sec.slug)}
                      className="rounded-[2px] border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono-tech text-[9.5px] text-[var(--ink-secondary)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)] cursor-pointer"
                    >
                      S{idx + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Pure React JSX Rendered Markdown Body */}
            <div
              ref={scrollContainerRef}
              data-testid="project-docs-body"
              className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6"
            >
              <article className="mx-auto max-w-[780px] space-y-3.5 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                {blocks.map((block, idx) => {
                  const key = `${activeDoc.id}-b-${idx}`;

                  if (block.type === 'hr') {
                    return <div key={key} className="gold-rule my-4" role="separator" />;
                  }

                  if (block.type === 'heading') {
                    if (block.level === 1) {
                      return (
                        <h1
                          key={key}
                          id={block.slug}
                          className="border-b border-[var(--border-strong)] pb-2.5 text-[22px] font-bold leading-snug tracking-tight text-[var(--ink)] sm:text-[25px]"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2
                          key={key}
                          id={block.slug}
                          className="scroll-mt-3 pt-2.5 text-[17.5px] font-bold leading-snug tracking-tight text-[var(--ink)] sm:text-[19px]"
                        >
                          <span className="mr-2 inline-block h-3.5 w-1 rounded-[1px] bg-[var(--gold)] align-middle" />
                          {renderInlineMarkdown(block.text, key)}
                        </h2>
                      );
                    }
                    if (block.level === 3) {
                      return (
                        <h3
                          key={key}
                          id={block.slug}
                          className="pt-1 font-mono-tech text-xs font-bold tracking-[0.1em] uppercase text-[var(--gold-text)]"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h3>
                      );
                    }
                    return (
                      <h4
                        key={key}
                        id={block.slug}
                        className="font-mono-tech text-xs font-semibold text-[var(--ink)]"
                      >
                        {renderInlineMarkdown(block.text, key)}
                      </h4>
                    );
                  }

                  if (block.type === 'code') {
                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-[2px] border border-[#b58931]/45 bg-[#071610] text-[#ece5d8]"
                      >
                        <div className="flex items-center justify-between border-b border-[#b58931]/30 bg-[#0c231a] px-3 py-1 font-mono-tech text-[9.5px] tracking-widest uppercase text-[#d8b263]">
                          <span>{block.lang}</span>
                          <span>READ-ONLY</span>
                        </div>
                        <pre className="overflow-x-auto p-3 font-mono-tech text-[11.5px] leading-relaxed text-[#f2ece0]">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );
                  }

                  if (block.type === 'table') {
                    return (
                      <div
                        key={key}
                        className="overflow-x-auto rounded-[2px] border border-[var(--border-strong)]"
                      >
                        <table className="w-full border-collapse text-left text-[12.5px]">
                          <thead>
                            <tr className="border-b border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]">
                              {block.headers.map((header, hIdx) => (
                                <th
                                  key={`${key}-h-${hIdx}`}
                                  className="px-3 py-2 font-mono-tech text-[10.5px] font-semibold tracking-wider uppercase"
                                >
                                  {renderInlineMarkdown(header, `${key}-h-${hIdx}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {block.rows.map((row, rIdx) => (
                              <tr
                                key={`${key}-r-${rIdx}`}
                                className={
                                  rIdx % 2 === 0
                                    ? 'border-b border-[var(--border)] bg-[var(--surface)]'
                                    : 'border-b border-[var(--border)] bg-[var(--bg-subtle)]'
                                }
                              >
                                {block.headers.map((_, cIdx) => (
                                  <td
                                    key={`${key}-r-${rIdx}-c-${cIdx}`}
                                    className="px-3 py-2 align-top text-[var(--ink-secondary)]"
                                  >
                                    {renderInlineMarkdown(
                                      row[cIdx] ?? '',
                                      `${key}-r-${rIdx}-c-${cIdx}`,
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }

                  if (block.type === 'blockquote') {
                    return (
                      <blockquote
                        key={key}
                        className="border-l-2 border-[var(--gold)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-[13px] italic text-[var(--ink-secondary)]"
                      >
                        {block.lines.map((line, qIdx) => (
                          <p key={`${key}-q-${qIdx}`} className={qIdx > 0 ? 'mt-1' : undefined}>
                            {renderInlineMarkdown(line, `${key}-q-${qIdx}`)}
                          </p>
                        ))}
                      </blockquote>
                    );
                  }

                  if (block.type === 'list') {
                    const ListTag = block.ordered ? 'ol' : 'ul';
                    return (
                      <ListTag
                        key={key}
                        className={`space-y-1.5 pl-5 ${
                          block.ordered ? 'list-decimal' : 'list-disc'
                        } marker:text-[var(--gold-text)]`}
                      >
                        {block.items.map((item, lIdx) => (
                          <li key={`${key}-li-${lIdx}`} className="pl-0.5">
                            {renderInlineMarkdown(item, `${key}-li-${lIdx}`)}
                          </li>
                        ))}
                      </ListTag>
                    );
                  }

                  return (
                    <p key={key} className="leading-relaxed">
                      <Fragment>{renderInlineMarkdown(block.text, key)}</Fragment>
                    </p>
                  );
                })}
              </article>
            </div>

            {/* Footer Status Bar */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2 font-mono-tech text-[9.5px] tracking-wider text-[var(--muted)] sm:px-5">
              <span>
                {language === 'vi'
                  ? 'WEBGL NỀN ĐÃ TẠM DỪNG (0% GPU) KHI ĐỌC'
                  : 'BACKGROUND WEBGL PAUSED (0% GPU) WHILE READING'}
              </span>
              <span>
                {activeTabIndex + 1} / {PROJECT_DOCS.length}
              </span>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export default ProjectDocsDrawer;
