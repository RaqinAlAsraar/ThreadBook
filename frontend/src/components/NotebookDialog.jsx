import { useEffect, useId, useState } from 'react';
import { ModalDialog } from './Dialog';
import { NOTEBOOK_COLORS } from '../lib/themes';
import { cn } from '../lib/cn';

export function NotebookDialog({ open, onClose, onSave, initialNotebook = null, busy = false }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(NOTEBOOK_COLORS[0].hex);
  const [error, setError] = useState('');
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    if (open) {
      setName(initialNotebook?.name || '');
      setColor(initialNotebook?.color || NOTEBOOK_COLORS[0].hex);
      setError('');
    }
  }, [open, initialNotebook]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a notebook name.');
      return;
    }
    setError('');
    await onSave({ name: trimmed, color });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={initialNotebook ? 'Edit Notebook' : 'New Notebook'}
      description="Notebooks organize your sections and standalone threads."
      maxWidthClass="max-w-md"
      lightDismiss={!busy}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-textMain mb-1.5">
            Notebook Name
          </label>
          <input
            id={inputId}
            autoFocus
            maxLength={100}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError('');
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            placeholder="e.g. System Design Notes"
            className="w-full h-10 px-3.5 rounded-xl border border-borderMain bg-bgMain text-textMain text-sm focus:bg-bgCard focus:outline-2 focus:outline-brandAccent transition-colors"
          />
          {error && (
            <p id={errorId} className="text-xs text-red-600 mt-1.5">
              {error}
            </p>
          )}
        </div>

        <div>
          <span className="block text-sm font-medium text-textMain mb-2.5">Cover Color</span>
          <div className="flex flex-wrap gap-2.5">
            {NOTEBOOK_COLORS.map((c) => {
              const selected = color.toLowerCase() === c.hex.toLowerCase();
              return (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={`Select ${c.label} cover color`}
                  aria-pressed={selected}
                  className={cn(
                    'size-8 rounded-full border border-black/15 transition-transform focus-visible:outline-2 focus-visible:outline-brandAccent',
                    selected && 'ring-2 ring-offset-2 ring-brandAccent scale-110'
                  )}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain hover:brightness-95 transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-9 px-5 rounded-xl bg-brandAccent text-brandFg text-sm font-medium hover:brightness-110 transition-all disabled:opacity-60"
          >
            {busy ? 'Saving...' : initialNotebook ? 'Save Changes' : 'Create Notebook'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
