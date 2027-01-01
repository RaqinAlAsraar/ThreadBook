import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  ChevronRight,
  ExternalLink,
  Folder,
  FileText,
  Home,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Search,
  Settings,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { useTheme } from '../context/ThemeContext';
import { sortWithPinned } from '../lib/usePersistentSort';
import { cn } from '../lib/cn';

function readSortPref(key, fallback = 'newest') {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function SidebarContent({ onNavigate }) {
  const { tree, starredCount, trashCount, treeLoading, openSearch, config } = useWorkspace();
  const { openThemeDialog, theme } = useTheme();
  const location = useLocation();
  const [expandedNotebooks, setExpandedNotebooks] = useState({});
  const [expandedSections, setExpandedSections] = useState({});
  const [nbSort, setNbSort] = useState(() => readSortPref('threadbook_sort_notebooks', 'newest'));
  const [itemSort, setItemSort] = useState(() => readSortPref('threadbook_sort_items', 'newest'));

  useEffect(() => {
    const onSortChange = (e) => {
      const { key, value } = e.detail || {};
      if (key === 'threadbook_sort_notebooks') setNbSort(value);
      if (key === 'threadbook_sort_items') setItemSort(value);
    };
    window.addEventListener('threadbook:sortchange', onSortChange);
    return () => window.removeEventListener('threadbook:sortchange', onSortChange);
  }, []);

  const sortedTree = useMemo(() => {
    return sortWithPinned(tree, nbSort, 'name').map((nb) => ({
      ...nb,
      sections: sortWithPinned(nb.sections || [], itemSort, 'name').map((sec) => ({
        ...sec,
        threads: sortWithPinned(sec.threads || [], itemSort, 'name'),
      })),
      threads: sortWithPinned(nb.threads || [], itemSort, 'name'),
    }));
  }, [tree, nbSort, itemSort]);

  // Auto-expand notebook/section matching current URL
  useEffect(() => {
    const matchNb = location.pathname.match(/^\/notebook\/(\d+)/);
    const matchSec = location.pathname.match(/^\/section\/(\d+)/);
    const matchTh = location.pathname.match(/^\/thread\/(\d+)/);

    if (matchNb) {
      setExpandedNotebooks((prev) => ({ ...prev, [matchNb[1]]: true }));
    } else if (matchSec) {
      const secId = Number(matchSec[1]);
      for (const nb of tree) {
        if (nb.sections.some((s) => s.id === secId)) {
          setExpandedNotebooks((prev) => ({ ...prev, [nb.id]: true }));
          setExpandedSections((prev) => ({ ...prev, [secId]: true }));
        }
      }
    } else if (matchTh) {
      const thId = Number(matchTh[1]);
      for (const nb of tree) {
        if (nb.threads.some((t) => t.id === thId)) {
          setExpandedNotebooks((prev) => ({ ...prev, [nb.id]: true }));
        }
        for (const sec of nb.sections) {
          if (sec.threads.some((t) => t.id === thId)) {
            setExpandedNotebooks((prev) => ({ ...prev, [nb.id]: true }));
            setExpandedSections((prev) => ({ ...prev, [sec.id]: true }));
          }
        }
      }
    }
  }, [location.pathname, tree]);

  const toggleNotebook = (id) => {
    setExpandedNotebooks((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleSection = (id) => {
    setExpandedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="flex flex-col h-full bg-bgHeader border-r border-borderMain">
      {/* Brand header */}
      <div className="px-4 py-3.5 border-b border-borderMain flex items-center justify-between gap-2">
        <Link
          to="/"
          onClick={onNavigate}
          className="flex items-center gap-2.5 min-w-0 group focus-visible:outline-2 focus-visible:outline-brandAccent rounded-lg"
        >
          <span className="size-8 rounded-lg bg-brandAccent text-brandFg flex items-center justify-center shrink-0 shadow-xs">
            <BookOpen className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="font-editorial font-bold text-base text-textHeaderTitle leading-none truncate">
              ThreadBook
            </div>
            <div className="text-[11px] text-textCardSub mt-0.5 truncate">Digital Notebooks</div>
          </div>
        </Link>
      </div>

      {/* Quick Search button */}
      <div className="p-3 border-b border-borderMain">
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            openSearch();
          }}
          className="w-full h-9 px-3 rounded-xl bg-bgMain border border-borderMain hover:border-brandAccent flex items-center justify-between gap-2 text-xs text-textCardSub transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Global search...</span>
          </span>
          <kbd className="px-1.5 py-0.5 rounded bg-bgCard border border-borderMain font-mono text-[10px] shrink-0">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Tree Navigation */}
      <nav aria-label="Workspace notebooks" className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        <Link
          to="/"
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
            location.pathname === '/'
              ? 'bg-bgSubtle text-textHeaderTitle font-semibold'
              : 'text-textMain hover:bg-bgSubtle/60'
          )}
        >
          <Home className="size-3.5 shrink-0 text-brandAccent" aria-hidden="true" />
          <span className="truncate">All Notebooks</span>
          <span className="ml-auto text-[11px] tabular-nums text-textCardSub">{tree.length}</span>
        </Link>

        <Link
          to="/starred"
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
            location.pathname === '/starred'
              ? 'bg-bgSubtle text-textHeaderTitle font-semibold'
              : 'text-textMain hover:bg-bgSubtle/60'
          )}
        >
          <Star className="size-3.5 shrink-0 text-amber-500 fill-amber-500/80" aria-hidden="true" />
          <span className="truncate">Star Book</span>
          <span className="ml-auto text-[11px] tabular-nums text-textCardSub">{starredCount}</span>
        </Link>

        <Link
          to="/trash"
          onClick={onNavigate}
          className={cn(
            'flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
            location.pathname === '/trash'
              ? 'bg-bgSubtle text-textHeaderTitle font-semibold'
              : 'text-textMain hover:bg-bgSubtle/60'
          )}
        >
          <Trash2 className="size-3.5 shrink-0 text-textCardSub" aria-hidden="true" />
          <span className="truncate">Trash</span>
          {trashCount > 0 && (
            <span className="ml-auto text-[11px] tabular-nums text-textCardSub">{trashCount}</span>
          )}
        </Link>

        <div className="pt-2 pb-1 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-textCardSub">
          Workspace Tree
        </div>

        {treeLoading ? (
          <div className="px-3 py-4 text-xs text-textCardSub">Loading tree...</div>
        ) : sortedTree.length === 0 ? (
          <div className="px-3 py-4 text-xs text-textCardSub">No notebooks yet.</div>
        ) : (
          <ul className="space-y-0.5">
            {sortedTree.map((nb) => {
              const isNbExpanded = Boolean(expandedNotebooks[nb.id]);
              const isNbActive = location.pathname === `/notebook/${nb.id}`;
              const hasChildren = nb.sections.length > 0 || nb.threads.length > 0;

              return (
                <li key={nb.id}>
                  <div
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs transition-colors',
                      isNbActive ? 'bg-bgSubtle font-semibold text-textHeaderTitle' : 'hover:bg-bgSubtle/60 text-textMain'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleNotebook(nb.id)}
                      disabled={!hasChildren}
                      aria-label={isNbExpanded ? `Collapse ${nb.name}` : `Expand ${nb.name}`}
                      aria-expanded={hasChildren ? isNbExpanded : undefined}
                      className="p-1 rounded hover:bg-bgMain text-textCardSub disabled:opacity-30 shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
                    >
                      <ChevronRight
                        className={cn('size-3 transition-transform duration-200', isNbExpanded && 'rotate-90')}
                        aria-hidden="true"
                      />
                    </button>
                    <Link
                      to={`/notebook/${nb.id}`}
                      onClick={onNavigate}
                      className="flex items-center gap-2 flex-1 min-w-0 py-1 pr-1.5 focus-visible:outline-2 focus-visible:outline-brandAccent rounded"
                    >
                      <span
                        className="size-2.5 rounded-full shrink-0 border border-black/15"
                        style={{ backgroundColor: nb.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{nb.name}</span>
                      {nb.is_pinned && (
                        <Pin className="size-2.5 text-brandAccent ml-auto shrink-0" aria-hidden="true" />
                      )}
                    </Link>
                  </div>

                  {isNbExpanded && hasChildren && (
                    <ul className="ml-4 pl-2 border-l border-borderMain space-y-0.5 my-0.5 animate-tree">
                      {nb.sections.map((sec) => {
                        const isSecExpanded = Boolean(expandedSections[sec.id]);
                        const isSecActive = location.pathname === `/section/${sec.id}`;
                        return (
                          <li key={`sec-${sec.id}`}>
                            <div
                              className={cn(
                                'flex items-center gap-1 rounded-lg px-1 py-1 text-xs transition-colors',
                                isSecActive ? 'bg-bgSubtle font-semibold text-textHeaderTitle' : 'hover:bg-bgSubtle/60 text-textMain'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => toggleSection(sec.id)}
                                disabled={sec.threads.length === 0}
                                aria-label={isSecExpanded ? `Collapse ${sec.name}` : `Expand ${sec.name}`}
                                aria-expanded={sec.threads.length > 0 ? isSecExpanded : undefined}
                                className="p-0.5 rounded hover:bg-bgMain text-textCardSub disabled:opacity-30 shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
                              >
                                <ChevronRight
                                  className={cn('size-3 transition-transform duration-200', isSecExpanded && 'rotate-90')}
                                  aria-hidden="true"
                                />
                              </button>
                              <Link
                                to={`/section/${sec.id}`}
                                onClick={onNavigate}
                                className="flex items-center gap-1.5 flex-1 min-w-0 py-0.5 pr-1 focus-visible:outline-2 focus-visible:outline-brandAccent rounded"
                              >
                                <Folder className="size-3 text-textCardSub shrink-0" aria-hidden="true" />
                                <span className="truncate">{sec.name}</span>
                              </Link>
                            </div>

                            {isSecExpanded && sec.threads.length > 0 && (
                              <ul className="ml-4 pl-2 border-l border-borderMain space-y-0.5 my-0.5 animate-tree">
                                {sec.threads.map((th) => (
                                  <li key={`th-${th.id}`}>
                                    <Link
                                      to={`/thread/${th.id}`}
                                      onClick={onNavigate}
                                      className={cn(
                                        'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                                        location.pathname === `/thread/${th.id}`
                                          ? 'bg-bgSubtle font-semibold text-brandAccent'
                                          : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle/60'
                                      )}
                                    >
                                      <FileText className="size-3 shrink-0" aria-hidden="true" />
                                      <span className="truncate">{th.name}</span>
                                    </Link>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </li>
                        );
                      })}

                      {nb.threads.map((th) => (
                        <li key={`th-${th.id}`}>
                          <Link
                            to={`/thread/${th.id}`}
                            onClick={onNavigate}
                            className={cn(
                              'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent',
                              location.pathname === `/thread/${th.id}`
                                ? 'bg-bgSubtle font-semibold text-brandAccent'
                                : 'text-textCardSub hover:text-textMain hover:bg-bgSubtle/60'
                            )}
                          >
                            <FileText className="size-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{th.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      {/* Bottom utilities */}
      <div className="p-3 border-t border-borderMain space-y-2 bg-bgHeader">
        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            openThemeDialog();
          }}
          className="w-full h-8 px-2.5 rounded-lg border border-borderMain bg-bgCard hover:bg-bgSubtle flex items-center justify-between gap-2 text-xs text-textMain transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Settings className="size-3.5 text-brandAccent shrink-0" aria-hidden="true" />
            <span className="truncate font-medium">Settings</span>
          </span>
          <span className="text-[10px] text-textCardSub truncate max-w-20">
            {theme.name}
          </span>
        </button>

        <div className="flex items-center justify-end px-1 text-[11px] text-textCardSub">
          <a
            href={config.github_link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-brandAccent hover:underline focus-visible:outline-2 focus-visible:outline-brandAccent rounded"
          >
            <span>@RaqinAlAsraar</span>
            <ExternalLink className="size-2.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </div>
  );
}

export function AppShell({ breadcrumbs = [], headerActions = null, children }) {
  const {
    isMobileSidebarOpen,
    openMobileSidebar,
    closeMobileSidebar,
    isSidebarCollapsed,
    toggleSidebarCollapsed,
    openSearch,
  } = useWorkspace();
  const { openThemeDialog } = useTheme();

  return (
    <div className="min-h-dvh flex bg-bgMain text-textMain">
      {/* Desktop persistent collapsible sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          'hidden lg:block shrink-0 sticky top-0 h-dvh transition-[width] duration-150 overflow-hidden z-20',
          isSidebarCollapsed ? 'w-0 border-r-0' : 'w-64'
        )}
      >
        {!isSidebarCollapsed && <SidebarContent />}
      </aside>

      {/* Mobile slide-over sidebar */}
      {isMobileSidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={closeMobileSidebar}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-dvh z-50 shadow-2xl animate-enter">
            <button
              type="button"
              onClick={closeMobileSidebar}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-bgSubtle text-textMain hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brandAccent"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
            <SidebarContent onNavigate={closeMobileSidebar} />
          </div>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* Top Navigation & Breadcrumb Header */}
        <header className="sticky top-0 z-30 bg-bgHeader/95 backdrop-blur-sm border-b border-borderMain px-3 sm:px-6 min-h-14 py-1.5 flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={openMobileSidebar}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent shrink-0"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              aria-label={isSidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
              title={isSidebarCollapsed ? 'Show sidebar' : 'Hide sidebar'}
              className="hidden lg:inline-flex p-2 -ml-1.5 rounded-lg text-textCardSub hover:text-textMain hover:bg-bgSubtle transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent shrink-0"
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-xs font-mono">
              <Link
                to="/"
                className="text-textCardSub hover:text-brandAccent px-1.5 py-1 rounded hover:bg-bgSubtle transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-brandAccent"
              >
                ~/home
              </Link>
              {breadcrumbs.map((crumb, idx) => {
                const isLast = idx === breadcrumbs.length - 1;
                return (
                  <div key={`${crumb.label}-${idx}`} className="flex items-center gap-1.5 min-w-0">
                    <span className="text-textCardSub/60 shrink-0" aria-hidden="true">
                      /
                    </span>
                    {crumb.to && !isLast ? (
                      <Link
                        to={crumb.to}
                        className="text-textCardSub hover:text-brandAccent px-1.5 py-1 rounded hover:bg-bgSubtle transition-colors truncate max-w-[140px] sm:max-w-[200px] focus-visible:outline-2 focus-visible:outline-brandAccent"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span
                        className={cn(
                          'px-1.5 py-1 truncate max-w-[160px] sm:max-w-[260px]',
                          isLast ? 'font-semibold text-textMain' : 'text-textCardSub'
                        )}
                      >
                        {crumb.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              onClick={openSearch}
              aria-label="Global search"
              title="Global search (Ctrl+K)"
              className="lg:hidden p-2 rounded-lg border border-borderMain bg-bgCard text-textCardSub hover:text-textMain transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
            >
              <Search className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={openThemeDialog}
              aria-label="Settings"
              title="Settings"
              className="lg:hidden p-2 rounded-lg border border-borderMain bg-bgCard text-textCardSub hover:text-textMain transition-colors focus-visible:outline-2 focus-visible:outline-brandAccent"
            >
              <Settings className="size-4" aria-hidden="true" />
            </button>
            {headerActions}
          </div>
        </header>

        {/* Page Body */}
        <div className="flex-1 flex flex-col min-w-0 animate-page">{children}</div>
      </div>
    </div>
  );
}
