import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { applyThemePreset, THEMES } from '../lib/themes';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [themeKey, setThemeKey] = useState(() => {
    try {
      const saved = localStorage.getItem('threadbook_theme') || 'classic';
      return saved in THEMES ? saved : 'classic';
    } catch {
      return 'classic';
    }
  });

  const [readingFont, setReadingFontState] = useState(() => {
    try {
      const saved = localStorage.getItem('threadbook_reading_font') || 'serif';
      return saved === 'sans' ? 'sans' : 'serif';
    } catch {
      return 'serif';
    }
  });

  const [animationsEnabled, setAnimationsEnabledState] = useState(() => {
    try {
      const saved = localStorage.getItem('threadbook_animations');
      return saved !== 'false';
    } catch {
      return true;
    }
  });

  const [isThemeDialogOpen, setIsThemeDialogOpen] = useState(false);

  useEffect(() => {
    applyThemePreset(themeKey);
  }, [themeKey]);

  useEffect(() => {
    document.documentElement.dataset.readingFont = readingFont;
    try {
      localStorage.setItem('threadbook_reading_font', readingFont);
    } catch {
      // ignore
    }
  }, [readingFont]);

  useEffect(() => {
    document.documentElement.dataset.animations = animationsEnabled ? 'on' : 'off';
    try {
      localStorage.setItem('threadbook_animations', animationsEnabled ? 'true' : 'false');
    } catch {
      // ignore
    }
  }, [animationsEnabled]);

  const setTheme = useCallback((nextKey) => {
    const applied = applyThemePreset(nextKey);
    setThemeKey(applied);
  }, []);

  const setReadingFont = useCallback((mode) => {
    setReadingFontState(mode === 'sans' ? 'sans' : 'serif');
  }, []);

  const setAnimationsEnabled = useCallback((enabled) => {
    setAnimationsEnabledState(Boolean(enabled));
  }, []);

  const toggleAnimations = useCallback(() => {
    setAnimationsEnabledState((prev) => !prev);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        themeKey,
        theme: THEMES[themeKey] || THEMES.classic,
        setTheme,
        readingFont,
        setReadingFont,
        animationsEnabled,
        setAnimationsEnabled,
        toggleAnimations,
        isThemeDialogOpen,
        openThemeDialog: () => setIsThemeDialogOpen(true),
        closeThemeDialog: () => setIsThemeDialogOpen(false),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
