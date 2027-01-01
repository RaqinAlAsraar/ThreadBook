import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * Accessible native <dialog> modal with showModal(), light-dismiss (closedby="any" + pointer fallback),
 * returnValue reset on close, and scroll containment.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-md',
  lightDismiss = true,
  showCloseButton = true,
  className,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose?.();
    };

    const handleCancel = (e) => {
      if (!lightDismiss) {
        e.preventDefault();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onClose, lightDismiss]);

  // Fallback light-dismiss for browsers without native closedby="any" (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !lightDismiss) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e) && dialog.open) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [lightDismiss]);

  return (
    <dialog
      ref={dialogRef}
      closedby={lightDismiss ? 'any' : 'closerequest'}
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={description ? descId : undefined}
      className={cn('w-full', maxWidthClass)}
    >
      {open ? (
        <div
          className={cn(
            'bg-bgCard text-textMain border border-borderMain rounded-2xl shadow-2xl overflow-hidden animate-enter',
            className
          )}
        >
          {(title || showCloseButton) && (
            <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-borderMain">
              <div className="min-w-0">
                {title && (
                  <h1 id={titleId} className="text-lg font-semibold text-textHeaderTitle leading-tight">
                    {title}
                  </h1>
                )}
                {description && (
                  <p id={descId} className="text-xs text-textCardSub mt-1">
                    {description}
                  </p>
                )}
              </div>
              {showCloseButton && (
                <button
                  type="button"
                  onClick={() => dialogRef.current?.close()}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent shrink-0"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
          <div className="p-6">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}

/**
 * Accessible AlertDialog for destructive confirmations.
 * Keeps initial focus on the safe Cancel button.
 */
export function ConfirmAlertDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Delete',
  busy = false,
}) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      showCloseButton={false}
      lightDismiss={!busy}
    >
      <div className="text-center">
        <div className="size-12 rounded-full bg-red-500/10 border border-red-500/25 text-red-600 flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="size-5" aria-hidden="true" />
        </div>
        <h1 className="text-lg font-semibold text-textMain mb-1.5">{title}</h1>
        <p className="text-sm text-textCardSub mb-6">{message}</p>
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onClose}
            className="flex-1 h-9 px-4 rounded-xl border border-borderMain bg-bgSubtle text-textMain text-sm font-medium hover:brightness-95 transition-all disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-brandAccent"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="flex-1 h-9 px-4 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-red-500"
          >
            {busy ? 'Deleting...' : confirmLabel}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
