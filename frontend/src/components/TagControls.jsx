import { useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';
import { cn } from '../lib/cn';

/**
 * Compact tag pills with optional click-to-filter, remove, and inline add.
 */
export function TagPills({
  tags = [],
  editable = false,
  onChange,
  onTagClick,
  activeTag = '',
  placeholder = 'Add tag',
  className,
}) {
  const [adding, setAdding] = useState(false);
  const [input, setInput] = useState('');

  const addTag = () => {
    const clean = input.trim().replace(/^#+/, '').toLowerCase().slice(0, 32);
    if (clean && !tags.includes(clean)) {
      onChange?.([...tags, clean]);
    }
    setInput('');
    setAdding(false);
  };

  const removeTag = (tag) => {
    onChange?.(tags.filter((t) => t !== tag));
  };

  return (
    <div className={cn('flex items-center gap-1.5 flex-wrap', className)}>
      {tags.map((tag) => {
        const isActive = activeTag && activeTag === tag;
        return (
          <span
            key={tag}
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition-colors',
              isActive
                ? 'bg-brandAccent text-brandFg border-brandAccent'
                : 'bg-bgSubtle/80 text-textMain border-borderMain'
            )}
          >
            {onTagClick ? (
              <button
                type="button"
                onClick={() => onTagClick(tag)}
                className="inline-flex items-center gap-0.5 hover:underline focus-visible:outline-none"
              >
                <Hash className="size-2.5 opacity-70" aria-hidden="true" />
                <span>{tag}</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-0.5">
                <Hash className="size-2.5 opacity-70" aria-hidden="true" />
                <span>{tag}</span>
              </span>
            )}
            {editable && (
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="p-0.5 rounded-full hover:bg-black/10 transition-colors"
              >
                <X className="size-2.5" aria-hidden="true" />
              </button>
            )}
          </span>
        );
      })}

      {editable &&
        (adding ? (
          <input
            type="text"
            autoFocus
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag();
              } else if (e.key === 'Escape') {
                setInput('');
                setAdding(false);
              }
            }}
            onBlur={addTag}
            placeholder={placeholder}
            maxLength={32}
            className="h-6 w-24 px-2 rounded-full border border-brandAccent bg-bgCard text-[11px] text-textMain focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full border border-dashed border-borderMain text-[11px] text-textCardSub hover:text-textMain hover:border-brandAccent transition-colors"
          >
            <Plus className="size-2.5" aria-hidden="true" />
            <span>{placeholder}</span>
          </button>
        ))}
    </div>
  );
}
