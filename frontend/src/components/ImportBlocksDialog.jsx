import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { FileText, FileUp, Pin, X } from 'lucide-react';
import { ModalDialog } from './Dialog';
import { parseMarkdownFileToBlocks } from '../lib/markdown';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { cn } from '../lib/cn';

export function ImportBlocksDialog({ open, onClose, threadId, onImported }) {
  const [files, setFiles] = useState([]);
  const [splitMode, setSplitMode] = useState('auto');
  const [defaultAuthor, setDefaultAuthor] = useState('');
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef(null);
  const authorId = useId();
  const { showToast } = useToast();

  useEffect(() => {
    if (!open) {
      setFiles([]);
      setSplitMode('auto');
      setDefaultAuthor('');
      setSelectedIndices([]);
      setError('');
      setImporting(false);
      setDragging(false);
    }
  }, [open]);

  const parsedBlocks = useMemo(() => {
    if (files.length === 0) return [];
    return files.flatMap((file) =>
      parseMarkdownFileToBlocks(file.rawText, file.name, splitMode).map((block) => ({
        ...block,
        sourceFile: file.name,
      }))
    );
  }, [files, splitMode]);

  useEffect(() => {
    setSelectedIndices(parsedBlocks.map((_, idx) => idx));
  }, [parsedBlocks]);

  const loadMarkdownFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const nonMdNames = [];
    const emptyNames = [];
    const loaded = [];

    for (const file of incoming) {
      if (!file.name.toLowerCase().endsWith('.md')) {
        nonMdNames.push(file.name);
        continue;
      }
      try {
        const text = await file.text();
        if (!text.trim()) {
          emptyNames.push(file.name);
          continue;
        }
        loaded.push({
          id: `${file.name}-${file.size}-${file.lastModified}`,
          name: file.name,
          rawText: text,
        });
      } catch {
        emptyNames.push(file.name);
      }
    }

    if (loaded.length > 0) {
      setFiles((prev) => {
        const byName = new Map(prev.map((f) => [f.name, f]));
        for (const f of loaded) byName.set(f.name, f);
        return Array.from(byName.values());
      });
    }

    const warnings = [];
    if (nonMdNames.length > 0) {
      warnings.push(
        `Only .md (Markdown) files can be imported (skipped: ${nonMdNames.join(', ')}).`
      );
    }
    if (emptyNames.length > 0) {
      warnings.push(`Skipped empty or unreadable .md file(s): ${emptyNames.join(', ')}.`);
    }
    setError(warnings.join(' '));
  };

  const removeFile = (name) => {
    setFiles((prev) => prev.filter((f) => f.name !== name));
  };

  const toggleIndex = (idx) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleImport = async () => {
    const authorOverride = defaultAuthor.trim();
    const chosen = parsedBlocks
      .filter((_, idx) => selectedIndices.includes(idx))
      .map(({ sourceFile: _sourceFile, ...b }) => ({
        ...b,
        author:
          authorOverride && (!b.author || b.author === 'Anonymous')
            ? authorOverride
            : b.author || 'Anonymous',
      }));

    if (chosen.length === 0) {
      setError('Select at least one block to import.');
      return;
    }

    setImporting(true);
    setError('');
    try {
      const res = await api.importBlocks(threadId, chosen);
      const added = res.blocks || [];
      onImported?.(added);
      const sourceLabel =
        files.length === 1 ? files[0].name : `${files.length} .md files`;
      showToast(
        `Imported ${added.length} ${added.length === 1 ? 'block' : 'blocks'} from ${sourceLabel}.`,
        'success'
      );
      onClose();
    } catch (err) {
      setError(err.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Import Blocks from .md"
      description="Select or drop one or more Markdown (.md) files to import blocks into this thread."
      maxWidthClass="max-w-2xl"
      lightDismiss={!importing}
    >
      <div className="space-y-4">
        {/* .md File Picker / Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer?.files?.length) {
              loadMarkdownFiles(e.dataTransfer.files);
            }
          }}
          className={cn(
            'rounded-2xl border-2 border-dashed p-5 text-center transition-colors',
            dragging
              ? 'border-brandAccent bg-bgSubtle/70'
              : 'border-borderMain bg-bgMain/35 hover:border-brandAccent/70'
          )}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,text/markdown"
            onChange={(e) => {
              if (e.target.files?.length) {
                loadMarkdownFiles(e.target.files);
              }
              e.target.value = '';
            }}
            className="hidden"
          />
          <FileUp className="size-7 text-brandAccent mx-auto mb-2" aria-hidden="true" />
          {files.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {files.map((file) => (
                  <span
                    key={file.id}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-bgCard border border-borderMain text-xs font-medium text-textMain"
                  >
                    <FileText className="size-3.5 text-brandAccent shrink-0" aria-hidden="true" />
                    <span className="max-w-44 truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(file.name)}
                      aria-label={`Remove ${file.name}`}
                      className="p-0.5 rounded hover:bg-bgSubtle text-textCardSub hover:text-textMain transition-colors"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-brandAccent hover:underline"
                >
                  Add more .md files
                </button>
                {files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setFiles([]);
                      setError('');
                    }}
                    className="text-xs font-medium text-textCardSub hover:text-textMain hover:underline"
                  >
                    Clear all
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-textMain font-medium">
                Drop <span className="font-mono">.md</span> files here, or choose from disk
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => fileInputRef.current?.click()}
                className="h-8 px-4 rounded-xl bg-brandAccent text-brandFg text-xs font-medium hover:brightness-110 transition-all"
              >
                Select .md Files
              </button>
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}

        {/* Split Mode & Default Author */}
        {files.length > 0 && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-medium text-textCardSub mb-1.5">
                  Block Splitting
                </span>
                <div className="inline-flex w-full p-1 rounded-xl bg-bgMain border border-borderMain">
                  {[
                    { id: 'auto', label: 'Dividers (---)' },
                    { id: 'headings', label: 'Headings' },
                    { id: 'single', label: '1 Block' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSplitMode(m.id)}
                      className={cn(
                        'flex-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors',
                        splitMode === m.id
                          ? 'bg-bgCard text-textMain shadow-2xs font-semibold'
                          : 'text-textCardSub hover:text-textMain'
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor={authorId} className="block text-xs font-medium text-textCardSub mb-1.5">
                  Default Author (optional)
                </label>
                <input
                  id={authorId}
                  maxLength={100}
                  value={defaultAuthor}
                  onChange={(e) => setDefaultAuthor(e.target.value)}
                  placeholder="Anonymous"
                  className="w-full h-9 px-3 rounded-xl border border-borderMain bg-bgMain text-xs text-textMain focus:bg-bgCard focus:outline-2 focus:outline-brandAccent"
                />
              </div>
            </div>

            {/* Preview Parsed Blocks */}
            <div>
              <div className="flex items-center justify-between text-xs text-textCardSub mb-2">
                <span>Preview Blocks</span>
                <div className="flex items-center gap-3">
                  {parsedBlocks.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedIndices(
                          selectedIndices.length === parsedBlocks.length
                            ? []
                            : parsedBlocks.map((_, idx) => idx)
                        )
                      }
                      className="text-brandAccent hover:underline font-medium"
                    >
                      {selectedIndices.length === parsedBlocks.length
                        ? 'Deselect all'
                        : 'Select all'}
                    </button>
                  )}
                  <span className="tabular-nums">
                    {selectedIndices.length} / {parsedBlocks.length} selected
                  </span>
                </div>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {parsedBlocks.map((b, idx) => {
                  const checked = selectedIndices.includes(idx);
                  return (
                    <label
                      key={`${b.sourceFile}-${b.title}-${idx}`}
                      className={cn(
                        'flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-colors',
                        checked
                          ? 'border-brandAccent/60 bg-bgSubtle/50'
                          : 'border-borderMain bg-bgMain/35'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIndex(idx)}
                        className="mt-0.5 size-4 rounded border-borderMain cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-textMain">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {b.is_pinned && (
                              <Pin className="size-3 text-brandAccent shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{b.title}</span>
                          </div>
                          {files.length > 1 && (
                            <span className="text-[10px] font-normal text-textCardSub bg-bgMain px-1.5 py-0.5 rounded border border-borderMain shrink-0 max-w-32 truncate">
                              {b.sourceFile}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-textCardSub line-clamp-1 mt-0.5">
                          {b.content}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-borderMain">
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain hover:brightness-95 transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || selectedIndices.length === 0}
            onClick={handleImport}
            className="h-9 px-5 rounded-xl bg-brandAccent text-brandFg text-sm font-medium hover:brightness-110 transition-all disabled:opacity-50"
          >
            {importing
              ? 'Importing...'
              : `Import ${selectedIndices.length || ''} ${selectedIndices.length === 1 ? 'Block' : 'Blocks'}`}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
