import { useEffect, useId, useState } from 'react';
import { ModalDialog } from './Dialog';

export function CodeInsertDialog({ open, onClose, onInsert }) {
  const [filename, setFilename] = useState('');
  const [code, setCode] = useState('');
  const fileId = useId();
  const codeId = useId();

  useEffect(() => {
    if (open) {
      setFilename('');
      setCode('');
    }
  }, [open]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onInsert({
      filename: filename.trim() || 'snippet.txt',
      code,
    });
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Insert Code Block"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={fileId} className="block text-xs font-medium text-textCardSub mb-1.5">
            Filename or Language
          </label>
          <input
            id={fileId}
            autoFocus
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            placeholder="e.g. exploit.py or script.sh"
            className="w-full h-9 px-3 rounded-xl border border-borderMain bg-bgMain text-sm text-textMain font-mono focus:bg-bgCard focus:outline-2 focus:outline-brandAccent"
          />
        </div>
        <div>
          <label htmlFor={codeId} className="block text-xs font-medium text-textCardSub mb-1.5">
            Code Content
          </label>
          <textarea
            id={codeId}
            rows={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Paste or type your code here..."
            className="w-full p-3 rounded-xl border border-borderMain bg-bgMain text-xs font-mono text-textMain resize-y focus:bg-bgCard focus:outline-2 focus:outline-brandAccent"
          />
        </div>
        <div className="flex justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-bgSubtle border border-borderMain text-sm font-medium text-textMain"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-xl bg-brandAccent text-brandFg text-sm font-medium hover:brightness-110"
          >
            Insert Block
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
