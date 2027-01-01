import { elementToExportMarkdown, parseElementPayload } from './dynamicElements.js';

export function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function isSafeImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed, 'http://localhost');
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

// Sticky inline regexes (O(1) per match attempt, zero substring slicing!)
const RE_IMAGE_Y = /!\[([^\]]*)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/y;
const RE_LINK_Y = /\[([^\]]+)\]\(([^)\s]+(?:\s+"[^"]*")?)\)/y;
const RE_AUTOLINK_Y = /<(https?:\/\/[^\s>]+|mailto:[^\s>]+)>/iy;

/**
 * Parse inline .md tokens in strict linear O(N) time without HTML injection or regex backtracking.
 */
export function parseInlineTokens(text, depth = 0) {
  if (!text) return [];
  if (depth > 8) return [{ type: 'text', value: text }];

  const tokens = [];
  let i = 0;
  const unclosed = new Set();

  const pushText = (str) => {
    if (!str) return;
    if (tokens.length > 0 && tokens[tokens.length - 1].type === 'text') {
      tokens[tokens.length - 1].value += str;
    } else {
      tokens.push({ type: 'text', value: str });
    }
  };

  while (i < text.length) {
    // 1. Escaped character
    if (text[i] === '\\' && i + 1 < text.length && /[\\`*_{}[\]()#+\-.!~|<>]/.test(text[i + 1])) {
      pushText(text[i + 1]);
      i += 2;
      continue;
    }

    // 2. Inline code (`...` or ``...``)
    if (text[i] === '`' && !unclosed.has('`')) {
      let tickCount = 0;
      while (i + tickCount < text.length && text[i + tickCount] === '`') tickCount++;
      const closing = '`'.repeat(tickCount);
      const closeIdx = text.indexOf(closing, i + tickCount);
      if (closeIdx !== -1) {
        let codeVal = text.slice(i + tickCount, closeIdx);
        if (codeVal.length >= 2 && codeVal.startsWith(' ') && codeVal.endsWith(' ') && codeVal.trim().length > 0) {
          codeVal = codeVal.slice(1, -1);
        }
        tokens.push({ type: 'code', value: codeVal });
        i = closeIdx + tickCount;
        continue;
      }
      if (tickCount === 1) unclosed.add('`');
    }

    // 3. Image ![alt](src)
    if (text[i] === '!' && text[i + 1] === '[') {
      RE_IMAGE_Y.lastIndex = i;
      const m = RE_IMAGE_Y.exec(text);
      if (m) {
        const srcRaw = m[2].replace(/\s+"[^"]*"$/, '').trim();
        tokens.push({ type: 'image', alt: m[1] || 'Image', src: srcRaw });
        i = RE_IMAGE_Y.lastIndex;
        continue;
      }
    }

    // 3.5. Wiki-link [[Thread Name]] or [[Thread Name|id]]
    if (text[i] === '[' && text[i + 1] === '[') {
      const closeWiki = text.indexOf(']]', i + 2);
      if (closeWiki !== -1 && closeWiki - i < 160) {
        const inner = text.slice(i + 2, closeWiki).trim();
        if (inner && !inner.includes('\n')) {
          const pipeIdx = inner.lastIndexOf('|');
          let label = inner;
          let threadId = null;
          if (pipeIdx > 0) {
            const maybeId = inner.slice(pipeIdx + 1).trim();
            if (/^\d+$/.test(maybeId)) {
              label = inner.slice(0, pipeIdx).trim();
              threadId = Number(maybeId);
            }
          }
          tokens.push({ type: 'wikilink', label, threadId });
          i = closeWiki + 2;
          continue;
        }
      }
    }

    // 4. Link [label](href)
    if (text[i] === '[') {
      RE_LINK_Y.lastIndex = i;
      const m = RE_LINK_Y.exec(text);
      if (m) {
        const hrefRaw = m[2].replace(/\s+"[^"]*"$/, '').trim();
        tokens.push({ type: 'link', label: m[1], href: hrefRaw });
        i = RE_LINK_Y.lastIndex;
        continue;
      }
    }

    // 5. Autolink <https://...> or <mailto:...>
    if (text[i] === '<') {
      RE_AUTOLINK_Y.lastIndex = i;
      const m = RE_AUTOLINK_Y.exec(text);
      if (m) {
        tokens.push({ type: 'link', label: m[1], href: m[1] });
        i = RE_AUTOLINK_Y.lastIndex;
        continue;
      }
    }

    // 6. Bold + Italic (***...*** or ___...___)
    if ((text.startsWith('***', i) || text.startsWith('___', i)) && !unclosed.has(text.slice(i, i + 3))) {
      const delim = text.slice(i, i + 3);
      const closeIdx = text.indexOf(delim, i + 3);
      if (closeIdx !== -1 && closeIdx > i + 3) {
        tokens.push({
          type: 'bolditalic',
          children: parseInlineTokens(text.slice(i + 3, closeIdx), depth + 1),
        });
        i = closeIdx + 3;
        continue;
      }
      unclosed.add(delim);
    }

    // 7. Bold (**...** or __...__)
    if ((text.startsWith('**', i) || text.startsWith('__', i)) && !unclosed.has(text.slice(i, i + 2))) {
      const delim = text.slice(i, i + 2);
      const closeIdx = text.indexOf(delim, i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        tokens.push({
          type: 'bold',
          children: parseInlineTokens(text.slice(i + 2, closeIdx), depth + 1),
        });
        i = closeIdx + 2;
        continue;
      }
      unclosed.add(delim);
    }

    // 8. Strikethrough (~~...~~)
    if (text.startsWith('~~', i) && !unclosed.has('~~')) {
      const closeIdx = text.indexOf('~~', i + 2);
      if (closeIdx !== -1 && closeIdx > i + 2) {
        tokens.push({
          type: 'strike',
          children: parseInlineTokens(text.slice(i + 2, closeIdx), depth + 1),
        });
        i = closeIdx + 2;
        continue;
      }
      unclosed.add('~~');
    }

    // 9. Italic (*...* or _..._)
    if ((text[i] === '*' || text[i] === '_') && !unclosed.has(text[i])) {
      const ch = text[i];
      const prevChar = i > 0 ? text[i - 1] : '';
      const nextChar = i + 1 < text.length ? text[i + 1] : '';
      const canOpen =
        nextChar &&
        !/\s/.test(nextChar) &&
        (ch === '*' || !/[a-zA-Z0-9]/.test(prevChar));

      if (canOpen) {
        let searchFrom = i + 1;
        let closeIdx = -1;
        while (searchFrom < text.length) {
          const candidate = text.indexOf(ch, searchFrom);
          if (candidate === -1) break;
          if (text[candidate - 1] === '\\') {
            searchFrom = candidate + 1;
            continue;
          }
          const beforeClose = text[candidate - 1];
          const afterClose = candidate + 1 < text.length ? text[candidate + 1] : '';
          const validClose =
            !/\s/.test(beforeClose) &&
            (ch === '*' || !/[a-zA-Z0-9]/.test(afterClose));
          if (validClose && candidate > i + 1) {
            closeIdx = candidate;
            break;
          }
          searchFrom = candidate + 1;
        }
        if (closeIdx !== -1) {
          tokens.push({
            type: 'italic',
            children: parseInlineTokens(text.slice(i + 1, closeIdx), depth + 1),
          });
          i = closeIdx + 1;
          continue;
        }
        unclosed.add(ch);
      }
    }

    pushText(text[i]);
    i++;
  }

  return tokens;
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
  const cells = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i++;
    } else if (trimmed[i] === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += trimmed[i];
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseTableAlignments(separatorLine) {
  const cells = splitTableRow(separatorLine);
  if (cells.length === 0) return null;
  const aligns = [];
  for (const cell of cells) {
    if (!/^:?-{3,}:?$/.test(cell)) return null;
    if (cell.startsWith(':') && cell.endsWith(':')) aligns.push('center');
    else if (cell.endsWith(':')) aligns.push('right');
    else aligns.push('left');
  }
  return aligns;
}

const TASK_RE = /^(\s*)([-*+])\s+\[([ xX])\]\s+(.*)$/;
const UL_RE = /^(\s*)([-*+])\s+(.*)$/;
const OL_RE = /^(\s*)(\d+)[.)]\s+(.*)$/;
const HR_RE = /^\s*(?:(-(?:\s*-){2,})|(\*(?:\s*\*){2,})|(_(?:\s*_){2,}))\s*$/;
const ATX_HEADING_RE = /^(#{1,6})\s+(.*?)(?:\s+#+\s*)?$/;
const FENCE_OPEN_RE = /^(`{3,}|~{3,})([^\n]*)$/;

function isListLine(line) {
  return TASK_RE.test(line) || UL_RE.test(line) || OL_RE.test(line);
}

function isBlockStarter(lines, idx) {
  const line = lines[idx];
  if (!line || !line.trim()) return true;
  if (FENCE_OPEN_RE.test(line)) return true;
  if (ATX_HEADING_RE.test(line)) return true;
  if (HR_RE.test(line)) return true;
  if (/^\s*>/.test(line)) return true;
  if (isListLine(line)) return true;
  if (
    idx + 1 < lines.length &&
    line.includes('|') &&
    parseTableAlignments(lines[idx + 1]) !== null
  ) {
    return true;
  }
  return false;
}

/**
 * Parse full standard .md content into structured AST blocks safely even for huge scripts.
 */
export function parseMarkdownBlocks(raw, taskCounter = { count: 0 }, quoteDepth = 0) {
  if (!raw) return [];
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const nodes = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 1. Fenced code block (``` or ~~~)
    const fenceMatch = line.match(FENCE_OPEN_RE);
    if (fenceMatch) {
      const fenceChar = fenceMatch[1][0];
      const fenceLen = fenceMatch[1].length;
      const filename = fenceMatch[2].trim() || 'snippet.txt';
      const codeLines = [];
      i++;
      while (i < lines.length) {
        const curLine = lines[i];
        if (curLine.startsWith(fenceChar.repeat(fenceLen))) {
          const trimmedClose = curLine.trim();
          let onlyFence = true;
          for (let c = 0; c < trimmedClose.length; c++) {
            if (trimmedClose[c] !== fenceChar) {
              onlyFence = false;
              break;
            }
          }
          if (onlyFence && trimmedClose.length >= fenceLen) {
            i++;
            break;
          }
        }
        codeLines.push(curLine);
        i++;
      }
      nodes.push({
        type: 'codeblock',
        filename,
        code: codeLines.join('\n'),
      });
      continue;
    }

    // 2. Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // 3. ATX Heading (# to ######)
    const headingMatch = line.match(ATX_HEADING_RE);
    if (headingMatch) {
      nodes.push({
        type: 'heading',
        level: headingMatch[1].length,
        text: headingMatch[2],
      });
      i++;
      continue;
    }

    // 4. Horizontal Rule (---, ***, ___)
    if (HR_RE.test(line)) {
      nodes.push({ type: 'hr' });
      i++;
      continue;
    }

    // 5. GFM Table
    if (i + 1 < lines.length && line.includes('|')) {
      const alignments = parseTableAlignments(lines[i + 1]);
      if (alignments) {
        const headers = splitTableRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim() && lines[i].includes('|') && !FENCE_OPEN_RE.test(lines[i])) {
          const rowCells = splitTableRow(lines[i]);
          while (rowCells.length < headers.length) rowCells.push('');
          rows.push(rowCells.slice(0, headers.length));
          i++;
        }
        nodes.push({
          type: 'table',
          headers,
          alignments,
          rows,
        });
        continue;
      }
    }

    // 6. Blockquote (depth-capped to avoid pathological recursion)
    if (/^\s*>/.test(line) && quoteDepth < 8) {
      const quoteLines = [];
      while (i < lines.length && (/^\s*>/.test(lines[i]) || (lines[i].trim() && quoteLines.length > 0 && !isBlockStarter(lines, i)))) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      nodes.push({
        type: 'blockquote',
        children: parseMarkdownBlocks(quoteLines.join('\n'), taskCounter, quoteDepth + 1),
      });
      continue;
    }

    // 7. Lists (Task lists, Unordered lists, Ordered lists, with indent nesting)
    if (isListLine(line)) {
      const parsedItems = [];
      while (i < lines.length && isListLine(lines[i])) {
        const cur = lines[i];
        const tm = cur.match(TASK_RE);
        if (tm) {
          parsedItems.push({
            indent: tm[1].replace(/\t/g, '  ').length,
            kind: 'task',
            checked: tm[3].toLowerCase() === 'x',
            text: tm[4],
            taskIndex: taskCounter.count++,
          });
          i++;
          continue;
        }
        const om = cur.match(OL_RE);
        if (om) {
          parsedItems.push({
            indent: om[1].replace(/\t/g, '  ').length,
            kind: 'ordered',
            order: Number(om[2]),
            text: om[3],
          });
          i++;
          continue;
        }
        const um = cur.match(UL_RE);
        if (um) {
          parsedItems.push({
            indent: um[1].replace(/\t/g, '  ').length,
            kind: 'unordered',
            text: um[3],
          });
          i++;
          continue;
        }
        break;
      }

      const buildListTree = (items) => {
        const result = [];
        let idx = 0;
        while (idx < items.length) {
          const item = items[idx];
          const node = { ...item, children: [] };
          idx++;
          const nested = [];
          while (idx < items.length && items[idx].indent > item.indent) {
            nested.push(items[idx]);
            idx++;
          }
          if (nested.length > 0) {
            node.children = buildListTree(nested);
          }
          result.push(node);
        }
        return result;
      };

      const tree = buildListTree(parsedItems);
      nodes.push({
        type: 'list',
        ordered: parsedItems[0].kind === 'ordered',
        isTaskList: parsedItems[0].kind === 'task',
        start: parsedItems[0].order || 1,
        items: tree,
      });
      continue;
    }

    // 8. Setext Heading
    if (i + 1 < lines.length && /^\s*(=+|-{2,})\s*$/.test(lines[i + 1]) && !HR_RE.test(lines[i])) {
      const level = lines[i + 1].trim().startsWith('=') ? 1 : 2;
      nodes.push({ type: 'heading', level, text: line.trim() });
      i += 2;
      continue;
    }

    // 9. Paragraph
    const paraLines = [];
    while (i < lines.length && !isBlockStarter(lines, i)) {
      if (i + 1 < lines.length && /^\s*(=+|-{2,})\s*$/.test(lines[i + 1])) {
        if (paraLines.length > 0) break;
      }
      paraLines.push(lines[i]);
      i++;
    }
    if (paraLines.length > 0) {
      nodes.push({ type: 'paragraph', text: paraLines.join('\n') });
    }
  }

  return nodes;
}

/**
 * Toggle the Nth task checkbox outside fenced code blocks.
 */
export function toggleMarkdownTask(raw, targetIndex, isChecked) {
  const lines = (raw || '').replace(/\r\n/g, '\n').split('\n');
  let currIndex = 0;
  let fenceChar = null;
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    if (!fenceChar) {
      const fm = lines[i].match(FENCE_OPEN_RE);
      if (fm) {
        fenceChar = fm[1][0];
        fenceLen = fm[1].length;
        continue;
      }
    } else {
      const trimmedClose = lines[i].trim();
      if (trimmedClose.startsWith(fenceChar.repeat(fenceLen))) {
        let onlyFence = true;
        for (let c = 0; c < trimmedClose.length; c++) {
          if (trimmedClose[c] !== fenceChar) {
            onlyFence = false;
            break;
          }
        }
        if (onlyFence && trimmedClose.length >= fenceLen) {
          fenceChar = null;
        }
      }
      continue;
    }

    const match = lines[i].match(/^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/);
    if (match) {
      if (currIndex === targetIndex) {
        lines[i] = `${match[1]}${isChecked ? 'x' : ' '}${match[3]}`;
        break;
      }
      currIndex++;
    }
  }
  return lines.join('\n');
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineTokensToHtml(tokens) {
  return tokens
    .map((tok) => {
      if (tok.type === 'text') return escapeHtml(tok.value);
      if (tok.type === 'code') return `<code>${escapeHtml(tok.value)}</code>`;
      if (tok.type === 'bold') return `<strong>${renderInlineTokensToHtml(tok.children)}</strong>`;
      if (tok.type === 'italic') return `<em>${renderInlineTokensToHtml(tok.children)}</em>`;
      if (tok.type === 'bolditalic') return `<strong><em>${renderInlineTokensToHtml(tok.children)}</em></strong>`;
      if (tok.type === 'strike') return `<del>${renderInlineTokensToHtml(tok.children)}</del>`;
      if (tok.type === 'wikilink') {
        return `<span class="wiki-link">${escapeHtml(tok.label)}</span>`;
      }
      if (tok.type === 'link') {
        if (!isSafeUrl(tok.href)) return escapeHtml(tok.label);
        return `<a href="${escapeHtml(tok.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tok.label)}</a>`;
      }
      if (tok.type === 'image') {
        if (!isSafeImageUrl(tok.src)) return escapeHtml(tok.alt);
        return `<img src="${escapeHtml(tok.src)}" alt="${escapeHtml(tok.alt)}" />`;
      }
      return '';
    })
    .join('');
}

function renderInlineToHtml(text) {
  return renderInlineTokensToHtml(parseInlineTokens(text));
}

function renderListItemsToHtml(items, ordered, isTaskList) {
  const tag = ordered ? 'ol' : 'ul';
  const cls = isTaskList ? ' class="task-list"' : '';
  const body = items
    .map((it) => {
      const nested =
        it.children && it.children.length > 0
          ? renderListItemsToHtml(
              it.children,
              it.children[0].kind === 'ordered',
              it.children[0].kind === 'task'
            )
          : '';
      if (it.kind === 'task') {
        return `<li class="task-item ${it.checked ? 'done' : ''}"><span class="task-box">${it.checked ? '☑' : '☐'}</span><span>${renderInlineToHtml(it.text)}${nested}</span></li>`;
      }
      return `<li>${renderInlineToHtml(it.text)}${nested}</li>`;
    })
    .join('');
  return `<${tag}${cls}>${body}</${tag}>`;
}

function renderNodesToStaticHtml(nodes) {
  return nodes
    .map((node) => {
      if (node.type === 'heading') {
        const tag = `h${node.level}`;
        return `<${tag}>${renderInlineToHtml(node.text)}</${tag}>`;
      }
      if (node.type === 'hr') {
        return '<hr />';
      }
      if (node.type === 'codeblock') {
        if (node.filename === 'tb-element') {
          const elData = parseElementPayload(node.code);
          if (elData) {
            const summaryMd = elementToExportMarkdown(elData);
            if (summaryMd) return renderNodesToStaticHtml(parseMarkdownBlocks(summaryMd));
          }
        }
        return `<div class="code-box"><div class="code-head">${escapeHtml(node.filename)}</div><pre><code>${escapeHtml(node.code)}</code></pre></div>`;
      }
      if (node.type === 'table') {
        const thead = `<thead><tr>${node.headers
          .map((h, i) => `<th style="text-align:${node.alignments[i] || 'left'}">${renderInlineToHtml(h)}</th>`)
          .join('')}</tr></thead>`;
        const tbody = `<tbody>${node.rows
          .map(
            (row) =>
              `<tr>${row
                .map((c, i) => `<td style="text-align:${node.alignments[i] || 'left'}">${renderInlineToHtml(c)}</td>`)
                .join('')}</tr>`
          )
          .join('')}</tbody>`;
        return `<div class="table-wrap"><table>${thead}${tbody}</table></div>`;
      }
      if (node.type === 'list') {
        return renderListItemsToHtml(node.items, node.ordered, node.isTaskList);
      }
      if (node.type === 'blockquote') {
        return `<blockquote>${renderNodesToStaticHtml(node.children)}</blockquote>`;
      }
      return `<p>${renderInlineToHtml(node.text).replace(/\n/g, '<br />')}</p>`;
    })
    .join('\n');
}

export function renderMarkdownToStaticHtml(raw) {
  return renderNodesToStaticHtml(parseMarkdownBlocks(raw));
}

function splitOutsideFences(lines, predicate) {
  const chunks = [];
  let current = [];
  let fenceChar = null;
  let fenceLen = 0;

  for (const line of lines) {
    if (!fenceChar) {
      const fm = line.match(FENCE_OPEN_RE);
      if (fm) {
        fenceChar = fm[1][0];
        fenceLen = fm[1].length;
        current.push(line);
        continue;
      }
      if (predicate(line)) {
        chunks.push(current);
        current = [];
        continue;
      }
    } else {
      const trimmedClose = line.trim();
      if (trimmedClose.startsWith(fenceChar.repeat(fenceLen))) {
        let onlyFence = true;
        for (let c = 0; c < trimmedClose.length; c++) {
          if (trimmedClose[c] !== fenceChar) {
            onlyFence = false;
            break;
          }
        }
        if (onlyFence && trimmedClose.length >= fenceLen) {
          fenceChar = null;
        }
      }
    }
    current.push(line);
  }
  chunks.push(current);
  return chunks;
}

function extractBlockFromLines(chunkLines, fallbackTitle) {
  const lines = [...chunkLines];
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length === 0) return null;

  let title = fallbackTitle;
  let author = 'Anonymous';
  let isPinned = false;

  const hMatch = lines[0].match(/^#{1,4}\s+(.*)$/);
  if (hMatch) {
    let rawTitle = hMatch[1].trim();
    if (rawTitle.startsWith('📌')) {
      isPinned = true;
      rawTitle = rawTitle.replace(/^📌\s*/, '').trim();
    }
    if (rawTitle) title = rawTitle.slice(0, 200);
    lines.shift();
    while (lines.length && !lines[0].trim()) lines.shift();
  }

  // Detect optional ThreadBook metadata line (*Author • Date*)
  if (lines.length > 0) {
    const metaMatch = lines[0].match(/^\*(.+?)\s+[•·]\s+.+?\*$/);
    if (metaMatch) {
      author = metaMatch[1].replace(/^@/, '').trim().slice(0, 100) || 'Anonymous';
      lines.shift();
      while (lines.length && !lines[0].trim()) lines.shift();
    }
  }

  let tags = [];
  if (lines.length > 0) {
    const tagMatch = lines[0].trim().match(/^Tags:\s*(.+)$/i);
    if (tagMatch) {
      tags = tagMatch[1]
        .split(',')
        .map((t) => t.trim().replace(/^#+/, '').toLowerCase())
        .filter(Boolean);
      lines.shift();
      while (lines.length && !lines[0].trim()) lines.shift();
    }
  }

  const content = lines.join('\n').trim();
  if (!content) return null;

  return { title, author, content, is_pinned: isPinned, tags };
}

/**
 * Parse a .md file into ThreadBook block objects.
 * splitMode: 'auto' (by --- dividers outside code fences), 'headings' (by # / ##), 'single' (1 block)
 */
export function parseMarkdownFileToBlocks(rawText, filename = 'Imported Note.md', splitMode = 'auto') {
  const cleanName = filename.replace(/\.md$/i, '').trim() || 'Imported Note';
  const normalized = (rawText || '').replace(/\r\n/g, '\n');
  let lines = normalized.split('\n');

  if (splitMode === 'single') {
    const single = extractBlockFromLines(lines, cleanName);
    return single ? [single] : [];
  }

  // Strip optional multi-block ThreadBook export document header (# Title + > ThreadBook · ... quote without | author)
  let startIdx = 0;
  while (startIdx < lines.length && !lines[startIdx].trim()) startIdx++;
  if (startIdx < lines.length && /^#\s+/.test(lines[startIdx])) {
    let lookahead = startIdx + 1;
    while (lookahead < lines.length && !lines[lookahead].trim()) lookahead++;
    if (lookahead < lines.length && /^>\s*ThreadBook\b/i.test(lines[lookahead])) {
      const quoteLine = lines[lookahead];
      const pipeIdx = quoteLine.indexOf('|');
      if (pipeIdx !== -1 && !/\b(Thread Export|Section Export|Notebook Export)\b/i.test(quoteLine)) {
        // Single-block export: keep the # Title line and convert `> ... | Author • Date` to `*Author • Date*`
        const metaPart = quoteLine.slice(pipeIdx + 1).trim();
        lines = [lines[startIdx], metaPart ? `*${metaPart}*` : '', ...lines.slice(lookahead + 1)];
      } else {
        lines = lines.slice(lookahead + 1);
      }
    } else if (lookahead < lines.length && /^##\s+/.test(lines[lookahead])) {
      // Document-level `# Title` immediately followed by `## Block` headings
      lines = lines.slice(lookahead);
    }
  }

  if (splitMode === 'headings') {
    const chunks = [];
    let current = [];
    let fenceChar = null;
    let fenceLen = 0;

    for (const line of lines) {
      if (!fenceChar) {
        const fm = line.match(FENCE_OPEN_RE);
        if (fm) {
          fenceChar = fm[1][0];
          fenceLen = fm[1].length;
        } else if (/^#{1,2}\s+/.test(line) && current.some((l) => l.trim())) {
          chunks.push(current);
          current = [];
        }
      } else {
        const trimmedClose = line.trim();
        if (trimmedClose.startsWith(fenceChar.repeat(fenceLen))) {
          let onlyFence = true;
          for (let c = 0; c < trimmedClose.length; c++) {
            if (trimmedClose[c] !== fenceChar) {
              onlyFence = false;
              break;
            }
          }
          if (onlyFence && trimmedClose.length >= fenceLen) fenceChar = null;
        }
      }
      current.push(line);
    }
    if (current.some((l) => l.trim())) chunks.push(current);

    return chunks
      .map((chunk, idx) => extractBlockFromLines(chunk, `${cleanName} (${idx + 1})`))
      .filter(Boolean);
  }

  // Default 'auto': split on --- horizontal rules outside code fences
  const chunks = splitOutsideFences(lines, (line) => HR_RE.test(line));
  const blocks = chunks
    .map((chunk, idx) =>
      extractBlockFromLines(chunk, chunks.length === 1 ? cleanName : `${cleanName} (${idx + 1})`)
    )
    .filter(Boolean);

  return blocks;
}
