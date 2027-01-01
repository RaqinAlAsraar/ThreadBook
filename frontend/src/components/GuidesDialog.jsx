import { useState } from 'react';
import { BookOpenText, Check, Copy, Keyboard } from 'lucide-react';
import { ModalDialog } from './Dialog';
import { MarkdownRenderer } from './MarkdownRenderer';
import { cn } from '../lib/cn';

const SHORTCUT_GROUPS = [
  {
    group: 'Workspace & Navigation',
    items: [
      { keys: ['Ctrl', 'K'], description: 'Open global search across notebooks, sections, threads & blocks' },
      { keys: ['Ctrl', '\\'], description: 'Collapse or expand the left workspace sidebar' },
      { keys: ['Ctrl', '/'], description: 'Open Ctrl & Markdown Guide' },
      { keys: ['Ctrl', 'Shift', 'H'], description: 'Open Appearance & Typography settings' },
      { keys: ['Esc'], description: 'Close active dialog or exit fullscreen Writer Pad' },
    ],
  },
  {
    group: 'Thread & Writer Pad',
    items: [
      { keys: ['Ctrl', 'Enter'], description: 'Save changes or add block to the thread' },
      { keys: ['Ctrl', 'Shift', 'F'], description: 'Toggle Writer Pad fullscreen focus mode' },
      { keys: ['Ctrl', 'Shift', 'P'], description: 'Cycle Write / Split / Preview view mode' },
      { keys: ['Ctrl', 'Shift', 'E'], description: 'Open Export dialog (.md / HTML / DOCX)' },
    ],
  },
  {
    group: 'Markdown Formatting (in Editor)',
    items: [
      { keys: ['Ctrl', 'B'], description: 'Bold (**text**)' },
      { keys: ['Ctrl', 'I'], description: 'Italic (*text*)' },
      { keys: ['Ctrl', '`'], description: 'Inline code (`code`)' },
      { keys: ['Ctrl', 'Shift', 'X'], description: 'Strikethrough (~~text~~)' },
      { keys: ['Ctrl', 'Shift', 'L'], description: 'Insert link ([text](url))' },
      { keys: ['Ctrl', 'Shift', 'K'], description: 'Insert task checkbox (- [ ] )' },
      { keys: ['Ctrl', 'Shift', 'Q'], description: 'Insert blockquote (> )' },
      { keys: ['Ctrl', 'Shift', 'C'], description: 'Insert fenced code block' },
      { keys: ['Enter'], description: 'Auto-continue bullet, numbered, or task lists' },
      { keys: ['Tab'], description: 'Accept word suggestion or indent list item' },
    ],
  },
];

const MARKDOWN_EXAMPLES = [
  {
    title: 'Headings (H1 – H6)',
    md: `# Heading 1\n## Heading 2\n### Heading 3\n#### Heading 4\n##### Heading 5\n###### Heading 6`,
  },
  {
    title: 'Text Emphasis & Escapes',
    md: `**Bold** or __Bold__\n*Italic* or _Italic_\n***Bold & Italic***\n~~Strikethrough~~\nEscaped: \\*literal\\*`,
  },
  {
    title: 'Lists, Nesting & Checklists',
    md: `- Bullet item\n  - Nested bullet\n1. First step\n2. Second step\n- [ ] Pending task\n- [x] Completed task`,
  },
  {
    title: 'Blockquotes & Dividers',
    md: `> Calm thoughts live here.\n>\n> > Nested note inside quote.\n\n---`,
  },
  {
    title: 'Links, Autolinks & Images',
    md: `[ThreadBook](https://example.com)\n<https://example.com>\n![Alt text](/static/uploads/example.png)`,
  },
  {
    title: 'Inline & Fenced Code',
    md: `Use \`inline_code\` or \`\`nested \`backticks\` \`\`.\n\n\`\`\`python\ndef greet(name):\n    return f"Hello {name}"\n\`\`\``,
  },
  {
    title: 'Tables (.md GFM)',
    md: `| Feature | Alignment | Status |\n| :--- | :---: | ---: |\n| Notes | Center | Ready |\n| Tables | Right | Active |`,
  },
];

function KeyCap({ label }) {
  return (
    <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 rounded-md bg-bgMain border border-borderMain font-mono text-[11px] font-semibold text-textMain shadow-2xs">
      {label}
    </kbd>
  );
}

export function GuidesDialog({ open, onClose }) {
  const [tab, setTab] = useState('ctrl');
  const [copiedIdx, setCopiedIdx] = useState(null);

  const handleCopySnippet = async (md, idx) => {
    try {
      await navigator.clipboard.writeText(md);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Ctrl & Markdown Guides"
      description="Keyboard shortcuts and standard .md formatting supported across ThreadBook."
      maxWidthClass="max-w-3xl"
      className="p-0"
    >
      <div className="-m-6 flex flex-col max-h-[78dvh]">
        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Guide sections"
          className="flex items-center gap-2 px-6 pt-3 border-b border-borderMain bg-bgHeader shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'ctrl'}
            onClick={() => setTab('ctrl')}
            className={cn(
              'inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
              tab === 'ctrl'
                ? 'border-brandAccent text-textHeaderTitle font-semibold'
                : 'border-transparent text-textCardSub hover:text-textMain'
            )}
          >
            <Keyboard className="size-4" aria-hidden="true" />
            <span>Ctrl Shortcuts</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'markdown'}
            onClick={() => setTab('markdown')}
            className={cn(
              'inline-flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium border-b-2 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
              tab === 'markdown'
                ? 'border-brandAccent text-textHeaderTitle font-semibold'
                : 'border-transparent text-textCardSub hover:text-textMain'
            )}
          >
            <BookOpenText className="size-4" aria-hidden="true" />
            <span>Markdown (.md) Guide</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {tab === 'ctrl' ? (
            <div className="space-y-6">
              {SHORTCUT_GROUPS.map((section) => (
                <section key={section.group}>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-textCardSub mb-2.5">
                    {section.group}
                  </h2>
                  <div className="rounded-xl border border-borderMain divide-y divide-borderMain/70 overflow-hidden bg-bgCard">
                    {section.items.map((item) => (
                      <div
                        key={item.description}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5"
                      >
                        <span className="text-sm text-textMain">{item.description}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k, ki) => (
                            <span key={`${k}-${ki}`} className="inline-flex items-center gap-1">
                              <KeyCap label={k} />
                              {ki < item.keys.length - 1 && (
                                <span className="text-[10px] text-textCardSub">+</span>
                              )}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {MARKDOWN_EXAMPLES.map((ex, idx) => (
                <div
                  key={ex.title}
                  className="rounded-xl border border-borderMain overflow-hidden bg-bgCard"
                >
                  <div className="flex items-center justify-between gap-2 px-4 py-2 bg-bgSubtle border-b border-borderMain">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-textHeaderTitle">
                      {ex.title}
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleCopySnippet(ex.md, idx)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-textCardSub hover:text-textMain hover:bg-bgCard transition-colors"
                    >
                      {copiedIdx === idx ? (
                        <>
                          <Check className="size-3 text-emerald-600" aria-hidden="true" />
                          <span className="text-emerald-600">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" aria-hidden="true" />
                          <span>Copy .md</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-borderMain">
                    <pre className="p-3.5 text-xs font-mono text-textMain bg-bgMain/40 overflow-x-auto m-0 leading-relaxed whitespace-pre-wrap">
                      <code>{ex.md}</code>
                    </pre>
                    <div className="p-3.5 bg-bgCard overflow-x-auto">
                      <MarkdownRenderer content={ex.md} interactiveTasks={false} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-borderMain bg-bgHeader flex justify-end shrink-0">
          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain hover:brightness-95 transition-all focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            Close
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
