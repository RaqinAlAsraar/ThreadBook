import { escapeHtml, isSafeImageUrl, isSafeUrl, parseInlineTokens, parseMarkdownBlocks, renderMarkdownToStaticHtml } from './markdown.js';
import { elementToExportMarkdown, parseElementPayload } from './dynamicElements.js';

function formatBlockContentForExport(rawContent) {
  const trimmed = (rawContent || '').trim();
  const match = trimmed.match(/^```tb-element\s*\n([\s\S]*?)\n```$/);
  if (match) {
    const parsed = parseElementPayload(match[1]);
    if (parsed) {
      const md = elementToExportMarkdown(parsed);
      if (md) return md;
    }
  }
  return trimmed;
}

function getActiveThemeVars() {
  const styles = getComputedStyle(document.documentElement);
  const readVar = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  return {
    bgMain: readVar('--bg-main', '#f4f3ef'),
    bgCard: readVar('--bg-card', '#ffffff'),
    bgSubtle: readVar('--bg-subtle', '#eceae4'),
    textMain: readVar('--text-main', '#161314'),
    textSub: readVar('--text-card-sub', '#5c5855'),
    brand: readVar('--brand', '#592721'),
    borderMain: readVar('--border-main', '#dfdbd2'),
  };
}

const PRINT_LIGHT_VARS = {
  bgMain: '#f7f7f8',
  bgCard: '#ffffff',
  bgSubtle: '#f1f1f4',
  textMain: '#18181b',
  textSub: '#52525b',
  brand: '#3f3f46',
  borderMain: '#e4e4e7',
};

function sanitizeFilename(name) {
  return (name || 'threadbook_export').replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '') || 'threadbook_export';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function sameTitle(a, b) {
  return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

function formatBlockDate(ts) {
  return new Date(ts).toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function inlineImagesAsBase64(container) {
  const imgs = container.querySelectorAll('img');
  for (const img of imgs) {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) continue;
    try {
      const response = await fetch(src);
      if (!response.ok) continue;
      const blob = await response.blob();
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      img.setAttribute('src', String(base64));
    } catch {
      // Keep original src if conversion fails
    }
  }
}

/**
 * Normalize export scopes into a clean hierarchical structure without duplicate titles.
 * Hierarchy:
 * - block / single-block thread -> single root article (no repeated block heading)
 * - multi-block thread -> threads[0] has blocks directly
 * - section -> threads[] -> blocks[]
 * - notebook -> sections[] (section -> threads[] -> blocks[]) + standaloneThreads[] -> blocks[]
 */
function normalizeExportData(payload) {
  if (payload.scope === 'notebook') {
    const sections = (payload.sections || [])
      .map((s) => ({
        name: s.section.name,
        threads: (s.threads || [])
          .filter((t) => (t.blocks || []).length > 0)
          .map((t) => ({ name: t.thread.name, blocks: t.blocks || [] })),
      }))
      .filter((s) => s.threads.length > 0);

    const standaloneThreads = (payload.threads || [])
      .filter((t) => (t.blocks || []).length > 0)
      .map((t) => ({ name: t.thread.name, blocks: t.blocks || [] }));

    const totalBlocks =
      sections.reduce((acc, s) => acc + s.threads.reduce((ta, t) => ta + t.blocks.length, 0), 0) +
      standaloneThreads.reduce((acc, t) => acc + t.blocks.length, 0);

    return {
      mode: 'notebook',
      title: payload.title,
      kicker: 'ThreadBook · Notebook Export',
      totalBlocks,
      sections,
      standaloneThreads,
    };
  }

  if (payload.scope === 'section') {
    const threads = (payload.threads || [])
      .filter((t) => (t.blocks || []).length > 0)
      .map((t) => ({ name: t.thread.name, blocks: t.blocks || [] }));
    const totalBlocks = threads.reduce((acc, t) => acc + t.blocks.length, 0);
    const nbName = payload.notebook?.name;
    return {
      mode: 'section',
      title: payload.title,
      kicker: nbName && !sameTitle(nbName, payload.title) ? `ThreadBook · ${nbName}` : 'ThreadBook · Section Export',
      totalBlocks,
      threads,
    };
  }

  const blocks = payload.blocks || [];
  const isSingle = payload.scope === 'block' || blocks.length === 1;
  if (isSingle && blocks[0]) {
    const b = blocks[0];
    const showThreadInKicker = payload.title && !sameTitle(payload.title, b.title);
    return {
      mode: 'single',
      title: b.title || payload.title,
      kicker: showThreadInKicker ? `ThreadBook · ${payload.title}` : 'ThreadBook · Note Block',
      totalBlocks: 1,
      block: b,
    };
  }

  return {
    mode: 'thread',
    title: payload.title,
    kicker: 'ThreadBook · Thread Export',
    totalBlocks: blocks.length,
    blocks,
  };
}

function appendBlockMarkdown(lines, b, { headingLevel, omitHeading, includeMetadata, includePinnedBadge }) {
  if (!omitHeading && b.title) {
    const pin = includePinnedBadge && b.is_pinned ? '📌 ' : '';
    lines.push(`${'#'.repeat(headingLevel)} ${pin}${b.title}`);
  }
  if (includeMetadata) {
    const meta =
      b.show_date === false
        ? `*${b.author || 'Anonymous'}*`
        : `*${b.author || 'Anonymous'} • ${formatBlockDate(b.timestamp)}*`;
    lines.push(meta);
    if (b.tags?.length > 0) {
      lines.push(`Tags: ${b.tags.map((t) => `#${t}`).join(', ')}`);
    }
  }
  if (lines[lines.length - 1] !== '') lines.push('');
  lines.push(formatBlockContentForExport(b.content));
  lines.push('');
}

export function buildMarkdownDocument(payload, options = {}) {
  const { includeMetadata = true, includePinnedBadge = true } = options;
  const data = normalizeExportData(payload);
  const lines = [];

  if (data.mode === 'single') {
    const pin = includePinnedBadge && data.block.is_pinned ? '📌 ' : '';
    lines.push(`# ${pin}${data.title}`);
    if (includeMetadata) {
      lines.push('');
      lines.push(`> ${data.kicker} | ${data.block.author || 'Anonymous'} • ${formatBlockDate(data.block.timestamp)}`);
      if (data.block.tags?.length > 0) {
        lines.push(`Tags: ${data.block.tags.map((t) => `#${t}`).join(', ')}`);
      }
    }
    lines.push('');
    lines.push(formatBlockContentForExport(data.block.content));
    return lines.join('\n').trimEnd() + '\n';
  }

  lines.push(`# ${data.title}`);
  if (includeMetadata) {
    lines.push('');
    lines.push(`> ${data.kicker} | ${data.totalBlocks} ${data.totalBlocks === 1 ? 'block' : 'blocks'} | Exported ${new Date().toLocaleString()}`);
  }
  lines.push('');

  if (data.mode === 'thread') {
    data.blocks.forEach((b, idx) => {
      if (idx > 0) {
        lines.push('---', '');
      }
      appendBlockMarkdown(lines, b, {
        headingLevel: 2,
        omitHeading: false,
        includeMetadata,
        includePinnedBadge,
      });
    });
  } else if (data.mode === 'section') {
    data.threads.forEach((th, tIdx) => {
      if (tIdx > 0) lines.push('---', '');
      lines.push(`## ${th.name}`, '');
      th.blocks.forEach((b, bIdx) => {
        if (bIdx > 0) lines.push('---', '');
        const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
        appendBlockMarkdown(lines, b, {
          headingLevel: 3,
          omitHeading,
          includeMetadata,
          includePinnedBadge,
        });
      });
    });
  } else if (data.mode === 'notebook') {
    data.sections.forEach((sec, sIdx) => {
      if (sIdx > 0) lines.push('---', '');
      lines.push(`## ${sec.name}`, '');
      sec.threads.forEach((th, tIdx) => {
        if (tIdx > 0) lines.push('---', '');
        lines.push(`### ${th.name}`, '');
        th.blocks.forEach((b, bIdx) => {
          if (bIdx > 0) lines.push('---', '');
          const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
          appendBlockMarkdown(lines, b, {
            headingLevel: 4,
            omitHeading,
            includeMetadata,
            includePinnedBadge,
          });
        });
      });
    });
    if (data.standaloneThreads.length > 0) {
      if (data.sections.length > 0) lines.push('---', '');
      data.standaloneThreads.forEach((th, tIdx) => {
        if (tIdx > 0) lines.push('---', '');
        lines.push(`## ${th.name}`, '');
        th.blocks.forEach((b, bIdx) => {
          if (bIdx > 0) lines.push('---', '');
          const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
          appendBlockMarkdown(lines, b, {
            headingLevel: 3,
            omitHeading,
            includeMetadata,
            includePinnedBadge,
          });
        });
      });
    }
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function exportAsMarkdown(payload, options = {}) {
  const { title } = normalizeExportData(payload);
  const mdText = buildMarkdownDocument(payload, options);
  const blob = new Blob([mdText], { type: 'text/markdown;charset=utf-8' });
  downloadBlob(blob, `${sanitizeFilename(title)}.md`);
}

function renderBlockArticleHtml(b, { anchorId, headingTag, omitHeading, includeMetadata, includePinnedBadge }) {
  const pinPrefix = includePinnedBadge && b.is_pinned ? '📌 ' : '';
  const headingHtml =
    !omitHeading && b.title
      ? `<${headingTag} class="block-title">${pinPrefix}${escapeHtml(b.title)}</${headingTag}>`
      : '';
  const metaHtml = includeMetadata
    ? `<div class="block-meta">${escapeHtml(b.author || 'Anonymous')}${b.show_date === false ? '' : ` &bull; ${escapeHtml(formatBlockDate(b.timestamp))}`}</div>`
    : '';
  const tagsHtml =
    includeMetadata && b.tags?.length > 0
      ? `<div class="block-tags">${b.tags.map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>`
      : '';
  return `
    <article id="${anchorId}" class="block-card">
      ${headingHtml}
      ${metaHtml}
      ${tagsHtml}
      <div class="md-body">${renderMarkdownToStaticHtml(b.content)}</div>
    </article>
  `;
}

function buildExportBodyHtml(payload, options = {}) {
  const { includeMetadata = true, includePinnedBadge = true, includeToc = false } = options;
  const data = normalizeExportData(payload);

  const tocItems = [];
  let anchorSeq = 0;

  let mainHtml = '';

  if (data.mode === 'single') {
    const pinPrefix = includePinnedBadge && data.block.is_pinned ? '📌 ' : '';
    const headerHtml = `
      <header class="export-header">
        <p class="export-kicker">${escapeHtml(data.kicker)}</p>
        <h1>${pinPrefix}${escapeHtml(data.title)}</h1>
        ${
          includeMetadata
            ? `<p class="export-meta">${escapeHtml(data.block.author || 'Anonymous')} &bull; ${escapeHtml(formatBlockDate(data.block.timestamp))}</p>`
            : ''
        }
        ${
          includeMetadata && data.block.tags?.length > 0
            ? `<div class="block-tags" style="margin-top:10px;margin-bottom:0">${data.block.tags.map((t) => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>`
            : ''
        }
      </header>
    `;
    const bodyHtml = `<article class="block-card"><div class="md-body">${renderMarkdownToStaticHtml(data.block.content)}</div></article>`;
    return `${headerHtml}<main>${bodyHtml}</main>`;
  }

  if (data.mode === 'thread') {
    mainHtml = data.blocks
      .map((b) => {
        const anchorId = `block-${++anchorSeq}`;
        const pinPrefix = includePinnedBadge && b.is_pinned ? '📌 ' : '';
        tocItems.push({ id: anchorId, label: `${pinPrefix}${b.title}` });
        return renderBlockArticleHtml(b, {
          anchorId,
          headingTag: 'h2',
          omitHeading: false,
          includeMetadata,
          includePinnedBadge,
        });
      })
      .join('\n');
  } else if (data.mode === 'section') {
    mainHtml = data.threads
      .map((th) => {
        const thId = `thread-${++anchorSeq}`;
        tocItems.push({ id: thId, label: th.name });
        const blocksHtml = th.blocks
          .map((b) => {
            const bId = `block-${++anchorSeq}`;
            const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
            return renderBlockArticleHtml(b, {
              anchorId: bId,
              headingTag: 'h3',
              omitHeading,
              includeMetadata,
              includePinnedBadge,
            });
          })
          .join('\n');
        return `<section class="thread-group"><h2 id="${thId}" class="group-heading">${escapeHtml(th.name)}</h2>${blocksHtml}</section>`;
      })
      .join('\n');
  } else if (data.mode === 'notebook') {
    const secHtml = data.sections
      .map((sec) => {
        const secId = `section-${++anchorSeq}`;
        tocItems.push({ id: secId, label: sec.name });
        const threadsHtml = sec.threads
          .map((th) => {
            const thId = `thread-${++anchorSeq}`;
            const blocksHtml = th.blocks
              .map((b) => {
                const bId = `block-${++anchorSeq}`;
                const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
                return renderBlockArticleHtml(b, {
                  anchorId: bId,
                  headingTag: 'h4',
                  omitHeading,
                  includeMetadata,
                  includePinnedBadge,
                });
              })
              .join('\n');
            return `<div class="thread-subgroup"><h3 id="${thId}" class="subgroup-heading">${escapeHtml(th.name)}</h3>${blocksHtml}</div>`;
          })
          .join('\n');
        return `<section class="section-group"><h2 id="${secId}" class="group-heading">${escapeHtml(sec.name)}</h2>${threadsHtml}</section>`;
      })
      .join('\n');

    const standaloneHtml = data.standaloneThreads
      .map((th) => {
        const thId = `thread-${++anchorSeq}`;
        tocItems.push({ id: thId, label: th.name });
        const blocksHtml = th.blocks
          .map((b) => {
            const bId = `block-${++anchorSeq}`;
            const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
            return renderBlockArticleHtml(b, {
              anchorId: bId,
              headingTag: 'h3',
              omitHeading,
              includeMetadata,
              includePinnedBadge,
            });
          })
          .join('\n');
        return `<section class="thread-group"><h2 id="${thId}" class="group-heading">${escapeHtml(th.name)}</h2>${blocksHtml}</section>`;
      })
      .join('\n');

    mainHtml = `${secHtml}${standaloneHtml}`;
  }

  const tocHtml =
    includeToc && tocItems.length > 1
      ? `<nav class="export-toc"><h2>Contents</h2><ul>${tocItems
          .map((t) => `<li><a href="#${t.id}">${escapeHtml(t.label)}</a></li>`)
          .join('')}</ul></nav>`
      : '';

  const headerHtml = `
    <header class="export-header">
      <p class="export-kicker">${escapeHtml(data.kicker)}</p>
      <h1>${escapeHtml(data.title)}</h1>
      ${
        includeMetadata
          ? `<p class="export-meta">${data.totalBlocks} ${data.totalBlocks === 1 ? 'block' : 'blocks'} &bull; Exported ${escapeHtml(new Date().toLocaleString())}</p>`
          : ''
      }
    </header>
  `;

  return `${headerHtml}${tocHtml}<main>${mainHtml}</main>`;
}

function getOfflineExportStyles(vars) {
  return `
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 20px;
      background: ${vars.bgMain};
      color: ${vars.textMain};
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.65;
    }
    .export-shell {
      max-width: 840px;
      margin: 0 auto;
      background: ${vars.bgCard};
      color: ${vars.textMain};
      border: 1px solid ${vars.borderMain};
      border-radius: 16px;
      padding: 36px 40px;
    }
    .export-header {
      border-bottom: 2px solid ${vars.borderMain};
      padding-bottom: 20px;
      margin-bottom: 26px;
    }
    .export-kicker {
      margin: 0 0 6px 0;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: ${vars.brand};
    }
    .export-header h1 {
      margin: 0 0 8px 0;
      font-size: 28px;
      line-height: 1.25;
      color: ${vars.textMain};
      font-family: "Palatino Linotype", Palatino, Georgia, serif;
    }
    .export-meta {
      margin: 0;
      font-size: 12px;
      color: ${vars.textSub};
    }
    .export-toc {
      margin: 0 0 28px 0;
      padding: 16px 20px;
      border-radius: 12px;
      background: ${vars.bgSubtle};
      border: 1px solid ${vars.borderMain};
    }
    .export-toc h2 {
      margin: 0 0 8px 0;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${vars.textSub};
    }
    .export-toc ul {
      margin: 0;
      padding-left: 18px;
      font-size: 13px;
    }
    .export-toc a {
      color: ${vars.brand};
      text-decoration: none;
    }
    .export-toc a:hover { text-decoration: underline; }
    .section-group, .thread-group {
      margin-bottom: 32px;
    }
    .group-heading {
      margin: 24px 0 16px 0;
      padding-bottom: 8px;
      border-bottom: 2px solid ${vars.borderMain};
      font-size: 22px;
      color: ${vars.brand};
      font-family: "Palatino Linotype", Palatino, Georgia, serif;
    }
    .subgroup-heading {
      margin: 20px 0 12px 0;
      font-size: 18px;
      color: ${vars.textMain};
      font-family: "Palatino Linotype", Palatino, Georgia, serif;
    }
    .block-card {
      padding: 0 0 22px 0;
      margin: 0 0 22px 0;
      border-bottom: 1px solid ${vars.borderMain};
    }
    .block-card:last-child {
      border-bottom: none;
      margin-bottom: 0;
      padding-bottom: 0;
    }
    .block-title {
      margin: 0 0 4px 0;
      font-size: 17.5px;
      line-height: 1.3;
      color: ${vars.textMain};
    }
    .block-meta {
      font-size: 12px;
      font-weight: 600;
      color: ${vars.textSub};
      margin-bottom: 12px;
    }
    .block-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: -4px 0 12px 0;
    }
    .tag-pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: ${vars.bgSubtle};
      border: 1px solid ${vars.borderMain};
      color: ${vars.textMain};
    }
    .wiki-link {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 6px;
      background: ${vars.bgSubtle};
      border: 1px solid ${vars.borderMain};
      color: ${vars.brand};
      font-weight: 600;
      font-size: 0.92em;
    }
    .md-body h1 { font-size: 21px; margin: 16px 0 8px; border-bottom: 1px solid ${vars.borderMain}; padding-bottom: 4px; }
    .md-body h2 { font-size: 18px; margin: 14px 0 6px; }
    .md-body h3 { font-size: 16px; margin: 12px 0 6px; }
    .md-body h4 { font-size: 14.5px; margin: 10px 0 4px; }
    .md-body h5 { font-size: 13px; margin: 10px 0 4px; text-transform: uppercase; letter-spacing: 0.04em; color: ${vars.textSub}; }
    .md-body h6 { font-size: 12.5px; margin: 10px 0 4px; color: ${vars.textSub}; }
    .md-body hr { border: 0; border-top: 1px solid ${vars.borderMain}; margin: 16px 0; }
    .md-body p { margin: 8px 0; }
    .md-body ul, .md-body ol { margin: 8px 0; padding-left: 22px; }
    .md-body ul.task-list { list-style: none; padding-left: 2px; }
    .md-body li.task-item { display: flex; gap: 8px; align-items: baseline; margin: 4px 0; }
    .md-body li.task-item.done { text-decoration: line-through; opacity: 0.7; }
    .md-body .table-wrap { overflow-x: auto; margin: 12px 0; border: 1px solid ${vars.borderMain}; border-radius: 10px; }
    .md-body table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .md-body th { background: ${vars.bgSubtle}; font-weight: 600; padding: 8px 10px; border-bottom: 1px solid ${vars.borderMain}; }
    .md-body td { padding: 7px 10px; border-bottom: 1px solid ${vars.borderMain}; }
    .md-body tr:last-child td { border-bottom: none; }
    .md-body blockquote {
      margin: 10px 0;
      padding: 8px 14px;
      border-left: 3px solid ${vars.brand};
      background: ${vars.bgSubtle};
      border-radius: 0 8px 8px 0;
    }
    .md-body code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.88em;
      background: ${vars.bgSubtle};
      padding: 2px 5px;
      border-radius: 4px;
    }
    .md-body .code-box {
      margin: 12px 0;
      border: 1px solid #2d2d2d;
      border-radius: 10px;
      overflow: hidden;
      background: #18181b;
      color: #e4e4e7;
    }
    .md-body .code-head {
      background: #27272a;
      padding: 6px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      color: #a1a1aa;
      border-bottom: 1px solid #3f3f46;
    }
    .md-body pre {
      margin: 0;
      padding: 12px 14px;
      overflow-x: auto;
      font-size: 12.5px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .md-body pre code {
      background: transparent;
      padding: 0;
      color: inherit;
    }
    .md-body a { color: ${vars.brand}; text-decoration: underline; }
    .md-body img {
      max-width: 100%;
      height: auto;
      border-radius: 8px;
      border: 1px solid ${vars.borderMain};
      margin: 10px 0;
      display: block;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .export-shell { border: none; padding: 0; }
    }
  `;
}

export async function exportAsHtml(payload, options = {}) {
  const { printLight = false } = options;
  const { title } = normalizeExportData(payload);
  const vars = printLight ? PRINT_LIGHT_VARS : getActiveThemeVars();
  const bodyHtml = buildExportBodyHtml(payload, options);

  const container = document.createElement('div');
  container.innerHTML = bodyHtml;
  await inlineImagesAsBase64(container);

  const htmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} - ThreadBook Export</title>
<style>${getOfflineExportStyles(vars)}</style>
</head>
<body>
  <div class="export-shell">
    ${container.innerHTML}
  </div>
</body>
</html>`;

  const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
  downloadBlob(blob, `${sanitizeFilename(title)}.html`);
}

async function fetchDocxImageData(src) {
  if (!isSafeImageUrl(src)) return null;
  try {
    let blob;
    if (src.startsWith('data:image/')) {
      const res = await fetch(src);
      blob = await res.blob();
    } else {
      const res = await fetch(src);
      if (!res.ok) return null;
      blob = await res.blob();
    }

    const mime = (blob.type || '').toLowerCase();
    let imgType = null;
    if (mime.includes('png')) imgType = 'png';
    else if (mime.includes('jpeg') || mime.includes('jpg')) imgType = 'jpg';
    else if (mime.includes('gif')) imgType = 'gif';
    else if (mime.includes('bmp')) imgType = 'bmp';

    // Convert webp/svg/other browser-decodable images to PNG when running in DOM
    if (!imgType && typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0);
      const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (pngBlob) {
        blob = pngBlob;
        imgType = 'png';
      }
    }

    if (!imgType) return null;

    let width = 460;
    let height = 280;
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob);
        const maxW = 540;
        const scale = bitmap.width > maxW ? maxW / bitmap.width : 1;
        width = Math.max(40, Math.round(bitmap.width * scale));
        height = Math.max(40, Math.round(bitmap.height * scale));
      } catch {
        // Fallback dimensions
      }
    }

    const buffer = await blob.arrayBuffer();
    return { type: imgType, data: new Uint8Array(buffer), width, height };
  } catch {
    return null;
  }
}

async function buildDocxInlineRuns(tokens, docx, style = {}) {
  const { TextRun, ExternalHyperlink, ImageRun } = docx;
  const runs = [];

  for (const tok of tokens) {
    if (tok.type === 'text') {
      runs.push(
        new TextRun({
          text: tok.value,
          bold: style.bold,
          italics: style.italics,
          strike: style.strike,
          color: style.color,
          size: style.size,
        })
      );
    } else if (tok.type === 'code') {
      runs.push(
        new TextRun({
          text: tok.value,
          font: 'Consolas',
          bold: style.bold,
          italics: style.italics,
          strike: style.strike,
          color: '7C2D12',
          shading: { type: docx.ShadingType.CLEAR, fill: 'F4F4F5' },
          size: style.size ? style.size - 2 : 20,
        })
      );
    } else if (tok.type === 'bold') {
      runs.push(...(await buildDocxInlineRuns(tok.children, docx, { ...style, bold: true })));
    } else if (tok.type === 'italic') {
      runs.push(...(await buildDocxInlineRuns(tok.children, docx, { ...style, italics: true })));
    } else if (tok.type === 'bolditalic') {
      runs.push(
        ...(await buildDocxInlineRuns(tok.children, docx, { ...style, bold: true, italics: true }))
      );
    } else if (tok.type === 'strike') {
      runs.push(...(await buildDocxInlineRuns(tok.children, docx, { ...style, strike: true })));
    } else if (tok.type === 'wikilink') {
      runs.push(
        new TextRun({
          ...style,
          text: tok.label,
          bold: true,
          color: '592721',
        })
      );
    } else if (tok.type === 'link') {
      if (isSafeUrl(tok.href) && /^https?:\/\//i.test(tok.href)) {
        runs.push(
          new ExternalHyperlink({
            link: tok.href,
            children: [
              new TextRun({
                text: tok.label,
                style: 'Hyperlink',
                underline: {},
                color: '2563EB',
                bold: style.bold,
                italics: style.italics,
              }),
            ],
          })
        );
      } else {
        runs.push(new TextRun({ text: tok.label, ...style }));
      }
    } else if (tok.type === 'image') {
      const img = await fetchDocxImageData(tok.src);
      if (img) {
        runs.push(
          new ImageRun({
            type: img.type,
            data: img.data,
            transformation: { width: img.width, height: img.height },
          })
        );
      } else {
        runs.push(new TextRun({ text: `[Image: ${tok.alt}]`, italics: true, color: '71717A' }));
      }
    }
  }
  return runs;
}

async function buildDocxBlocksFromMarkdown(rawMarkdown, docx, quoteIndent = 0) {
  const {
    Paragraph,
    TextRun,
    HeadingLevel,
    BorderStyle,
    ShadingType,
    Table,
    TableRow,
    TableCell,
    WidthType,
    AlignmentType,
  } = docx;

  const ast = parseMarkdownBlocks(rawMarkdown || '');
  const elements = [];

  const HEADING_MAP = {
    1: HeadingLevel.HEADING_1,
    2: HeadingLevel.HEADING_2,
    3: HeadingLevel.HEADING_3,
    4: HeadingLevel.HEADING_4,
    5: HeadingLevel.HEADING_5,
    6: HeadingLevel.HEADING_6,
  };

  const ALIGN_MAP = {
    left: AlignmentType.LEFT,
    center: AlignmentType.CENTER,
    right: AlignmentType.RIGHT,
  };

  const appendListItems = async (items, ordered, startNum, level) => {
    for (let idx = 0; idx < items.length; idx++) {
      const it = items[idx];
      const indentLeft = 360 * (level + 1) + quoteIndent;
      let prefix = '•  ';
      if (it.kind === 'task') {
        prefix = it.checked ? '☑  ' : '☐  ';
      } else if (ordered) {
        prefix = `${(idx === 0 ? startNum : startNum + idx)}.  `;
      }
      const textRuns = await buildDocxInlineRuns(parseInlineTokens(it.text), docx, {
        strike: it.kind === 'task' && it.checked,
        color: it.kind === 'task' && it.checked ? '71717A' : undefined,
      });
      elements.push(
        new Paragraph({
          indent: { left: indentLeft, hanging: 240 },
          spacing: { after: 80 },
          children: [new TextRun({ text: prefix, bold: true }), ...textRuns],
        })
      );
      if (it.children && it.children.length > 0) {
        await appendListItems(
          it.children,
          it.children[0].kind === 'ordered',
          it.children[0].order || 1,
          level + 1
        );
      }
    }
  };

  for (const node of ast) {
    if (node.type === 'heading') {
      const runs = await buildDocxInlineRuns(parseInlineTokens(node.text), docx);
      elements.push(
        new Paragraph({
          heading: HEADING_MAP[node.level] || HeadingLevel.HEADING_3,
          spacing: { before: 200, after: 100 },
          children: runs,
        })
      );
    } else if (node.type === 'hr') {
      elements.push(
        new Paragraph({
          border: {
            bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D4D4D8' },
          },
          spacing: { before: 120, after: 160 },
        })
      );
    } else if (node.type === 'codeblock') {
      const codeLines = (node.code || '').split('\n');
      const cellParagraphs = [
        new Paragraph({
          spacing: { after: 80 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E4E4E7' } },
          children: [
            new TextRun({
              text: node.filename || 'snippet.txt',
              font: 'Consolas',
              size: 18,
              bold: true,
              color: '52525B',
            }),
          ],
        }),
        ...codeLines.map(
          (line) =>
            new Paragraph({
              spacing: { after: 20 },
              children: [
                new TextRun({
                  text: line.length > 0 ? line : ' ',
                  font: 'Consolas',
                  size: 19,
                  color: '18181B',
                }),
              ],
            })
        ),
      ];
      elements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: 'F4F4F5' },
                  margins: { top: 120, bottom: 120, left: 160, right: 160 },
                  borders: {
                    top: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' },
                    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' },
                    left: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' },
                    right: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' },
                  },
                  children: cellParagraphs,
                }),
              ],
            }),
          ],
        }),
        new Paragraph({ spacing: { after: 120 } })
      );
    } else if (node.type === 'table') {
      const headerRow = new TableRow({
        tableHeader: true,
        children: await Promise.all(
          node.headers.map(async (h, ci) => {
            const runs = await buildDocxInlineRuns(parseInlineTokens(h), docx, { bold: true });
            return new TableCell({
              shading: { type: ShadingType.CLEAR, fill: 'F4F4F5' },
              margins: { top: 80, bottom: 80, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: ALIGN_MAP[node.alignments[ci]] || AlignmentType.LEFT,
                  children: runs,
                }),
              ],
            });
          })
        ),
      });
      const bodyRows = await Promise.all(
        node.rows.map(
          async (row) =>
            new TableRow({
              children: await Promise.all(
                row.map(async (cell, ci) => {
                  const runs = await buildDocxInlineRuns(parseInlineTokens(cell), docx);
                  return new TableCell({
                    margins: { top: 70, bottom: 70, left: 120, right: 120 },
                    children: [
                      new Paragraph({
                        alignment: ALIGN_MAP[node.alignments[ci]] || AlignmentType.LEFT,
                        children: runs,
                      }),
                    ],
                  });
                })
              ),
            })
        )
      );
      elements.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        }),
        new Paragraph({ spacing: { after: 120 } })
      );
    } else if (node.type === 'list') {
      await appendListItems(node.items, node.ordered, node.start || 1, 0);
    } else if (node.type === 'blockquote') {
      const quoteChildren = await buildDocxBlocksFromMarkdown(
        node.children
          .map((c) => c.text || '')
          .filter(Boolean)
          .join('\n'),
        docx,
        quoteIndent + 320
      );
      if (quoteChildren.length > 0) {
        for (const el of quoteChildren) {
          elements.push(el);
        }
      } else {
        elements.push(
          new Paragraph({
            indent: { left: quoteIndent + 320 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: '592721' } },
            spacing: { after: 100 },
            children: [new TextRun({ text: ' ', italics: true })],
          })
        );
      }
    } else {
      const lines = (node.text || '').split('\n');
      const runs = [];
      for (let li = 0; li < lines.length; li++) {
        runs.push(...(await buildDocxInlineRuns(parseInlineTokens(lines[li]), docx)));
        if (li < lines.length - 1) runs.push(new TextRun({ break: 1 }));
      }
      elements.push(
        new Paragraph({
          indent: quoteIndent ? { left: quoteIndent } : undefined,
          border: quoteIndent
            ? { left: { style: BorderStyle.SINGLE, size: 16, color: '71717A' } }
            : undefined,
          spacing: { after: 140, line: 300 },
          children: runs,
        })
      );
    }
  }

  return elements;
}

export async function exportAsDocx(payload, options = {}) {
  const docx = await import('docx');
  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    HeadingLevel,
    BorderStyle,
    TableOfContents,
  } = docx;

  const { includeMetadata = true, includePinnedBadge = true, includeToc = false } = options;
  const data = normalizeExportData(payload);
  const children = [];

  const appendBlock = async (b, { headingLevel, omitHeading }) => {
    if (!omitHeading && b.title) {
      const pinPrefix = includePinnedBadge && b.is_pinned ? '📌 ' : '';
      children.push(
        new Paragraph({
          heading: headingLevel,
          spacing: { before: 240, after: 80 },
          children: [new TextRun({ text: `${pinPrefix}${b.title}` })],
        })
      );
    }
    if (includeMetadata) {
      const tagSuffix = b.tags?.length ? `  |  ${b.tags.map((t) => `#${t}`).join(' ')}` : '';
      const datePart = b.show_date === false ? '' : ` • ${formatBlockDate(b.timestamp)}`;
      children.push(
        new Paragraph({
          spacing: { after: 140 },
          children: [
            new TextRun({
              text: `${b.author || 'Anonymous'}${datePart}${tagSuffix}`,
              size: 18,
              color: '71717A',
              italics: true,
            }),
          ],
        })
      );
    }
    const contentEls = await buildDocxBlocksFromMarkdown(formatBlockContentForExport(b.content), docx);
    children.push(...contentEls);
    children.push(
      new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E4E4E7' } },
        spacing: { before: 80, after: 180 },
      })
    );
  };

  if (data.mode === 'single') {
    const pinPrefix = includePinnedBadge && data.block.is_pinned ? '📌 ' : '';
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: data.kicker.toUpperCase(),
            size: 18,
            bold: true,
            color: '592721',
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 100 },
        children: [new TextRun({ text: `${pinPrefix}${data.title}` })],
      })
    );
    if (includeMetadata) {
      children.push(
        new Paragraph({
          spacing: { after: 220 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: 'D4D4D8' } },
          children: [
            new TextRun({
              text: `${data.block.author || 'Anonymous'} • ${formatBlockDate(data.block.timestamp)}${data.block.tags?.length ? `  |  ${data.block.tags.map((t) => `#${t}`).join(' ')}` : ''}`,
              size: 20,
              color: '71717A',
            }),
          ],
        })
      );
    }
    children.push(...(await buildDocxBlocksFromMarkdown(data.block.content, docx)));
  } else {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: data.kicker.toUpperCase(),
            size: 18,
            bold: true,
            color: '592721',
          }),
        ],
      }),
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 100 },
        children: [new TextRun({ text: data.title })],
      })
    );
    if (includeMetadata) {
      children.push(
        new Paragraph({
          spacing: { after: 220 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: 'D4D4D8' } },
          children: [
            new TextRun({
              text: `${data.totalBlocks} ${data.totalBlocks === 1 ? 'block' : 'blocks'} • Exported ${new Date().toLocaleString()}`,
              size: 20,
              color: '71717A',
            }),
          ],
        })
      );
    }

    if (includeToc && data.totalBlocks > 1) {
      children.push(
        new TableOfContents('Contents', {
          hyperlink: true,
          headingStyleRange: '1-4',
        }),
        new Paragraph({ spacing: { after: 160 } })
      );
    }

    if (data.mode === 'thread') {
      for (const b of data.blocks) {
        await appendBlock(b, { headingLevel: HeadingLevel.HEADING_2, omitHeading: false });
      }
    } else if (data.mode === 'section') {
      for (const th of data.threads) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 280, after: 120 },
            children: [new TextRun({ text: th.name })],
          })
        );
        for (const b of th.blocks) {
          const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
          await appendBlock(b, { headingLevel: HeadingLevel.HEADING_3, omitHeading });
        }
      }
    } else if (data.mode === 'notebook') {
      for (const sec of data.sections) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 320, after: 140 },
            children: [new TextRun({ text: sec.name })],
          })
        );
        for (const th of sec.threads) {
          children.push(
            new Paragraph({
              heading: HeadingLevel.HEADING_3,
              spacing: { before: 220, after: 100 },
              children: [new TextRun({ text: th.name })],
            })
          );
          for (const b of th.blocks) {
            const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
            await appendBlock(b, { headingLevel: HeadingLevel.HEADING_4, omitHeading });
          }
        }
      }
      for (const th of data.standaloneThreads) {
        children.push(
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 280, after: 120 },
            children: [new TextRun({ text: th.name })],
          })
        );
        for (const b of th.blocks) {
          const omitHeading = th.blocks.length === 1 && sameTitle(b.title, th.name);
          await appendBlock(b, { headingLevel: HeadingLevel.HEADING_3, omitHeading });
        }
      }
    }
  }

  const doc = new Document({
    features: { updateFields: includeToc },
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, `${sanitizeFilename(data.title)}.docx`);
}

export const exportBlocksAsHtml = ({ threadName, blocks, ...opts }) =>
  exportAsHtml({ scope: 'thread', title: threadName, blocks }, opts);
