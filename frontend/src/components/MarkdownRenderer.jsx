import { Fragment, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, Copy, Download, ExternalLink, FileText } from 'lucide-react';
import { isSafeImageUrl, isSafeUrl, parseInlineTokens, parseMarkdownBlocks } from '../lib/markdown';
import { parseElementPayload } from '../lib/dynamicElements';
import { DynamicElementCard } from './DynamicElementCard';
import { useWorkspace } from '../context/WorkspaceContext';
import { cn } from '../lib/cn';

function CodeBlockCard({ filename, code }) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const cardRef = useRef(null);

  const lineCount = useMemo(() => {
    if (!code) return 1;
    let count = 1;
    for (let i = 0; i < code.length; i++) {
      if (code.charCodeAt(i) === 10) count++;
    }
    return count;
  }, [code]);

  const isLong = lineCount > 24;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename || 'snippet.txt';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div ref={cardRef} className="my-3 rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100 shadow-xs max-w-full min-w-0">
      <div
        className={cn(
          'flex items-center justify-between gap-2 px-3.5 py-2 bg-zinc-900 border-b border-zinc-800 rounded-t-xl',
          expanded && 'sticky top-14 z-10'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-xs text-zinc-200 truncate">{filename}</span>
          <span className="text-[10px] font-mono text-zinc-400 tabular-nums shrink-0">
            {lineCount.toLocaleString()} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isLong && (
            <button
              type="button"
              onClick={() => {
                const next = !expanded;
                setExpanded(next);
                if (!next && cardRef.current) {
                  const rect = cardRef.current.getBoundingClientRect();
                  if (rect.top < 72) {
                    requestAnimationFrame(() => {
                      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                    });
                  }
                }
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
            >
              {expanded ? (
                <>
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Collapse</span>
                </>
              ) : (
                <>
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Expand</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-400" aria-hidden="true" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            aria-label={`Download ${filename}`}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Download</span>
          </button>
        </div>
      </div>
      <pre
        className={cn(
          'p-3.5 text-xs sm:text-[13px] font-mono leading-relaxed text-zinc-100 m-0 max-w-full rounded-b-xl',
          isLong && !expanded
            ? 'overflow-auto max-h-[440px]'
            : 'overflow-x-auto overflow-y-visible'
        )}
      >
        <code className="block min-w-0">{code}</code>
      </pre>
    </div>
  );
}

function RenderTokens({ tokens, onOpenImage }) {
  const { tree } = useWorkspace();

  const resolveThreadId = (label, explicitId) => {
    if (explicitId) return explicitId;
    const needle = (label || '').trim().toLowerCase();
    for (const nb of tree || []) {
      for (const th of nb.threads || []) {
        if ((th.name || '').trim().toLowerCase() === needle) return th.id;
      }
      for (const sec of nb.sections || []) {
        for (const th of sec.threads || []) {
          if ((th.name || '').trim().toLowerCase() === needle) return th.id;
        }
      }
    }
    return null;
  };

  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'text') {
          return <Fragment key={idx}>{tok.value}</Fragment>;
        }
        if (tok.type === 'code') {
          return (
            <code
              key={idx}
              className="px-1.5 py-0.5 mx-0.5 rounded bg-bgSubtle border border-borderMain font-mono text-[0.85em] text-brandAccent break-words"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-textMain">
              <RenderTokens tokens={tok.children} onOpenImage={onOpenImage} />
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={idx} className="italic">
              <RenderTokens tokens={tok.children} onOpenImage={onOpenImage} />
            </em>
          );
        }
        if (tok.type === 'bolditalic') {
          return (
            <strong key={idx} className="font-semibold text-textMain">
              <em className="italic">
                <RenderTokens tokens={tok.children} onOpenImage={onOpenImage} />
              </em>
            </strong>
          );
        }
        if (tok.type === 'strike') {
          return (
            <del key={idx} className="line-through text-textCardSub">
              <RenderTokens tokens={tok.children} onOpenImage={onOpenImage} />
            </del>
          );
        }
        if (tok.type === 'wikilink') {
          const targetId = resolveThreadId(tok.label, tok.threadId);
          if (targetId) {
            return (
              <Link
                key={idx}
                to={`/thread/${targetId}`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md bg-bgSubtle border border-borderMain text-brandAccent font-medium text-[0.9em] hover:border-brandAccent transition-colors no-underline align-baseline"
              >
                <FileText className="size-3 shrink-0" aria-hidden="true" />
                <span>{tok.label}</span>
              </Link>
            );
          }
          return (
            <span
              key={idx}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md bg-bgMain border border-dashed border-borderMain text-textCardSub text-[0.9em]"
            >
              <FileText className="size-3 shrink-0 opacity-60" aria-hidden="true" />
              <span>{tok.label}</span>
            </span>
          );
        }
        if (tok.type === 'link') {
          if (!isSafeUrl(tok.href)) {
            return <Fragment key={idx}>{tok.label}</Fragment>;
          }
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-brandAccent underline underline-offset-2 hover:opacity-80 break-all focus-visible:outline-2 focus-visible:outline-brandAccent rounded-xs"
            >
              <span>{tok.label}</span>
              <ExternalLink className="size-3 shrink-0 inline" aria-hidden="true" />
            </a>
          );
        }
        if (tok.type === 'image') {
          if (!isSafeImageUrl(tok.src)) {
            return <Fragment key={idx}>{tok.alt}</Fragment>;
          }
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenImage?.(tok.src, tok.alt)}
              className="block my-2.5 rounded-xl overflow-hidden border border-borderMain hover:border-brandAccent transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent max-w-full text-left"
              title="View image fullscreen"
            >
              <img
                src={tok.src}
                alt={tok.alt}
                loading="lazy"
                className="max-w-full max-h-[420px] object-contain block bg-bgSubtle"
              />
            </button>
          );
        }
        return null;
      })}
    </>
  );
}

function InlineContent({ text, onOpenImage }) {
  return <RenderTokens tokens={parseInlineTokens(text)} onOpenImage={onOpenImage} />;
}

function MultilineText({ text, onOpenImage }) {
  const lines = text.split('\n');
  return lines.map((line, i) => (
    <Fragment key={i}>
      <InlineContent text={line} onOpenImage={onOpenImage} />
      {i < lines.length - 1 ? <br /> : null}
    </Fragment>
  ));
}

function ListBlock({ items, ordered, isTaskList, start = 1, interactiveTasks, onToggleTask, onOpenImage }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag
      start={ordered && start !== 1 ? start : undefined}
      className={cn(
        'space-y-1.5 py-0.5',
        isTaskList ? 'list-none pl-0' : ordered ? 'list-decimal pl-5' : 'list-disc pl-5'
      )}
    >
      {items.map((item, idx) => {
        const hasChildren = item.children && item.children.length > 0;
        const childOrdered = hasChildren && item.children[0].kind === 'ordered';
        const childTask = hasChildren && item.children[0].kind === 'task';

        if (item.kind === 'task') {
          return (
            <li key={`task-${item.taskIndex}`} className="space-y-1">
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={item.checked}
                  disabled={!interactiveTasks}
                  onChange={(e) => onToggleTask?.(item.taskIndex, e.target.checked)}
                  aria-label={item.text}
                  className="mt-1 size-4 rounded border-borderMain cursor-pointer disabled:cursor-default shrink-0"
                />
                <span className={cn('leading-snug', item.checked && 'line-through text-textCardSub')}>
                  <InlineContent text={item.text} onOpenImage={onOpenImage} />
                </span>
              </div>
              {hasChildren && (
                <div className="pl-6">
                  <ListBlock
                    items={item.children}
                    ordered={childOrdered}
                    isTaskList={childTask}
                    start={item.children[0].order || 1}
                    interactiveTasks={interactiveTasks}
                    onToggleTask={onToggleTask}
                    onOpenImage={onOpenImage}
                  />
                </div>
              )}
            </li>
          );
        }

        return (
          <li key={idx} className="space-y-1">
            <div>
              <InlineContent text={item.text} onOpenImage={onOpenImage} />
            </div>
            {hasChildren && (
              <ListBlock
                items={item.children}
                ordered={childOrdered}
                isTaskList={childTask}
                start={item.children[0].order || 1}
                interactiveTasks={interactiveTasks}
                onToggleTask={onToggleTask}
                onOpenImage={onOpenImage}
              />
            )}
          </li>
        );
      })}
    </Tag>
  );
}

const HEADING_CLASSES = {
  1: 'font-editorial text-xl font-bold pt-2 text-textHeaderTitle border-b border-borderMain/70 pb-1',
  2: 'font-editorial text-lg font-bold pt-1.5 text-textHeaderTitle',
  3: 'text-base font-bold pt-1 text-textHeaderTitle',
  4: 'text-sm font-bold pt-1 text-textHeaderTitle',
  5: 'text-xs font-bold uppercase tracking-wide pt-1 text-textCardSub',
  6: 'text-xs font-semibold pt-1 text-textCardSub',
};

const ALIGN_CLASS = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

function RenderNodes({ nodes, interactiveTasks, onToggleTask, onOpenImage, threadBlocks, onUpdateElement }) {
  return nodes.map((node, idx) => {
    if (node.type === 'codeblock') {
      if (node.filename === 'tb-element') {
        const elData = parseElementPayload(node.code);
        if (elData) {
          return (
            <DynamicElementCard
              key={idx}
              data={elData}
              threadBlocks={threadBlocks}
              onUpdateElement={onUpdateElement}
            />
          );
        }
      }
      return <CodeBlockCard key={idx} filename={node.filename} code={node.code} />;
    }
    if (node.type === 'heading') {
      const Tag = `h${Math.min(6, Math.max(1, node.level))}`;
      return (
        <Tag key={idx} className={HEADING_CLASSES[node.level] || HEADING_CLASSES[3]}>
          <InlineContent text={node.text} onOpenImage={onOpenImage} />
        </Tag>
      );
    }
    if (node.type === 'hr') {
      return <hr key={idx} className="my-4 border-borderMain" />;
    }
    if (node.type === 'table') {
      return (
        <div key={idx} className="my-3 overflow-x-auto rounded-xl border border-borderMain">
          <table className="w-full border-collapse text-xs sm:text-sm font-sans">
            <thead className="bg-bgSubtle border-b border-borderMain">
              <tr>
                {node.headers.map((header, hi) => (
                  <th
                    key={hi}
                    scope="col"
                    className={cn(
                      'px-3 py-2 font-semibold text-textHeaderTitle',
                      ALIGN_CLASS[node.alignments[hi]] || 'text-left'
                    )}
                  >
                    <InlineContent text={header} onOpenImage={onOpenImage} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-borderMain/70 bg-bgCard">
              {node.rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-bgMain/40">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={cn(
                        'px-3 py-2 text-textMain',
                        ALIGN_CLASS[node.alignments[ci]] || 'text-left'
                      )}
                    >
                      <InlineContent text={cell} onOpenImage={onOpenImage} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    if (node.type === 'list') {
      return (
        <ListBlock
          key={idx}
          items={node.items}
          ordered={node.ordered}
          isTaskList={node.isTaskList}
          start={node.start}
          interactiveTasks={interactiveTasks}
          onToggleTask={onToggleTask}
          onOpenImage={onOpenImage}
        />
      );
    }
    if (node.type === 'blockquote') {
      return (
        <blockquote
          key={idx}
          className="pl-3.5 pr-3 py-2 border-l-2 border-brandAccent bg-bgSubtle/60 rounded-r-lg text-textCardSub space-y-2"
        >
          <RenderNodes
            nodes={node.children}
            interactiveTasks={interactiveTasks}
            onToggleTask={onToggleTask}
            onOpenImage={onOpenImage}
          />
        </blockquote>
      );
    }
    return (
      <p key={idx}>
        <MultilineText text={node.text} onOpenImage={onOpenImage} />
      </p>
    );
  });
}

export function MarkdownRenderer({
  content,
  onToggleTask,
  onOpenImage,
  interactiveTasks = true,
  threadBlocks = [],
  onUpdateElement,
}) {
  const nodes = parseMarkdownBlocks(content);
  if (nodes.length === 0) {
    return <p className="text-sm text-textCardSub italic">Empty block.</p>;
  }

  return (
    <div className="reading-prose space-y-2.5 text-textMain break-words min-w-0 max-w-full">
      <RenderNodes
        nodes={nodes}
        interactiveTasks={interactiveTasks}
        onToggleTask={onToggleTask}
        onOpenImage={onOpenImage}
        threadBlocks={threadBlocks}
        onUpdateElement={onUpdateElement}
      />
    </div>
  );
}
