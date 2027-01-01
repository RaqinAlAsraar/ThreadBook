import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileCode2,
  FileDown,
  FileText,
  Pin,
  Search,
} from 'lucide-react';
import { ModalDialog } from './Dialog';
import {
  buildMarkdownDocument,
  exportAsDocx,
  exportAsHtml,
  exportAsMarkdown,
} from '../lib/exportThread';
import { useToast } from '../context/ToastContext';
import { cn } from '../lib/cn';

/**
 * Wide, responsive Export Studio supporting:
 * - Scopes: 'block' (single block), 'thread', 'section', 'notebook'
 * - Formats: Markdown (.md + Copy .md), Offline HTML (.html), Word/Docs (.docx)
 */
export function ExportDialog({
  open,
  onClose,
  scope = 'thread',
  title = 'Export',
  blocks = [],
  exportPayload = null,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [filterText, setFilterText] = useState('');
  const [includeMetadata, setIncludeMetadata] = useState(true);
  const [includePinnedBadge, setIncludePinnedBadge] = useState(true);
  const [includeToc, setIncludeToc] = useState(true);
  const [printLight, setPrintLight] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const { showToast } = useToast();

  const isContainerScope = scope === 'notebook' || scope === 'section';

  useEffect(() => {
    if (open) {
      setSelectedIds(blocks.map((b) => b.id));
      setFilterText('');
      setExportingFormat(null);
      setCopiedMd(false);
    }
  }, [open, blocks]);

  const filteredBlocks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter(
      (b) =>
        (b.title || '').toLowerCase().includes(q) ||
        (b.content || '').toLowerCase().includes(q)
    );
  }, [blocks, filterText]);

  const containerStats = useMemo(() => {
    if (!exportPayload) return { threads: 0, blocks: 0 };
    if (scope === 'section') {
      const threads = exportPayload.threads || [];
      const totalBlocks = threads.reduce((sum, t) => sum + (t.blocks?.length || 0), 0);
      return { threads: threads.length, blocks: totalBlocks };
    }
    if (scope === 'notebook') {
      const secThreads = (exportPayload.sections || []).flatMap((s) => s.threads || []);
      const allThreads = [...secThreads, ...(exportPayload.threads || [])];
      const totalBlocks = allThreads.reduce((sum, t) => sum + (t.blocks?.length || 0), 0);
      return { threads: allThreads.length, blocks: totalBlocks };
    }
    return { threads: 1, blocks: selectedIds.length };
  }, [exportPayload, scope, selectedIds.length]);

  const allSelected = blocks.length > 0 && selectedIds.length === blocks.length;

  const toggleAll = (checked) => {
    setSelectedIds(checked ? blocks.map((b) => b.id) : []);
  };

  const selectPinnedOnly = () => {
    const pinnedIds = blocks.filter((b) => b.is_pinned).map((b) => b.id);
    if (pinnedIds.length === 0) {
      showToast('No pinned blocks in this thread.', 'info');
      return;
    }
    setSelectedIds(pinnedIds);
  };

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const buildPayload = () => {
    if (isContainerScope && exportPayload) {
      return { ...exportPayload, scope, title };
    }
    const chosenBlocks = blocks.filter((b) => selectedIds.includes(b.id));
    return {
      scope: scope === 'block' ? 'block' : chosenBlocks.length === 1 ? 'block' : 'thread',
      title,
      blocks: chosenBlocks,
    };
  };

  const canExport = isContainerScope ? containerStats.blocks > 0 : selectedIds.length > 0;

  const options = {
    includeMetadata,
    includePinnedBadge,
    includeToc,
    printLight,
  };

  const handleCopyMarkdown = async () => {
    if (!canExport) return;
    try {
      const md = buildMarkdownDocument(buildPayload(), options);
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      showToast('Copied Markdown (.md) to clipboard.', 'success');
      setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      showToast('Clipboard permission denied.', 'error');
    }
  };

  const handleExport = async (format) => {
    if (!canExport) {
      showToast('Nothing selected to export.', 'error');
      return;
    }
    const payload = buildPayload();
    setExportingFormat(format);
    try {
      if (format === 'md') {
        exportAsMarkdown(payload, options);
        showToast('Exported Markdown (.md) file.', 'success');
      } else if (format === 'html') {
        await exportAsHtml(payload, options);
        showToast('Exported HTML document.', 'success');
      } else {
        await exportAsDocx(payload, options);
        showToast('Exported Word/Docs (.docx) document.', 'success');
      }
      onClose();
    } catch (err) {
      showToast(err.message || 'Export failed.', 'error');
    } finally {
      setExportingFormat(null);
    }
  };

  const scopeLabel =
    scope === 'block'
      ? 'Single Block'
      : scope === 'section'
        ? 'Section Folder'
        : scope === 'notebook'
          ? 'Entire Notebook'
          : 'Thread';

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`Export ${scopeLabel}`}
      description={`Export "${title}" as Markdown (.md), HTML, or Word/Docs (.docx).`}
      maxWidthClass="max-w-4xl"
      lightDismiss={!exportingFormat}
      className="p-0"
    >
      <div className="-m-6 flex flex-col max-h-[82dvh]">
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-borderMain overflow-hidden">
          {/* Left Column: Block Selection or Container Summary */}
          <div className="md:col-span-7 flex flex-col min-h-0 p-5 overflow-hidden">
            {isContainerScope ? (
              <div className="flex-1 flex flex-col justify-center items-start gap-3 p-4 rounded-2xl bg-bgMain/50 border border-borderMain">
                <span className="px-2.5 py-1 rounded-md bg-bgSubtle border border-borderMain text-[11px] font-semibold uppercase tracking-wide text-brandAccent">
                  {scopeLabel} Scope
                </span>
                <h2 className="font-editorial text-xl font-bold text-textHeaderTitle">
                  {title}
                </h2>
                <p className="text-sm text-textCardSub">
                  Includes{' '}
                  <strong className="text-textMain tabular-nums">{containerStats.threads}</strong>{' '}
                  {containerStats.threads === 1 ? 'thread' : 'threads'} and{' '}
                  <strong className="text-textMain tabular-nums">{containerStats.blocks}</strong>{' '}
                  {containerStats.blocks === 1 ? 'block' : 'blocks'} in order (pinned items first).
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-borderMain shrink-0">
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-xs sm:text-sm font-medium text-textMain cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) => toggleAll(e.target.checked)}
                        className="size-4 rounded border-borderMain cursor-pointer"
                      />
                      <span>All</span>
                    </label>
                    {blocks.length > 1 && (
                      <button
                        type="button"
                        onClick={selectPinnedOnly}
                        className="px-2 py-1 rounded-lg bg-bgSubtle border border-borderMain text-[11px] font-medium text-textMain hover:border-brandAccent transition-colors"
                      >
                        Pinned Only
                      </button>
                    )}
                  </div>
                  <span className="text-xs text-textCardSub tabular-nums">
                    {selectedIds.length} / {blocks.length} selected
                  </span>
                </div>

                {blocks.length > 3 && (
                  <div className="relative mb-3 shrink-0">
                    <Search
                      className="size-3.5 text-textCardSub absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      value={filterText}
                      onChange={(e) => setFilterText(e.target.value)}
                      placeholder="Filter blocks to include..."
                      aria-label="Filter export blocks"
                      className="w-full h-9 pl-9 pr-3 rounded-xl bg-bgMain border border-borderMain text-xs text-textMain focus:outline-2 focus:outline-brandAccent"
                    />
                  </div>
                )}

                <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px] max-h-[45dvh]">
                  {filteredBlocks.length === 0 ? (
                    <p className="text-sm text-textCardSub py-8 text-center">
                      No blocks match your filter.
                    </p>
                  ) : (
                    filteredBlocks.map((block) => {
                      const checked = selectedIds.includes(block.id);
                      return (
                        <label
                          key={block.id}
                          className={cn(
                            'flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors',
                            checked
                              ? 'border-brandAccent/60 bg-bgSubtle/50'
                              : 'border-borderMain bg-bgMain/35 hover:bg-bgSubtle/40'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(block.id)}
                            className="mt-0.5 size-4 rounded border-borderMain cursor-pointer shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-textMain">
                              {block.is_pinned && (
                                <Pin className="size-3.5 text-brandAccent shrink-0" aria-hidden="true" />
                              )}
                              <span className="truncate">{block.title}</span>
                            </div>
                            <p className="text-xs text-textCardSub line-clamp-1 mt-0.5">
                              {block.content}
                            </p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right Column: Export Options & Format Actions */}
          <div className="md:col-span-5 p-5 bg-bgMain/25 flex flex-col justify-between gap-5 overflow-y-auto">
            <div className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-textCardSub">
                Export Options
              </h2>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <label className="flex items-center gap-2.5 cursor-pointer text-textMain">
                  <input
                    type="checkbox"
                    checked={includeMetadata}
                    onChange={(e) => setIncludeMetadata(e.target.checked)}
                    className="size-4 rounded border-borderMain cursor-pointer"
                  />
                  <span>Include author &amp; timestamps</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-textMain">
                  <input
                    type="checkbox"
                    checked={includePinnedBadge}
                    onChange={(e) => setIncludePinnedBadge(e.target.checked)}
                    className="size-4 rounded border-borderMain cursor-pointer"
                  />
                  <span>Show pinned indicators</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-textMain">
                  <input
                    type="checkbox"
                    checked={includeToc}
                    onChange={(e) => setIncludeToc(e.target.checked)}
                    className="size-4 rounded border-borderMain cursor-pointer"
                  />
                  <span>Include Table of Contents (HTML / DOCX)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer text-textMain">
                  <input
                    type="checkbox"
                    checked={printLight}
                    onChange={(e) => setPrintLight(e.target.checked)}
                    className="size-4 rounded border-borderMain cursor-pointer"
                  />
                  <span>Use clean light print theme (HTML)</span>
                </label>
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-borderMain">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(exportingFormat) || !canExport}
                    onClick={() => handleExport('md')}
                    className="flex-1 h-10 px-3.5 rounded-xl bg-bgCard border border-borderMain hover:border-brandAccent text-sm font-medium text-textMain inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <FileText className="size-4 text-brandAccent" aria-hidden="true" />
                    <span>{exportingFormat === 'md' ? 'Saving .md...' : 'Download .md'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(exportingFormat) || !canExport}
                    onClick={handleCopyMarkdown}
                    aria-label="Copy Markdown to clipboard"
                    title="Copy .md"
                    className="h-10 px-3 rounded-xl bg-bgCard border border-borderMain hover:border-brandAccent text-xs font-medium text-textMain inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    {copiedMd ? (
                      <Check className="size-4 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )}
                    <span>{copiedMd ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={Boolean(exportingFormat) || !canExport}
                  onClick={() => handleExport('html')}
                  className="w-full h-10 px-3.5 rounded-xl bg-bgCard border border-borderMain hover:border-brandAccent text-sm font-medium text-textMain inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <FileCode2 className="size-4 text-brandAccent" aria-hidden="true" />
                  <span>{exportingFormat === 'html' ? 'Building HTML...' : 'Download HTML'}</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(exportingFormat) || !canExport}
                  onClick={() => handleExport('docx')}
                  className="w-full h-10 px-3.5 rounded-xl bg-brandAccent text-brandFg text-sm font-medium inline-flex items-center justify-center gap-2 hover:brightness-110 transition-all disabled:opacity-50"
                >
                  <FileDown className="size-4" aria-hidden="true" />
                  <span>{exportingFormat === 'docx' ? 'Building DOCX...' : 'Download Docs (.docx)'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-borderMain bg-bgHeader flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={Boolean(exportingFormat)}
            onClick={onClose}
            className="h-8 px-4 rounded-lg bg-bgSubtle border border-borderMain text-xs font-medium text-textMain hover:brightness-95 transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
