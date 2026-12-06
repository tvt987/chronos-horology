import { describe, expect, it } from 'vitest';
import { PROJECT_DOCS, parseMarkdownBlocks } from '../ProjectDocsDrawer';

const FORBIDDEN_UI_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_RAW_HTML_RE =
  /<\s*(script|iframe|object|embed|style|img|svg|link|meta|form|input|button|a|div|span)\b|\bon[a-z]+\s*=|javascript:/i;

describe('CHRONOS HOROLOGY 4-File Engineering Documentation Dossier', () => {
  it('1. loads all 4 standalone markdown docs non-empty with valid metadata', () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.filename)).toEqual([
      'docs/01-project-overview.md',
      'docs/02-user-guide.md',
      'docs/03-tech-architecture.md',
      'docs/04-engineering-skills.md',
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.content.trim().length).toBeGreaterThan(1800);
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);

      const blocks = parseMarkdownBlocks(doc.content);
      const h1s = blocks.filter((b) => b.type === 'heading' && b.level === 1);
      const h2s = blocks.filter((b) => b.type === 'heading' && b.level === 2);
      expect(h1s.length).toBe(1);
      expect(h2s.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('2. documents actual CHRONOS HOROLOGY domain capabilities across all 4 files', () => {
    const [overview, userGuide, techArch, skills] = PROJECT_DOCS;

    // 01 Overview
    expect(overview.content).toContain('CAL. CHR-T01');
    expect(overview.content).toContain('Maître Horloger');
    expect(overview.content).toContain('HMAC-SHA256');
    expect(overview.content).toContain('15,000 Gauss');

    // 02 User Guide — required interactive workflows & Living World choreography
    expect(userGuide.content).toContain('Loupe Inspect');
    expect(userGuide.content).toContain('Regulate Beat');
    expect(userGuide.content).toContain('Gauss Shield');
    expect(userGuide.content).toContain('Geneva Seal');
    expect(userGuide.content).toContain('Timegrapher');
    expect(userGuide.content).toContain('Flyback');
    expect(userGuide.content).toContain('3H');

    // 03 Tech Architecture — exact stack, shaders, 0 PointLights, SwiftShader & CSP
    expect(techArch.content).toContain('19.2.0');
    expect(techArch.content).toContain('0.174.0');
    expect(techArch.content).toContain('.NET 10');
    expect(techArch.content).toContain('PointLight');
    expect(techArch.content).toContain('SwiftShader');
    expect(techArch.content).toContain('tvt:pause-bg-webgl');
    expect(techArch.content).toContain("script-src 'self'");
    expect(techArch.content).toContain('CotesDeGeneveGuillocheGLSL');

    // 04 Engineering Skills — concrete Solution Architect & graphics/testing mastery
    expect(skills.content).toContain('Clean Architecture');
    expect(skills.content).toContain('2-Bone IK');
    expect(skills.content).toContain('FixedTimeEquals');
    expect(skills.content).toContain('CRC-16');
    expect(skills.content).toContain('Playwright');
  });

  it('3. enforces zero UI emojis, zero dingbats, and zero raw HTML/XSS injection across all 4 docs', () => {
    for (const doc of PROJECT_DOCS) {
      expect(
        FORBIDDEN_UI_EMOJI_RE.test(doc.content),
        `Emoji/dingbat found in ${doc.filename}`,
      ).toBe(false);
      expect(
        FORBIDDEN_UI_EMOJI_RE.test(`${doc.tabLabelVi} ${doc.tabLabelEn} ${doc.titleVi} ${doc.titleEn}`),
        `Emoji/dingbat found in metadata for ${doc.filename}`,
      ).toBe(false);
      expect(
        FORBIDDEN_RAW_HTML_RE.test(doc.content),
        `Raw HTML or XSS pattern found in ${doc.filename}`,
      ).toBe(false);
    }
  });

  it('4. parses tables, fenced code blocks, lists, and headings accurately into pure AST blocks', () => {
    const techBlocks = parseMarkdownBlocks(PROJECT_DOCS[2].content);
    expect(techBlocks.some((b) => b.type === 'table')).toBe(true);
    expect(techBlocks.some((b) => b.type === 'code')).toBe(true);
    expect(techBlocks.some((b) => b.type === 'list')).toBe(true);
    expect(techBlocks.some((b) => b.type === 'hr')).toBe(true);
  });
});
