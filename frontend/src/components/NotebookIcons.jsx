import { cn } from '../lib/cn';

export function NotebookCoverIcon({
  color = '#592721',
  className = 'size-10',
  isOpen = false,
}) {
  return (
    <svg
      className={cn('book-icon overflow-visible', className)}
      data-open={isOpen ? 'true' : 'false'}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      {/* Back cover base */}
      <rect x="13" y="9" width="40" height="47" rx="5" fill={color} fillOpacity="0.88" />

      {/* Warm paper page block peeking out on right & bottom */}
      <g className="book-pages">
        <rect x="17" y="10.5" width="35" height="44" rx="3" fill="#f7f4ec" />
        <line x1="49.5" y1="13" x2="49.5" y2="52" stroke="#dfd9cc" strokeWidth="1" />
        <line x1="47.5" y1="14" x2="47.5" y2="51" stroke="#ebe6db" strokeWidth="1" />
        <line x1="20" y1="53" x2="50" y2="53" stroke="#dfd9cc" strokeWidth="1" />
      </g>

      {/* Interactive front cover hinged along the spine */}
      <g className="book-cover">
        {/* Main cover board */}
        <rect x="11" y="8" width="39" height="47" rx="5" fill={color} />

        {/* Spine shadow & binding groove */}
        <rect x="11" y="8" width="8.5" height="47" rx="4" fill="#000000" fillOpacity="0.2" />
        <line x1="19" y1="8.5" x2="19" y2="54.5" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1" />
        <line x1="19.8" y1="8.5" x2="19.8" y2="54.5" stroke="#000000" strokeOpacity="0.16" strokeWidth="0.8" />

        {/* Subtle top edge highlight */}
        <line x1="21" y1="9" x2="47" y2="9" stroke="#ffffff" strokeOpacity="0.22" strokeWidth="1" />

        {/* Bookmark ribbon */}
        <path
          className="book-ribbon"
          d="M38 8V25L41.5 22L45 25V8H38Z"
          fill="#ffffff"
          fillOpacity="0.32"
        />

        {/* Editorial label plate */}
        <rect
          x="23.5"
          y="18"
          width="21"
          height="16"
          rx="2.5"
          fill="#ffffff"
          fillOpacity="0.16"
          stroke="#ffffff"
          strokeOpacity="0.24"
          strokeWidth="0.8"
        />
        <rect x="26.5" y="22" width="14" height="2.2" rx="1.1" fill="#ffffff" fillOpacity="0.85" />
        <rect x="26.5" y="26.5" width="10" height="2" rx="1" fill="#ffffff" fillOpacity="0.6" />
        <rect x="26.5" y="42" width="15" height="1.8" rx="0.9" fill="#ffffff" fillOpacity="0.35" />
      </g>
    </svg>
  );
}

export function SectionFolderIcon({ color = '#592721', className = 'size-10' }) {
  return (
    <svg className={cn('folder-icon overflow-visible', className)} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <path
        d="M10 17C10 14.79 11.79 13 14 13H26L31.5 19H50C52.21 19 54 20.79 54 23V48C54 50.21 52.21 52 50 52H14C11.79 52 10 50.21 10 48V17Z"
        fill={color}
        fillOpacity="0.82"
      />
      <rect className="folder-paper" x="14" y="21" width="36" height="27" rx="2.5" fill="var(--bg-card)" fillOpacity="0.95" />
      <g className="folder-front">
        <path
          d="M10 27C10 25.34 11.34 24 13 24H51C52.66 24 54 25.34 54 27V48C54 50.21 52.21 52 50 52H14C11.79 52 10 50.21 10 48V27Z"
          fill={color}
        />
        <rect x="22" y="33" width="14" height="3.5" rx="1.75" fill="#ffffff" fillOpacity="0.55" />
      </g>
    </svg>
  );
}

export function ThreadDocumentIcon({ color = '#592721', className = 'size-10' }) {
  return (
    <svg className={cn('thread-doc-icon overflow-visible', className)} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <g className="thread-doc-sheet">
        <rect
          x="14"
          y="9"
          width="36"
          height="46"
          rx="4"
          fill="var(--bg-card)"
          stroke={color}
          strokeWidth="3"
        />
        <path d="M50 9V21H38" stroke={color} strokeWidth="3" strokeLinejoin="round" />
        <path d="M38 9L50 21" stroke={color} strokeWidth="3" />
        <g className="thread-doc-lines">
          <rect x="22" y="27" width="20" height="3" rx="1.5" fill={color} fillOpacity="0.72" />
          <rect x="22" y="35" width="16" height="3" rx="1.5" fill={color} fillOpacity="0.5" />
          <rect x="22" y="43" width="12" height="3" rx="1.5" fill={color} fillOpacity="0.5" />
        </g>
      </g>
    </svg>
  );
}
