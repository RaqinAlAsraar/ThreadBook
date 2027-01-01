import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Calendar,
  CheckSquare,
  Code,
  Columns2,
  Eye,
  FileCode,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  LayoutTemplate,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minus,
  PanelRight,
  PenLine,
  Plus,
  Quote,
  Sparkles,
  Strikethrough,
  Table2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { MarkdownRenderer } from './MarkdownRenderer';
import { CodeInsertDialog } from './CodeInsertDialog';
import { TagPills } from './TagControls';
import { toDateKey } from '../lib/dynamicElements';
import { cn } from '../lib/cn';

const STARTER_TEMPLATES = [
  {
    id: 'preset-bug',
    name: 'Bug Bounty Finding',
    title_template: 'Vulnerability: ',
    tags: ['security', 'finding'],
    content: `## Summary\n\n## Target & Endpoint\n- **Target**: \n- **Severity**: \n\n## Steps to Reproduce\n1. \n2. \n\n## Impact & Remediation\n`,
  },
  {
    id: 'preset-study',
    name: 'Study / Lecture Note',
    title_template: 'Topic: ',
    tags: ['notes'],
    content: `## Key Concepts\n- \n\n## Detailed Notes\n\n## Questions / Review\n- [ ] `,
  },
  {
    id: 'preset-book',
    name: 'Book Summary',
    title_template: 'Book: ',
    tags: ['reading'],
    content: `## Core Thesis\n\n## Favorite Quotes\n> \n\n## Takeaways\n- `,
  },
  {
    id: 'preset-daily',
    name: 'Daily Progress Log',
    title_template: `Progress Log - ${new Date().toLocaleDateString()}`,
    tags: ['progress'],
    content: `## Today's Focus\n- [ ] \n\n## Notes & Reflections\n\n## Next Steps\n- [ ] `,
  },
];

export function WriterPad({
  draft,
  onChangeDraft,
  editingBlock,
  onCancelEdit,
  onSubmit,
  saving = false,
  dictionary = [],
  onOpenImage,
  onClose,
  isFullscreen = true,
  onToggleFullscreen,
}) {
  // In side mode: 'write' | 'preview'. In fullscreen: 'write' | 'split' | 'preview'
  const [viewMode, setViewMode] = useState('write');
  const [uploading, setUploading] = useState(false);
  const [uploadedImages, setUploadedImages] = useState([]);
  const [error, setError] = useState('');
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  const [caretCoords, setCaretCoords] = useState({ top: 0, left: 0, lineHeight: 24 });
  const [dismissedPrefix, setDismissedPrefix] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [customTemplates, setCustomTemplates] = useState([]);
  const [hiddenPresets, setHiddenPresets] = useState(() => {
    try {
      const raw = localStorage.getItem('threadbook_hidden_presets');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [newTemplateName, setNewTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const textareaRef = useRef(null);
  const mirrorRef = useRef(null);
  const fileInputRef = useRef(null);
  const { showToast } = useToast();
  const { tree } = useWorkspace();

  useEffect(() => {
    api.getTemplates().then((res) => setCustomTemplates(res.templates || [])).catch(() => {});
  }, []);

  const applyTemplate = (tpl) => {
    const hasExisting = Boolean(draft.content.trim());
    const mergedTags = Array.from(new Set([...(draft.tags || []), ...(tpl.tags || [])]));
    onChangeDraft({
      ...draft,
      title: draft.title.trim() ? draft.title : tpl.title_template || '',
      content: hasExisting
        ? `${draft.content.trimEnd()}\n\n${tpl.content}`
        : tpl.content,
      tags: mergedTags,
    });
    setTemplatesOpen(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const handleSaveAsTemplate = async () => {
    const name = newTemplateName.trim();
    if (!name) {
      showToast('Enter a template name first.', 'error');
      return;
    }
    if (!draft.content.trim()) {
      showToast('Write some content before saving a template.', 'error');
      return;
    }
    setSavingTemplate(true);
    try {
      const res = await api.createTemplate({
        name,
        title_template: draft.title.trim(),
        content: draft.content,
        tags: draft.tags || [],
      });
      setCustomTemplates((prev) => [res.template, ...prev]);
      setNewTemplateName('');
      showToast(`Saved template "${name}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not save template.', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (id, name) => {
    try {
      await api.deleteTemplate(id);
      setCustomTemplates((prev) => prev.filter((t) => t.id !== id));
      showToast(`Deleted template "${name}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not delete template.', 'error');
    }
  };

  const handleDeletePreset = (id, name) => {
    setHiddenPresets((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        localStorage.setItem('threadbook_hidden_presets', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    showToast(`Deleted preset "${name}".`, 'success');
  };

  const handleRestorePresets = () => {
    setHiddenPresets([]);
    try {
      localStorage.removeItem('threadbook_hidden_presets');
    } catch {
      // ignore
    }
    showToast('Restored starter presets.', 'success');
  };

  const visiblePresets = useMemo(
    () => STARTER_TEMPLATES.filter((t) => !hiddenPresets.includes(t.id)),
    [hiddenPresets]
  );

  // Automatically switch to side-by-side Split view when entering fullscreen on wide screens,
  // and fall back to Write when returning to side mode if Split was active.
  useEffect(() => {
    if (isFullscreen) {
      if (window.innerWidth >= 1024 && viewMode === 'write') {
        setViewMode('split');
      }
    } else if (viewMode === 'split') {
      setViewMode('write');
    }
  }, [isFullscreen]);

  // Allow Esc to close writer pad when fullscreen and code modal is not open
  useEffect(() => {
    if (!isFullscreen || codeModalOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) onClose();
        else onToggleFullscreen?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, codeModalOpen, onClose, onToggleFullscreen]);

  const effectiveMode = !isFullscreen && viewMode === 'split' ? 'write' : viewMode;
  const showEditor = effectiveMode === 'write' || effectiveMode === 'split';
  const showPreview = effectiveMode === 'preview' || effectiveMode === 'split';

  const cycleViewMode = () => {
    if (isFullscreen) {
      setViewMode((prev) => (prev === 'write' ? 'split' : prev === 'split' ? 'preview' : 'write'));
    } else {
      setViewMode((prev) => (prev === 'write' ? 'preview' : 'write'));
    }
  };

  const wordCount = useMemo(() => {
    const text = draft.content || '';
    let count = 0;
    let inWord = false;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      const isSpace = code === 32 || code === 10 || code === 13 || code === 9;
      if (isSpace) {
        inWord = false;
      } else if (!inWord) {
        inWord = true;
        count++;
      }
    }
    return count;
  }, [draft.content]);

  const wikiTargets = useMemo(() => {
    const list = [];
    for (const nb of tree || []) {
      for (const th of nb.threads || []) {
        list.push({ id: th.id, name: th.name, path: nb.name });
      }
      for (const sec of nb.sections || []) {
        for (const th of sec.threads || []) {
          list.push({ id: th.id, name: th.name, path: `${nb.name} / ${sec.name}` });
        }
      }
    }
    return list;
  }, [tree]);

  const activeWikiMatch = useMemo(() => {
    if (!showEditor || !draft.content) return null;
    const before = draft.content.slice(0, cursorPos);
    const match = before.match(/\[\[([^\]\n]*)$/);
    if (!match) return null;
    const query = match[1].trim().toLowerCase();
    if (dismissedPrefix === `[[${query}`) return null;
    const hits = wikiTargets
      .filter((t) => !query || t.name.toLowerCase().includes(query))
      .slice(0, 4);
    if (hits.length === 0) return null;
    return { raw: match[0], query, hits };
  }, [showEditor, draft.content, cursorPos, wikiTargets, dismissedPrefix]);

  // Non-intrusive word suggestions from thread dictionary
  const activeWordMatch = useMemo(() => {
    if (activeWikiMatch) return null;
    if (!showEditor || !draft.content) return null;
    const before = draft.content.slice(0, cursorPos);
    const match = before.match(/([a-zA-Z]{2,})$/);
    if (!match) return null;
    const prefix = match[1].toLowerCase();
    if (dismissedPrefix === prefix) return null;
    const hits = dictionary
      .filter((w) => w.startsWith(prefix) && w !== prefix)
      .slice(0, 4);
    if (hits.length === 0) return null;
    return { prefix, rawPrefix: match[1], hits };
  }, [showEditor, draft.content, cursorPos, dictionary, dismissedPrefix]);

  const suggestion = activeWordMatch
    ? {
        prefix: activeWordMatch.rawPrefix,
        full: activeWordMatch.hits[0],
        remainder: activeWordMatch.hits[0].slice(activeWordMatch.prefix.length),
      }
    : null;

  // Measure caret coordinates so the suggestion bar appears right above the typing line
  useEffect(() => {
    const ta = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!ta || !mirror || (!activeWordMatch && !activeWikiMatch)) return;

    const cs = getComputedStyle(ta);
    mirror.style.width = `${ta.clientWidth}px`;
    mirror.style.fontFamily = cs.fontFamily;
    mirror.style.fontSize = cs.fontSize;
    mirror.style.lineHeight = cs.lineHeight;
    mirror.style.letterSpacing = cs.letterSpacing;
    mirror.style.padding = cs.padding;

    const beforeText = draft.content.slice(0, cursorPos);
    mirror.textContent = beforeText;
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    mirror.appendChild(marker);

    const lineHeight = parseFloat(cs.lineHeight) || 24;
    const top = marker.offsetTop - ta.scrollTop;
    const left = Math.min(Math.max(0, marker.offsetLeft), Math.max(0, ta.clientWidth - 240));
    setCaretCoords({ top, left, lineHeight });
  }, [draft.content, cursorPos, activeWordMatch, activeWikiMatch]);

  const applyWikiTarget = (target) => {
    const ta = textareaRef.current;
    if (!activeWikiMatch || !ta) return;
    const pos = ta.selectionStart;
    const before = draft.content.slice(0, pos);
    const after = draft.content.slice(pos);
    const start = before.lastIndexOf('[[');
    if (start === -1) return;
    const inserted = `[[${target.name}|${target.id}]]`;
    const nextContent = `${before.slice(0, start)}${inserted}${after}`;
    const nextPos = start + inserted.length;
    onChangeDraft({ ...draft, content: nextContent });
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextPos, nextPos);
      setCursorPos(nextPos);
    });
  };

  const applySuggestionWord = (word) => {
    const ta = textareaRef.current;
    if (!activeWordMatch || !ta) return;
    const pos = ta.selectionStart;
    const before = draft.content.slice(0, pos);
    const after = draft.content.slice(pos);
    const remainder = word.slice(activeWordMatch.prefix.length);
    const nextContent = before + remainder + after;
    onChangeDraft({ ...draft, content: nextContent });
    const nextPos = pos + remainder.length;
    setDismissedPrefix('');
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextPos, nextPos);
      setCursorPos(nextPos);
    });
  };

  const applySuggestion = () => {
    if (suggestion) applySuggestionWord(suggestion.full);
  };

  const insertSnippet = (before, after = '') => {
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const selected = draft.content.slice(start, end);
    const nextText =
      draft.content.slice(0, start) + before + selected + after + draft.content.slice(end);
    onChangeDraft({ ...draft, content: nextText });
    const nextCursorStart = start + before.length;
    const nextCursorEnd = nextCursorStart + selected.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextCursorStart, nextCursorEnd);
      setCursorPos(nextCursorEnd);
    });
  };

  const prefixCurrentLine = (prefix) => {
    const ta = textareaRef.current;
    if (!ta) return;
    const pos = ta.selectionStart;
    const lineStart = draft.content.lastIndexOf('\n', pos - 1) + 1;
    const nextText =
      draft.content.slice(0, lineStart) + prefix + draft.content.slice(lineStart);
    onChangeDraft({ ...draft, content: nextText });
    const nextPos = pos + prefix.length;
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(nextPos, nextPos);
      setCursorPos(nextPos);
    });
  };

  const uploadAndInsertImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const data = await api.uploadFile(file);
      if (data?.url) {
        const tag = `\n![${file.name}](${data.url})\n`;
        const ta = textareaRef.current;
        const pos = ta ? ta.selectionStart : draft.content.length;
        const nextText = draft.content.slice(0, pos) + tag + draft.content.slice(pos);
        onChangeDraft({ ...draft, content: nextText });
        setUploadedImages((prev) => [...prev, { url: data.url, name: file.name }]);
        showToast('Image uploaded and inserted.', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) await uploadAndInsertImage(file);
    e.target.value = '';
  };

  const handlePaste = async (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await uploadAndInsertImage(file);
          return;
        }
      }
    }
  };

  const handleDrop = async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      e.preventDefault();
      await uploadAndInsertImage(file);
    }
  };

  const handleClear = () => {
    setError('');
    setUploadedImages([]);
    if (!isFullscreen) setViewMode('write');
    if (editingBlock) {
      onCancelEdit();
    } else {
      onChangeDraft({ title: '', author: '', content: '', tags: [], dateMode: 'auto', customDate: '' });
    }
  };

  const submitCurrentDraft = async () => {
    if (!draft.content.trim()) {
      setError('Please write some content before saving.');
      if (effectiveMode === 'preview') setViewMode('write');
      requestAnimationFrame(() => textareaRef.current?.focus());
      return;
    }
    setError('');
    const ok = await onSubmit();
    if (ok) {
      setUploadedImages([]);
      setViewMode('write');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitCurrentDraft();
  };

  const handleEditorKeyDown = (e) => {
    const ta = textareaRef.current;
    if (!ta) return;

    // Ctrl/Cmd shortcuts inside editor
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (e.key === 'Enter') {
        e.preventDefault();
        submitCurrentDraft();
        return;
      }
      if (k === 'b' && !e.shiftKey) {
        e.preventDefault();
        insertSnippet('**', '**');
        return;
      }
      if (k === 'i' && !e.shiftKey) {
        e.preventDefault();
        insertSnippet('*', '*');
        return;
      }
      if (e.key === '`' && !e.shiftKey) {
        e.preventDefault();
        insertSnippet('`', '`');
        return;
      }
      if (k === 'x' && e.shiftKey) {
        e.preventDefault();
        insertSnippet('~~', '~~');
        return;
      }
      if (k === 'l' && e.shiftKey) {
        e.preventDefault();
        insertSnippet('[', '](https://)');
        return;
      }
      if (k === 'k' && e.shiftKey) {
        e.preventDefault();
        prefixCurrentLine('- [ ] ');
        return;
      }
      if (k === 'q' && e.shiftKey) {
        e.preventDefault();
        prefixCurrentLine('> ');
        return;
      }
      if (k === 'c' && e.shiftKey) {
        e.preventDefault();
        setCodeModalOpen(true);
        return;
      }
      if (k === 'p' && e.shiftKey) {
        e.preventDefault();
        cycleViewMode();
        return;
      }
    }

    // Tab: accept autocomplete suggestion or indent list line
    if (e.key === 'Tab') {
      if (suggestion && !e.shiftKey) {
        e.preventDefault();
        applySuggestion();
        return;
      }
      const start = ta.selectionStart;
      const lineStart = draft.content.lastIndexOf('\n', start - 1) + 1;
      const lineEndIdx = draft.content.indexOf('\n', start);
      const lineEnd = lineEndIdx === -1 ? draft.content.length : lineEndIdx;
      const currentLine = draft.content.slice(lineStart, lineEnd);

      if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(currentLine)) {
        e.preventDefault();
        if (e.shiftKey) {
          const outdented = currentLine.replace(/^ {1,2}/, '');
          const diff = currentLine.length - outdented.length;
          const nextText =
            draft.content.slice(0, lineStart) + outdented + draft.content.slice(lineEnd);
          onChangeDraft({ ...draft, content: nextText });
          const nextPos = Math.max(lineStart, start - diff);
          requestAnimationFrame(() => {
            ta.setSelectionRange(nextPos, nextPos);
            setCursorPos(nextPos);
          });
        } else {
          const nextText =
            draft.content.slice(0, lineStart) + '  ' + draft.content.slice(lineStart);
          onChangeDraft({ ...draft, content: nextText });
          const nextPos = start + 2;
          requestAnimationFrame(() => {
            ta.setSelectionRange(nextPos, nextPos);
            setCursorPos(nextPos);
          });
        }
        return;
      }
    }

    // Enter: auto-continue .md bullet, numbered, or task lists
    if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      if (start !== end) return;
      const lineStart = draft.content.lastIndexOf('\n', start - 1) + 1;
      const lineBeforeCursor = draft.content.slice(lineStart, start);

      const taskMatch = lineBeforeCursor.match(/^(\s*[-*+]\s+\[[ xX]\]\s+)(.*)$/);
      const olMatch = lineBeforeCursor.match(/^(\s*)(\d+)([.)]\s+)(.*)$/);
      const ulMatch = lineBeforeCursor.match(/^(\s*[-*+]\s+)(.*)$/);

      if (taskMatch) {
        e.preventDefault();
        if (!taskMatch[2].trim()) {
          const nextText = draft.content.slice(0, lineStart) + draft.content.slice(start);
          onChangeDraft({ ...draft, content: nextText });
          requestAnimationFrame(() => {
            ta.setSelectionRange(lineStart, lineStart);
            setCursorPos(lineStart);
          });
        } else {
          const prefix = '\n' + taskMatch[1].replace(/\[[xX]\]/, '[ ]');
          insertSnippet(prefix, '');
        }
      } else if (olMatch) {
        e.preventDefault();
        if (!olMatch[4].trim()) {
          const nextText = draft.content.slice(0, lineStart) + draft.content.slice(start);
          onChangeDraft({ ...draft, content: nextText });
          requestAnimationFrame(() => {
            ta.setSelectionRange(lineStart, lineStart);
            setCursorPos(lineStart);
          });
        } else {
          const nextNum = Number(olMatch[2]) + 1;
          insertSnippet(`\n${olMatch[1]}${nextNum}${olMatch[3]}`, '');
        }
      } else if (ulMatch) {
        e.preventDefault();
        if (!ulMatch[2].trim()) {
          const nextText = draft.content.slice(0, lineStart) + draft.content.slice(start);
          onChangeDraft({ ...draft, content: nextText });
          requestAnimationFrame(() => {
            ta.setSelectionRange(lineStart, lineStart);
            setCursorPos(lineStart);
          });
        } else {
          insertSnippet(`\n${ulMatch[1]}`, '');
        }
      }
    }
  };

  const toolbarButtons = [
    { label: 'Heading 1', icon: Heading1, action: () => prefixCurrentLine('# ') },
    { label: 'Heading 2', icon: Heading2, action: () => prefixCurrentLine('## ') },
    { label: 'Heading 3', icon: Heading3, action: () => prefixCurrentLine('### ') },
    { divider: true },
    { label: 'Bold (Ctrl+B)', icon: Bold, action: () => insertSnippet('**', '**') },
    { label: 'Italic (Ctrl+I)', icon: Italic, action: () => insertSnippet('*', '*') },
    { label: 'Strikethrough (Ctrl+Shift+X)', icon: Strikethrough, action: () => insertSnippet('~~', '~~') },
    { label: 'Inline code (Ctrl+`)', icon: Code, action: () => insertSnippet('`', '`') },
    { divider: true },
    { label: 'Blockquote (Ctrl+Shift+Q)', icon: Quote, action: () => prefixCurrentLine('> ') },
    { label: 'Bullet list', icon: List, action: () => prefixCurrentLine('- ') },
    { label: 'Numbered list', icon: ListOrdered, action: () => prefixCurrentLine('1. ') },
    { label: 'Task checkbox (Ctrl+Shift+K)', icon: CheckSquare, action: () => prefixCurrentLine('- [ ] ') },
    {
      label: 'Insert table',
      icon: Table2,
      action: () =>
        insertSnippet('\n| Column 1 | Column 2 |\n| :--- | :--- |\n| Value 1 | Value 2 |\n', ''),
    },
    { label: 'Horizontal divider', icon: Minus, action: () => insertSnippet('\n---\n', '') },
    { divider: true },
    { label: 'Insert link (Ctrl+Shift+L)', icon: Link2, action: () => insertSnippet('[Link text](', ')') },
    { label: 'Insert code block (Ctrl+Shift+C)', icon: FileCode, action: () => setCodeModalOpen(true) },
    {
      label: uploading ? 'Uploading image...' : 'Upload image',
      icon: ImagePlus,
      action: () => fileInputRef.current?.click(),
      disabled: uploading,
    },
  ];

  const modeTabs = isFullscreen
    ? [
        { id: 'write', label: 'Write', icon: PenLine },
        { id: 'split', label: 'Split', icon: Columns2 },
        { id: 'preview', label: 'Preview', icon: Eye },
      ]
    : [
        { id: 'write', label: 'Write', icon: PenLine },
        { id: 'preview', label: 'Preview', icon: Eye },
      ];

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          submitCurrentDraft();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
          e.preventDefault();
          cycleViewMode();
        }
      }}
      className="flex flex-col h-full bg-bgCard min-h-0"
    >
      {/* Unified Studio Top Bar */}
      <div
        className={cn(
          'border-b border-borderMain bg-bgHeader flex items-center justify-between gap-2 shrink-0',
          isFullscreen ? 'px-5 sm:px-8 h-14' : 'px-4 h-12'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="size-6 rounded-md bg-bgSubtle border border-borderMain text-brandAccent flex items-center justify-center shrink-0">
            <PenLine className="size-3.5" aria-hidden="true" />
          </span>
          <span className="text-sm font-semibold text-textHeaderTitle truncate">
            {editingBlock ? 'Editing Block' : 'Writer Pad'}
          </span>
          {editingBlock && (
            <span className="hidden sm:inline-block px-2 py-0.5 text-[11px] font-medium rounded-md bg-bgSubtle border border-borderMain text-textCardSub truncate max-w-[160px]">
              {editingBlock.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Editor view mode"
            className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain"
          >
            {modeTabs.map((tab) => {
              const Icon = tab.icon;
              const active = effectiveMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setViewMode(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                    active
                      ? 'bg-bgCard text-textMain shadow-2xs font-semibold'
                      : 'text-textCardSub hover:text-textMain'
                  )}
                >
                  <Icon className="size-3" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Dock writer to side panel' : 'Expand writer fullscreen'}
              title={isFullscreen ? 'Dock to side panel (Ctrl+Shift+F)' : 'Expand fullscreen (Ctrl+Shift+F)'}
              className={cn(
                'items-center gap-1.5 h-7 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs font-medium text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                isFullscreen ? 'hidden xl:inline-flex' : 'inline-flex'
              )}
            >
              {isFullscreen ? (
                <>
                  <PanelRight className="size-3.5" aria-hidden="true" />
                  <span>Dock Side</span>
                </>
              ) : (
                <>
                  <Maximize2 className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Expand</span>
                </>
              )}
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close writer pad"
              title="Close writer pad (Esc)"
              className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Main Writing / Preview Workspace */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-bgCard">
        <div
          className={cn(
            'flex-1 min-h-0 grid',
            effectiveMode === 'split'
              ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-borderMain'
              : 'grid-cols-1'
          )}
        >
          {/* Editor Pane */}
          {showEditor && (
            <div className="flex flex-col min-h-0 overflow-hidden bg-bgCard">
              <div
                className={cn(
                  'flex-1 flex flex-col min-h-0 w-full mx-auto',
                  isFullscreen && effectiveMode === 'write'
                    ? 'max-w-3xl px-6 sm:px-10 pt-6 pb-3'
                    : isFullscreen
                      ? 'px-6 sm:px-8 pt-5 pb-3'
                      : 'px-4 pt-3.5 pb-2'
                )}
              >
                {/* Clean Editorial Title + Inline Author Metadata */}
                <div className="pb-2.5 mb-2.5 border-b border-borderMain space-y-1.5 shrink-0">
                  <label htmlFor="writer-title" className="sr-only">
                    Block title
                  </label>
                  <input
                    id="writer-title"
                    maxLength={200}
                    value={draft.title}
                    onChange={(e) => onChangeDraft({ ...draft, title: e.target.value })}
                    placeholder="Untitled block..."
                    className={cn(
                      'w-full bg-transparent font-editorial font-bold text-textHeaderTitle placeholder:text-textCardSub/50 focus:outline-none',
                      isFullscreen ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
                    )}
                  />
                  {(() => {
                    const getEffectiveDate = () => {
                      if (draft.dateMode === 'custom' && draft.customDate) {
                        const [y, m, d] = draft.customDate.split('-').map(Number);
                        if (y && m && d) {
                          const now = new Date();
                          return new Date(y, m - 1, d, now.getHours(), now.getMinutes());
                        }
                      }
                      return new Date();
                    };
                    const setTitleFromPreset = (kind) => {
                      const dt = getEffectiveDate();
                      let next = '';
                      if (kind === 'date') {
                        next = dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
                      } else if (kind === 'day-date') {
                        next = dt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
                      } else if (kind === 'date-time') {
                        const dPart = dt.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
                        const tPart = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        next = `${dPart} · ${tPart}`;
                      } else if (kind === 'month') {
                        next = dt.toLocaleDateString([], { month: 'long', year: 'numeric' });
                      }
                      onChangeDraft({ ...draft, title: next });
                    };
                    return (
                      <div className="flex items-center gap-1 flex-wrap text-[10px] text-textCardSub">
                        <span className="opacity-75 mr-0.5">Title:</span>
                        {[
                          { id: 'date', label: 'Date' },
                          { id: 'day-date', label: 'Day + Date' },
                          { id: 'date-time', label: 'Date + Time' },
                          { id: 'month', label: 'Month' },
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setTitleFromPreset(p.id)}
                            className="px-1.5 py-0.5 rounded bg-bgMain border border-borderMain hover:border-brandAccent hover:text-textMain transition-colors"
                          >
                            {p.label}
                          </button>
                        ))}
                        {draft.title && (
                          <button
                            type="button"
                            onClick={() => onChangeDraft({ ...draft, title: '' })}
                            className="px-1.5 py-0.5 rounded text-textCardSub hover:text-red-600 transition-colors"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-textCardSub">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <User className="size-3 shrink-0 opacity-75" aria-hidden="true" />
                      <label htmlFor="writer-author" className="sr-only">
                        Author
                      </label>
                      <input
                        id="writer-author"
                        maxLength={100}
                        value={draft.author}
                        onChange={(e) => onChangeDraft({ ...draft, author: e.target.value })}
                        placeholder="Author (optional)"
                        className="w-full max-w-44 bg-transparent text-xs text-textCardSub placeholder:text-textCardSub/60 focus:text-textMain focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Calendar className="size-3 shrink-0 opacity-75" aria-hidden="true" />
                      <div className="inline-flex p-0.5 rounded-lg bg-bgMain border border-borderMain text-[10px]">
                        {[
                          { id: 'auto', label: 'Auto' },
                          { id: 'custom', label: 'Custom' },
                          { id: 'none', label: 'No Date' },
                        ].map((m) => {
                          const active = (draft.dateMode || 'auto') === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                onChangeDraft({
                                  ...draft,
                                  dateMode: m.id,
                                  customDate:
                                    m.id === 'custom' && !draft.customDate
                                      ? toDateKey(Date.now())
                                      : draft.customDate,
                                })
                              }
                              className={cn(
                                'px-1.5 py-0.5 rounded transition-colors',
                                active
                                  ? 'bg-bgCard text-textMain font-semibold shadow-2xs'
                                  : 'text-textCardSub hover:text-textMain'
                              )}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                      {draft.dateMode === 'custom' && (
                        <input
                          type="date"
                          aria-label="Custom block date"
                          value={draft.customDate || toDateKey(Date.now())}
                          onChange={(e) =>
                            onChangeDraft({ ...draft, customDate: e.target.value })
                          }
                          className="h-6 px-1.5 rounded-md border border-borderMain bg-bgMain text-[11px] text-textMain focus:outline-2 focus:outline-brandAccent"
                        />
                      )}
                    </div>
                  </div>
                  <TagPills
                    editable
                    tags={draft.tags || []}
                    onChange={(tags) => onChangeDraft({ ...draft, tags })}
                    placeholder="Add tag"
                    className="pt-0.5"
                  />
                </div>

                {/* Single-line Horizontal Formatting Strip */}
                <div
                  role="toolbar"
                  aria-label="Formatting tools"
                  className="flex items-center gap-0.5 overflow-x-auto pb-2 mb-2 border-b border-borderMain/70 shrink-0"
                >
                  {toolbarButtons.map((btn, idx) => {
                    if (btn.divider) {
                      return <div key={`div-${idx}`} className="w-px h-4 bg-borderMain mx-1 shrink-0" />;
                    }
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.label}
                        type="button"
                        disabled={btn.disabled}
                        onClick={btn.action}
                        aria-label={btn.label}
                        title={btn.label}
                        className="p-1.5 rounded-md text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors disabled:opacity-50 shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                      </button>
                    );
                  })}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <div className="w-px h-4 bg-borderMain mx-1 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setTemplatesOpen((o) => !o)}
                    aria-expanded={templatesOpen}
                    title="Block Templates"
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent',
                      templatesOpen
                        ? 'bg-brandAccent text-brandFg'
                        : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle'
                    )}
                  >
                    <LayoutTemplate className="size-3.5" aria-hidden="true" />
                    <span>Templates</span>
                  </button>
                </div>

                {templatesOpen && (
                  <div className="mb-2.5 p-3 rounded-xl border border-borderMain bg-bgMain/60 space-y-2.5 shrink-0 animate-enter">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={newTemplateName}
                        onChange={(e) => setNewTemplateName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveAsTemplate();
                          }
                        }}
                        placeholder="Save current draft as template..."
                        maxLength={100}
                        className="flex-1 h-7 px-2.5 rounded-lg border border-borderMain bg-bgCard text-xs text-textMain focus:outline-2 focus:outline-brandAccent"
                      />
                      <button
                        type="button"
                        disabled={savingTemplate}
                        onClick={handleSaveAsTemplate}
                        className="h-7 px-2.5 rounded-lg bg-brandAccent text-brandFg text-[11px] font-medium inline-flex items-center gap-1 hover:brightness-110 disabled:opacity-50 shrink-0"
                      >
                        <Plus className="size-3" aria-hidden="true" />
                        <span>Save</span>
                      </button>
                    </div>

                    {customTemplates.length > 0 && (
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-textCardSub mb-1">
                          Your Templates
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {customTemplates.map((tpl) => (
                            <div
                              key={tpl.id}
                              className="inline-flex items-center rounded-lg border border-borderMain bg-bgCard overflow-hidden"
                            >
                              <button
                                type="button"
                                onClick={() => applyTemplate(tpl)}
                                className="px-2.5 py-1 text-xs font-medium text-textMain hover:bg-bgSubtle transition-colors"
                              >
                                {tpl.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                                aria-label={`Delete template ${tpl.name}`}
                                className="px-1.5 py-1 text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors"
                              >
                                <Trash2 className="size-3" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(visiblePresets.length > 0 || hiddenPresets.length > 0) && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-textCardSub">
                            Starter Presets
                          </span>
                          {hiddenPresets.length > 0 && (
                            <button
                              type="button"
                              onClick={handleRestorePresets}
                              className="text-[10px] font-medium text-brandAccent hover:underline"
                            >
                              Restore presets
                            </button>
                          )}
                        </div>
                        {visiblePresets.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {visiblePresets.map((tpl) => (
                              <div
                                key={tpl.id}
                                className="inline-flex items-center rounded-lg border border-borderMain bg-bgCard overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() => applyTemplate(tpl)}
                                  className="px-2.5 py-1 text-xs font-medium text-textMain hover:bg-bgSubtle transition-colors"
                                >
                                  {tpl.name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePreset(tpl.id, tpl.name)}
                                  aria-label={`Delete preset ${tpl.name}`}
                                  title={`Delete preset ${tpl.name}`}
                                  className="px-1.5 py-1 text-textCardSub hover:text-red-600 hover:bg-red-500/10 transition-colors"
                                >
                                  <Trash2 className="size-3" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Unboxed Distraction-Free Textarea */}
                <div className="relative flex-1 flex flex-col min-h-0">
                  {/* Hidden mirror for accurate caret line positioning */}
                  <div
                    ref={mirrorRef}
                    aria-hidden="true"
                    className="invisible absolute top-0 left-0 pointer-events-none whitespace-pre-wrap break-words overflow-hidden"
                  />

                  {/* Notepad-style auto-write / wiki-link suggestion bar above the typing line */}
                  {(activeWikiMatch || activeWordMatch) && (
                    <div
                      role="listbox"
                      aria-label={activeWikiMatch ? 'Thread link suggestions' : 'Word suggestions'}
                      style={{
                        top:
                          caretCoords.top >= 38
                            ? `${caretCoords.top - 36}px`
                            : `${caretCoords.top + caretCoords.lineHeight + 4}px`,
                        left: `${caretCoords.left}px`,
                      }}
                      className="absolute z-20 inline-flex items-center gap-1 p-1 rounded-xl bg-bgHeader border border-borderMain shadow-lg max-w-[calc(100%-8px)] overflow-x-auto animate-enter"
                    >
                      <Sparkles className="size-3 text-brandAccent ml-1 shrink-0" aria-hidden="true" />
                      {activeWikiMatch
                        ? activeWikiMatch.hits.map((target, idx) => (
                            <button
                              key={target.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applyWikiTarget(target);
                              }}
                              title={target.path}
                              className={cn(
                                'px-2 py-0.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                                idx === 0
                                  ? 'bg-brandAccent text-brandFg'
                                  : 'text-textMain hover:bg-bgSubtle'
                              )}
                            >
                              {target.name}
                              {idx === 0 && (
                                <kbd className="ml-1.5 text-[10px] font-mono opacity-80">Tab</kbd>
                              )}
                            </button>
                          ))
                        : activeWordMatch.hits.map((word, idx) => (
                            <button
                              key={word}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                applySuggestionWord(word);
                              }}
                              className={cn(
                                'px-2 py-0.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0',
                                idx === 0
                                  ? 'bg-brandAccent text-brandFg'
                                  : 'text-textMain hover:bg-bgSubtle'
                              )}
                            >
                              {word}
                              {idx === 0 && (
                                <kbd className="ml-1.5 text-[10px] font-mono opacity-80">Tab</kbd>
                              )}
                            </button>
                          ))}
                    </div>
                  )}

                  <label htmlFor="writer-content" className="sr-only">
                    Block markdown content
                  </label>
                  <textarea
                    id="writer-content"
                    ref={textareaRef}
                    value={draft.content}
                    onChange={(e) => {
                      onChangeDraft({ ...draft, content: e.target.value });
                      setCursorPos(e.target.selectionStart);
                      setDismissedPrefix('');
                      if (error) setError('');
                    }}
                    onClick={(e) => setCursorPos(e.currentTarget.selectionStart)}
                    onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart)}
                    onScroll={() => setCaretCoords((c) => ({ ...c }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Tab' && !e.shiftKey && activeWikiMatch) {
                        e.preventDefault();
                        applyWikiTarget(activeWikiMatch.hits[0]);
                        return;
                      }
                      if (e.key === 'Escape' && (activeWikiMatch || activeWordMatch)) {
                        e.stopPropagation();
                        e.preventDefault();
                        setDismissedPrefix(
                          activeWikiMatch ? `[[${activeWikiMatch.query}` : activeWordMatch.prefix
                        );
                        return;
                      }
                      handleEditorKeyDown(e);
                    }}
                    onPaste={handlePaste}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    placeholder="Write standard .md markdown, paste screenshots, or press Ctrl+/ for guides..."
                    aria-invalid={Boolean(error)}
                    className={cn(
                      'flex-1 w-full bg-transparent text-textMain placeholder:text-textCardSub/50 resize-none focus:outline-none min-h-[160px]',
                      isFullscreen ? 'text-[1rem] leading-[1.75]' : 'text-[0.9375rem] leading-[1.68]'
                    )}
                  />

                  {error && (
                    <p role="alert" className="text-xs text-red-600 pt-1.5 shrink-0">
                      {error}
                    </p>
                  )}

                  {uploadedImages.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-2 mt-2 border-t border-borderMain/60 shrink-0">
                      {uploadedImages.map((img, i) => (
                        <img
                          key={`${img.url}-${i}`}
                          src={img.url}
                          alt={img.name}
                          className="size-11 rounded-lg object-cover border border-borderMain shrink-0"
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live Preview Pane */}
          {showPreview && (
            <div className="flex flex-col min-h-0 overflow-y-auto bg-bgMain/30">
              <div
                className={cn(
                  'w-full mx-auto',
                  isFullscreen && effectiveMode === 'preview'
                    ? 'max-w-3xl px-6 sm:px-10 py-7'
                    : isFullscreen
                      ? 'px-6 sm:px-8 py-6'
                      : 'px-4 py-4'
                )}
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-textCardSub mb-2">
                  Live Preview
                </div>
                <h3 className="font-editorial text-xl sm:text-2xl font-bold text-textHeaderTitle leading-snug break-words">
                  {draft.title.trim() || 'Untitled block'}
                </h3>
                <p className="text-xs font-medium text-textCardSub mt-1">
                  {draft.author.trim() || 'Anonymous'}
                </p>
                <hr className="border-borderMain my-4" />
                <MarkdownRenderer
                  content={draft.content}
                  interactiveTasks={false}
                  onOpenImage={onOpenImage}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact Studio Status & Action Bar */}
      <div
        className={cn(
          'border-t border-borderMain bg-bgHeader flex items-center justify-between gap-3 shrink-0',
          isFullscreen ? 'px-5 sm:px-8 h-14' : 'px-4 h-12'
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs text-textCardSub tabular-nums shrink-0">
            {wordCount} {wordCount === 1 ? 'word' : 'words'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={handleClear}
            className="h-8 px-3 rounded-lg text-xs font-medium text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            {editingBlock ? 'Cancel Edit' : 'Clear'}
          </button>
          <button
            type="submit"
            disabled={saving || uploading}
            title="Save (Ctrl+Enter)"
            className="h-8 px-4 rounded-lg bg-brandAccent text-brandFg text-xs sm:text-sm font-medium hover:brightness-110 transition-all disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            {saving
              ? 'Saving...'
              : editingBlock
                ? 'Save Changes'
                : 'Add to Thread'}
          </button>
        </div>
      </div>

      <CodeInsertDialog
        open={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        onInsert={({ filename, code }) => {
          insertSnippet(`\n\`\`\`${filename}\n${code}\n\`\`\`\n`, '');
        }}
      />
    </form>
  );
}
