import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ThemeDialog } from './components/ThemeDialog';
import { GlobalSearchDialog } from './components/GlobalSearchDialog';
import { GuidesDialog } from './components/GuidesDialog';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useWorkspace, WorkspaceProvider } from './context/WorkspaceContext';
import { HomePage } from './pages/HomePage';
import { NotebookPage } from './pages/NotebookPage';
import { SectionPage } from './pages/SectionPage';
import { ThreadPage } from './pages/ThreadPage';
import { StarredPage } from './pages/StarredPage';
import { TrashPage } from './pages/TrashPage';

function WorkspaceModals() {
  const { isGuidesOpen, closeGuides } = useWorkspace();
  return (
    <>
      <ThemeDialog />
      <GlobalSearchDialog />
      <GuidesDialog open={isGuidesOpen} onClose={closeGuides} />
    </>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <WorkspaceProvider>
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/starred" element={<StarredPage />} />
                <Route path="/trash" element={<TrashPage />} />
                <Route path="/notebook/:nbId" element={<NotebookPage />} />
                <Route path="/section/:secId" element={<SectionPage />} />
                <Route path="/thread/:thId" element={<ThreadPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              <WorkspaceModals />
            </ErrorBoundary>
          </WorkspaceProvider>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
