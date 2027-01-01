import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function ImageLightboxDialog({ src, alt, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (src && !dialog.open) {
      dialog.showModal();
    } else if (!src && dialog.open) {
      dialog.close();
    }
  }, [src]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onCloseEvent = () => {
      dialog.returnValue = '';
      onClose?.();
    };
    dialog.addEventListener('close', onCloseEvent);
    return () => dialog.removeEventListener('close', onCloseEvent);
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-label={alt || 'Image preview'}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          dialogRef.current.close();
        }
      }}
      className="max-w-[95dvw] max-h-[95dvh] p-0 bg-transparent"
    >
      {src ? (
        <div className="relative flex flex-col items-center justify-center p-2">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            aria-label="Close image preview"
            className="absolute top-3 right-3 z-10 size-9 rounded-full bg-black/75 text-white hover:bg-black flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
          <img
            src={src}
            alt={alt || 'Attachment preview'}
            className="max-w-[90dvw] max-h-[85dvh] object-contain rounded-xl shadow-2xl border border-white/15 bg-black/40"
          />
        </div>
      ) : null}
    </dialog>
  );
}
