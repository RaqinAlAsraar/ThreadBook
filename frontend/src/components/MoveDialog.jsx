import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowRightLeft, Copy } from 'lucide-react';
import { ModalDialog } from './Dialog';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { cn } from '../lib/cn';

/**
 * Modal to move a thread to another notebook/section, or move/copy a block to another thread.
 * target = { type: 'thread' | 'block', item, currentNotebookId?, currentSectionId?, currentThreadId? }
 */
export function MoveDialog({ open, onClose, target, onMoved }) {
  const { tree, refreshTree } = useWorkspace();
  const { showToast } = useToast();
  const nbSelectId = useId();
  const secSelectId = useId();
  const thSelectId = useId();

  const [notebookId, setNotebookId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [threadId, setThreadId] = useState('');
  const [mode, setMode] = useState('move');
  const [busy, setBusy] = useState(false);

  const isBlock = target?.type === 'block';

  useEffect(() => {
    if (!open || !target) return;
    const defaultNb =
      target.currentNotebookId ||
      target.item?.notebook_id ||
      tree[0]?.id ||
      '';
    setNotebookId(String(defaultNb));
    setSectionId(
      target.currentSectionId != null
        ? String(target.currentSectionId)
        : target.item?.section_id != null
          ? String(target.item.section_id)
          : ''
    );
    setThreadId(
      target.currentThreadId != null
        ? String(target.currentThreadId)
        : target.item?.thread_id != null
          ? String(target.item.thread_id)
          : ''
    );
    setMode('move');
  }, [open, target, tree]);

  const selectedNotebook = useMemo(
    () => tree.find((nb) => String(nb.id) === String(notebookId)) || null,
    [tree, notebookId]
  );

  const availableThreads = useMemo(() => {
    if (!selectedNotebook) return [];
    const list = [];
    for (const th of selectedNotebook.threads || []) {
      list.push({ id: th.id, label: th.name });
    }
    for (const sec of selectedNotebook.sections || []) {
      for (const th of sec.threads || []) {
        list.push({ id: th.id, label: `${sec.name} / ${th.name}` });
      }
    }
    return list;
  }, [selectedNotebook]);

  useEffect(() => {
    if (!isBlock) return;
    if (availableThreads.length > 0 && !availableThreads.some((t) => String(t.id) === String(threadId))) {
      setThreadId(String(availableThreads[0].id));
    } else if (availableThreads.length === 0) {
      setThreadId('');
    }
  }, [isBlock, availableThreads, threadId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!target?.item) return;
    setBusy(true);
    try {
      if (target.type === 'thread') {
        const res = await api.moveThread(target.item.id, {
          notebook_id: Number(notebookId),
          section_id: sectionId ? Number(sectionId) : null,
        });
        refreshTree();
        showToast(`Moved "${target.item.name}".`, 'success');
        onMoved?.({ type: 'thread', mode: 'move', thread: res.thread });
        onClose();
      } else {
        const res = await api.moveBlock(target.item.id, {
          target_thread_id: Number(threadId),
          mode,
        });
        refreshTree();
        const extra = res.unpinned_due_to_limit ? ' (unpinned: target thread already has 5 pinned)' : '';
        showToast(
          mode === 'copy'
            ? `Copied block to target thread${extra}.`
            : `Moved block to target thread${extra}.`,
          'success'
        );
        onMoved?.({
          type: 'block',
          mode,
          block: res.block,
          targetThreadId: Number(threadId),
        });
        onClose();
      }
    } catch (err) {
      showToast(err.message || 'Could not complete move.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isBlock ? 'Move or Copy Block' : 'Move Thread'}
      description={
        isBlock
          ? `Choose a destination thread for "${target?.item?.title || 'this block'}".`
          : `Choose a destination notebook or section for "${target?.item?.name || 'this thread'}".`
      }
      maxWidthClass="max-w-md"
      lightDismiss={!busy}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isBlock && (
          <div className="inline-flex w-full p-1 rounded-xl bg-bgMain border border-borderMain">
            <button
              type="button"
              onClick={() => setMode('move')}
              className={cn(
                'flex-1 py-1.5 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
                mode === 'move' ? 'bg-bgCard text-textMain shadow-2xs font-semibold' : 'text-textCardSub'
              )}
            >
              <ArrowRightLeft className="size-3.5" aria-hidden="true" />
              <span>Move</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('copy')}
              className={cn(
                'flex-1 py-1.5 px-3 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors',
                mode === 'copy' ? 'bg-bgCard text-textMain shadow-2xs font-semibold' : 'text-textCardSub'
              )}
            >
              <Copy className="size-3.5" aria-hidden="true" />
              <span>Copy</span>
            </button>
          </div>
        )}

        <div>
          <label htmlFor={nbSelectId} className="block text-xs font-medium text-textCardSub mb-1.5">
            Notebook
          </label>
          <select
            id={nbSelectId}
            value={notebookId}
            onChange={(e) => {
              setNotebookId(e.target.value);
              setSectionId('');
            }}
            className="w-full h-10 px-3 rounded-xl border border-borderMain bg-bgMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
          >
            {tree.map((nb) => (
              <option key={nb.id} value={nb.id}>
                {nb.name}
              </option>
            ))}
          </select>
        </div>

        {!isBlock ? (
          <div>
            <label htmlFor={secSelectId} className="block text-xs font-medium text-textCardSub mb-1.5">
              Section (optional)
            </label>
            <select
              id={secSelectId}
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-borderMain bg-bgMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
            >
              <option value="">Top-level (no section)</option>
              {(selectedNotebook?.sections || []).map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label htmlFor={thSelectId} className="block text-xs font-medium text-textCardSub mb-1.5">
              Target Thread
            </label>
            {availableThreads.length === 0 ? (
              <p className="text-xs text-textCardSub p-3 rounded-xl border border-borderMain bg-bgMain/50">
                No threads in this notebook yet. Choose another notebook.
              </p>
            ) : (
              <select
                id={thSelectId}
                value={threadId}
                onChange={(e) => setThreadId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-borderMain bg-bgMain text-sm text-textMain focus:outline-2 focus:outline-brandAccent"
              >
                {availableThreads.map((th) => (
                  <option key={th.id} value={th.id}>
                    {th.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain hover:brightness-95"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || (isBlock && !threadId) || (!isBlock && !notebookId)}
            className="h-9 px-5 rounded-xl bg-brandAccent text-brandFg text-sm font-medium hover:brightness-110 disabled:opacity-50"
          >
            {busy ? 'Saving...' : isBlock ? (mode === 'copy' ? 'Copy Block' : 'Move Block') : 'Move Thread'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
