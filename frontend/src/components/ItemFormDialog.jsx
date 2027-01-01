import { useEffect, useId, useState } from 'react';
import { ModalDialog } from './Dialog';

export function ItemFormDialog({
  open,
  onClose,
  onSave,
  itemType = 'section',
  initialName = '',
  isEditing = false,
  busy = false,
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const inputId = useId();
  const errorId = useId();

  useEffect(() => {
    if (open) {
      setName(initialName || '');
      setError('');
    }
  }, [open, initialName]);

  const label = itemType === 'section' ? 'Section' : 'Thread';

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(`Please enter a ${label.toLowerCase()} name.`);
      return;
    }
    setError('');
    await onSave(trimmed);
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={`${isEditing ? 'Rename' : 'New'} ${label}`}
      maxWidthClass="max-w-md"
      lightDismiss={!busy}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-textMain mb-1.5">
            {label} Name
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
            placeholder={itemType === 'section' ? 'e.g. Recon & Enumeration' : 'e.g. SSRF Findings'}
            className="w-full h-10 px-3.5 rounded-xl border border-borderMain bg-bgMain text-textMain text-sm focus:bg-bgCard focus:outline-2 focus:outline-brandAccent transition-colors"
          />
          {error && (
            <p id={errorId} className="text-xs text-red-600 mt-1.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5">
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
            {busy ? 'Saving...' : isEditing ? 'Save Changes' : `Create ${label}`}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
