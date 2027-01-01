import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ConfirmAlertDialog } from '../components/Dialog';
import { api } from '../api/client';
import { useWorkspace } from '../context/WorkspaceContext';
import { useToast } from '../context/ToastContext';

export function TrashPage() {
  const { refreshTree } = useWorkspace();
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [emptyConfirmOpen, setEmptyConfirmOpen] = useState(false);

  const loadTrash = useCallback(async () => {
    try {
      const data = await api.getTrash();
      setItems(data.items || []);
    } catch (err) {
      showToast(err.message || 'Could not load trash.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const handleRestore = async (item) => {
    const key = `${item.type}-${item.id}`;
    setBusyKey(key);
    try {
      await api.restoreTrash(item.type, item.id);
      setItems((prev) => prev.filter((i) => !(i.type === item.type && i.id === item.id)));
      refreshTree();
      showToast(`Restored "${item.title}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Could not restore item.', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handlePurge = async (item) => {
    const key = `${item.type}-${item.id}`;
    setBusyKey(key);
    try {
      await api.purgeTrash(item.type, item.id);
      setItems((prev) => prev.filter((i) => !(i.type === item.type && i.id === item.id)));
      refreshTree();
      showToast('Permanently deleted.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not delete item.', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const handleEmptyTrash = async () => {
    setBusyKey('empty');
    try {
      await api.emptyTrash();
      setItems([]);
      setEmptyConfirmOpen(false);
      refreshTree();
      showToast('Trash emptied.', 'success');
    } catch (err) {
      showToast(err.message || 'Could not empty trash.', 'error');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <AppShell
      breadcrumbs={[{ label: 'Trash' }]}
      headerActions={
        items.length > 0 && (
          <button
            type="button"
            onClick={() => setEmptyConfirmOpen(true)}
            className="h-8 px-3 rounded-lg bg-red-600/10 border border-red-600/30 text-red-600 hover:bg-red-600/20 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            <span>Empty Trash</span>
          </button>
        )
      }
    >
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="pb-5 mb-6 border-b border-borderMain">
          <div className="flex items-center gap-2.5">
            <span className="size-9 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 flex items-center justify-center shrink-0">
              <Trash2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-textHeaderTitle">
                Trash
              </h1>
              <p className="text-xs sm:text-sm text-textCardSub mt-0.5">
                Restore deleted notebooks, sections, threads, or blocks, or remove them permanently.
              </p>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 rounded-2xl bg-bgCard border border-borderMain animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-borderMain bg-bgCard/70 py-14 px-6 text-center">
            <p className="text-base font-semibold text-textHeaderTitle">Trash is empty</p>
            <p className="text-sm text-textCardSub mt-1">
              Deleted items appear here so you can restore them anytime.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item, idx) => {
              const key = `${item.type}-${item.id}`;
              const isBusy = busyKey === key;
              const deletedStr = item.deleted_at
                ? new Date(item.deleted_at).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <li
                  key={key}
                  style={{ '--stagger': idx }}
                  className="tb-card animate-stagger bg-bgCard border border-borderMain rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color || '#592721' }}
                        aria-hidden="true"
                      />
                      <span className="px-2 py-0.5 rounded-md bg-bgSubtle border border-borderMain text-[10px] font-semibold uppercase tracking-wide text-textMain">
                        {item.type}
                      </span>
                      <span className="text-xs text-textCardSub truncate">{item.subtitle}</span>
                      {deletedStr && (
                        <span className="text-[11px] text-textCardSub/80 ml-auto sm:ml-0">
                          Deleted {deletedStr}
                        </span>
                      )}
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-textMain truncate">
                      {item.title}
                    </h2>
                    {item.snippet && (
                      <p className="text-xs text-textCardSub line-clamp-1 mt-0.5">{item.snippet}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRestore(item)}
                      className="h-8 px-3 rounded-lg bg-brandAccent text-brandFg text-xs font-medium inline-flex items-center gap-1.5 hover:brightness-110 transition-all disabled:opacity-50"
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handlePurge(item)}
                      className="h-8 px-3 rounded-lg border border-red-500/30 text-red-600 hover:bg-red-500/10 text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      Delete Forever
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </main>

      <ConfirmAlertDialog
        open={emptyConfirmOpen}
        onClose={() => setEmptyConfirmOpen(false)}
        onConfirm={handleEmptyTrash}
        title="Empty Trash?"
        message="This will permanently delete all items in Trash and their uploaded images. This cannot be undone."
        confirmLabel="Empty Trash"
        busy={busyKey === 'empty'}
      />
    </AppShell>
  );
}
