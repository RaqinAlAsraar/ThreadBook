import { useRef, useState } from 'react';
import { Check, Download, Keyboard, Sparkles, Upload } from 'lucide-react';
import { ModalDialog } from './Dialog';
import { useTheme } from '../context/ThemeContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';
import { api } from '../api/client';
import { THEMES } from '../lib/themes';
import { cn } from '../lib/cn';

const READING_FONTS = [
  {
    id: 'serif',
    name: 'Literata Serif',
    sample: 'Aa',
    caption: 'Calm book typography for long reading',
    previewClass: 'font-editorial',
  },
  {
    id: 'sans',
    name: 'Plus Jakarta Sans',
    sample: 'Aa',
    caption: 'Warm humanist sans for crisp notes',
    previewClass: 'font-sans',
  },
];

export function ThemeDialog() {
  const {
    themeKey,
    setTheme,
    readingFont,
    setReadingFont,
    animationsEnabled,
    toggleAnimations,
    isThemeDialogOpen,
    closeThemeDialog,
  } = useTheme();
  const { openGuides, refreshTree } = useWorkspace();
  const { showToast } = useToast();
  const backupInputRef = useRef(null);
  const [restoreMode, setRestoreMode] = useState('merge');
  const [restoring, setRestoring] = useState(false);

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoring(true);
    try {
      const res = await api.importBackup(file, restoreMode);
      const c = res.counts || {};
      refreshTree();
      showToast(
        `Restored ${c.notebooks || 0} notebooks, ${c.threads || 0} threads, and ${c.blocks || 0} blocks.`,
        'success'
      );
      closeThemeDialog();
    } catch (err) {
      showToast(err.message || 'Could not restore backup.', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <ModalDialog
      open={isThemeDialogOpen}
      onClose={closeThemeDialog}
      title="Settings"
      description="Customize color theme, reading typography, animations, and guides."
      maxWidthClass="max-w-md"
    >
      <div className="space-y-5 max-h-[65dvh] overflow-y-auto pr-1">
        {/* Interface Animations */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2">
            Motion &amp; Animations
          </span>
          <button
            type="button"
            onClick={toggleAnimations}
            aria-pressed={!animationsEnabled}
            className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-borderMain bg-bgMain/40 hover:bg-bgSubtle/60 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={cn(
                  'size-8 rounded-lg flex items-center justify-center shrink-0 border',
                  animationsEnabled
                    ? 'bg-brandAccent/10 border-brandAccent/30 text-brandAccent'
                    : 'bg-bgSubtle border-borderMain text-textCardSub'
                )}
              >
                <Sparkles className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-textMain">
                  Disable Animations
                </div>
                <div className="text-xs text-textCardSub">
                  {animationsEnabled
                    ? 'Smooth transitions and card motion are on'
                    : 'Reduced motion mode active — instant transitions'}
                </div>
              </div>
            </div>
            <span
              className={cn(
                'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors',
                !animationsEnabled
                  ? 'bg-brandAccent border-brandAccent'
                  : 'bg-bgSubtle border-borderMain'
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  'inline-block size-4 rounded-full transition-transform',
                  !animationsEnabled
                    ? 'translate-x-5.5 bg-brandFg'
                    : 'translate-x-1 bg-textCardSub'
                )}
              />
            </span>
          </button>
        </div>

        {/* Reading Typography */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2">
            Reading Typography
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            {READING_FONTS.map((font) => {
              const active = readingFont === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => setReadingFont(font.id)}
                  aria-pressed={active}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                    active
                      ? 'border-brandAccent bg-bgSubtle'
                      : 'border-borderMain hover:bg-bgSubtle/60'
                  )}
                >
                  <div className={cn('text-xl font-semibold text-textHeaderTitle leading-none mb-1.5', font.previewClass)}>
                    {font.sample}
                  </div>
                  <div className="text-xs font-semibold text-textMain">{font.name}</div>
                  <div className="text-[11px] text-textCardSub mt-0.5 leading-snug">
                    {font.caption}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Color Theme */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2">
            Color Theme
          </span>
          <div className="grid grid-cols-1 gap-2">
            {Object.entries(THEMES).map(([key, preset]) => {
              const active = key === themeKey;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={cn(
                    'flex items-center gap-3.5 p-2.5 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                    active
                      ? 'border-brandAccent bg-bgSubtle'
                      : 'border-borderMain hover:bg-bgSubtle/60'
                  )}
                >
                  <div
                    className="size-8 rounded-lg border border-black/15 flex overflow-hidden shrink-0"
                    aria-hidden="true"
                  >
                    <div className="w-1/2 h-full" style={{ backgroundColor: preset.vars['--bg-main'] }} />
                    <div className="w-1/2 h-full" style={{ backgroundColor: preset.vars['--brand'] }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-textMain">{preset.name}</div>
                    <div className="text-xs text-textCardSub truncate">{preset.description}</div>
                  </div>
                  {active && (
                    <span className="size-5 rounded-full bg-brandAccent text-brandFg flex items-center justify-center shrink-0">
                      <Check className="size-3" aria-hidden="true" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Guides */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2">
            Reference &amp; Shortcuts
          </span>
          <button
            type="button"
            onClick={() => {
              closeThemeDialog();
              openGuides();
            }}
            className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-borderMain bg-bgMain/40 hover:bg-bgSubtle/60 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Keyboard className="size-4 text-brandAccent shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold text-textMain">
                Ctrl &amp; Markdown Guide
              </span>
            </div>
            <kbd className="px-1.5 py-0.5 rounded bg-bgCard border border-borderMain font-mono text-[10px] text-textCardSub shrink-0">
              Ctrl /
            </kbd>
          </button>
        </div>

        {/* Workspace Backup & Restore */}
        <div>
          <span className="block text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2">
            Workspace Backup
          </span>
          <div className="p-3 rounded-xl border border-borderMain bg-bgMain/40 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/api/backup/export"
                download
                className="flex-1 h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition-all"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Export Backup (.zip)</span>
              </a>
              <button
                type="button"
                disabled={restoring}
                onClick={() => backupInputRef.current?.click()}
                className="flex-1 h-8 px-3 rounded-lg bg-bgCard border border-borderMain text-textMain text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-bgSubtle transition-colors disabled:opacity-50"
              >
                <Upload className="size-3.5 text-brandAccent" aria-hidden="true" />
                <span>{restoring ? 'Restoring...' : 'Restore Backup'}</span>
              </button>
              <input
                ref={backupInputRef}
                type="file"
                accept=".zip,.json,application/zip,application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-textCardSub">
              <span>Restore mode:</span>
              <div className="inline-flex rounded-lg border border-borderMain bg-bgCard p-0.5">
                <button
                  type="button"
                  onClick={() => setRestoreMode('merge')}
                  className={cn(
                    'px-2 py-0.5 rounded-md transition-colors',
                    restoreMode === 'merge' ? 'bg-bgSubtle text-textMain font-semibold' : 'text-textCardSub'
                  )}
                >
                  Merge
                </button>
                <button
                  type="button"
                  onClick={() => setRestoreMode('replace')}
                  className={cn(
                    'px-2 py-0.5 rounded-md transition-colors',
                    restoreMode === 'replace' ? 'bg-red-600/15 text-red-600 font-semibold' : 'text-textCardSub'
                  )}
                >
                  Replace All
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          autoFocus
          onClick={closeThemeDialog}
          className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain hover:brightness-95 transition-all focus-visible:outline-2 focus-visible:outline-brandAccent"
        >
          Done
        </button>
      </div>
    </ModalDialog>
  );
}
