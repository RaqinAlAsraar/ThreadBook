import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useTheme } from './ThemeContext';

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const { openThemeDialog } = useTheme();
  const [tree, setTree] = useState([]);
  const [starredCount, setStarredCount] = useState(0);
  const [trashCount, setTrashCount] = useState(0);
  const [treeLoading, setTreeLoading] = useState(true);
  const [config, setConfig] = useState({ github_link: 'https://github.com/RaqinAlAsraar', max_pinned_blocks: 5 });
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isGuidesOpen, setIsGuidesOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('threadbook_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const refreshTree = useCallback(async () => {
    try {
      const data = await api.getTree();
      setTree(data.notebooks || []);
      setStarredCount(data.starred_count || 0);
      setTrashCount(data.trash_count || 0);
    } catch {
      // Non-fatal if background tree fails; page view handles its own errors
    } finally {
      setTreeLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTree();
    api.getConfig().then(setConfig).catch(() => {});
  }, [refreshTree]);

  const toggleSidebarCollapsed = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('threadbook_sidebar_collapsed', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();

      if (key === 'k' && !e.shiftKey) {
        e.preventDefault();
        setIsSearchOpen((open) => !open);
      } else if (e.key === '\\' && !e.shiftKey) {
        e.preventDefault();
        toggleSidebarCollapsed();
      } else if (e.key === '/' && !e.shiftKey) {
        e.preventDefault();
        setIsGuidesOpen((open) => !open);
      } else if (key === 'h' && e.shiftKey) {
        e.preventDefault();
        openThemeDialog();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebarCollapsed, openThemeDialog]);

  return (
    <WorkspaceContext.Provider
      value={{
        tree,
        starredCount,
        trashCount,
        treeLoading,
        refreshTree,
        config,
        isSearchOpen,
        openSearch: () => setIsSearchOpen(true),
        closeSearch: () => setIsSearchOpen(false),
        isGuidesOpen,
        openGuides: () => setIsGuidesOpen(true),
        closeGuides: () => setIsGuidesOpen(false),
        isMobileSidebarOpen,
        openMobileSidebar: () => setIsMobileSidebarOpen(true),
        closeMobileSidebar: () => setIsMobileSidebarOpen(false),
        isSidebarCollapsed,
        toggleSidebarCollapsed,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
