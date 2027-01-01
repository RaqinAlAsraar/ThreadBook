export const THEMES = {
  classic: {
    name: 'Classic',
    description: 'Cool archival slate & deep espresso',
    scheme: 'light',
    vars: {
      '--bg-main': '#e4e7ec',
      '--bg-card': '#ffffff',
      '--bg-subtle': '#d7dce4',
      '--bg-header': '#f8f9fb',
      '--bg-path': '#2f2928',
      '--text-header-title': '#431c17',
      '--text-header-sub': '#4b5563',
      '--text-main': '#13161b',
      '--text-card-sub': '#4b5563',
      '--brand': '#592721',
      '--brand-fg': '#ffffff',
      '--border-main': '#cbd2dc',
    },
  },
  library: {
    name: 'Library',
    description: 'Old brownish book pages, walnut ink & crimson bookmark',
    scheme: 'light',
    vars: {
      '--bg-main': '#c8a182',
      '--bg-card': '#D5B194',
      '--bg-subtle': '#bd9677',
      '--bg-header': '#cca789',
      '--bg-path': '#484037',
      '--text-header-title': '#763837',
      '--text-header-sub': '#484037',
      '--text-main': '#2f2821',
      '--text-card-sub': '#484037',
      '--brand': '#A43C3F',
      '--brand-fg': '#f7ece3',
      '--border-main': '#8E715A',
    },
  },
  zen: {
    name: 'Zen Garden',
    description: 'Misty botanical sage & deep moss green',
    scheme: 'light',
    vars: {
      '--bg-main': '#dce6dc',
      '--bg-card': '#f2f6f1',
      '--bg-subtle': '#cbd9cb',
      '--bg-header': '#e6eee5',
      '--bg-path': '#233b29',
      '--text-header-title': '#1a3824',
      '--text-header-sub': '#486350',
      '--text-main': '#16261b',
      '--text-card-sub': '#486350',
      '--brand': '#2a5c3a',
      '--brand-fg': '#f4f9f5',
      '--border-main': '#b8cbb8',
    },
  },
  crimson: {
    name: 'Crimson Sand',
    description: 'Rose sandstone & deep burgundy wine',
    scheme: 'light',
    vars: {
      '--bg-main': '#ebd8d5',
      '--bg-card': '#faf2f0',
      '--bg-subtle': '#dfc5c1',
      '--bg-header': '#f2e4e1',
      '--bg-path': '#5c101c',
      '--text-header-title': '#4f0b17',
      '--text-header-sub': '#7c434b',
      '--text-main': '#2a0c11',
      '--text-card-sub': '#7c434b',
      '--brand': '#9f1d35',
      '--brand-fg': '#ffffff',
      '--border-main': '#d5b7b2',
    },
  },
  zinc: {
    name: 'Zinc (Dark)',
    description: 'Low-glare charcoal & emerald accent',
    scheme: 'dark',
    vars: {
      '--bg-main': '#09090b',
      '--bg-card': '#141417',
      '--bg-subtle': '#1f1f24',
      '--bg-header': '#111114',
      '--bg-path': '#064e3b',
      '--text-header-title': '#f4f4f5',
      '--text-header-sub': '#a1a1aa',
      '--text-main': '#f4f4f5',
      '--text-card-sub': '#a1a1aa',
      '--brand': '#10b981',
      '--brand-fg': '#052e22',
      '--border-main': '#27272a',
    },
  },
};

export const NOTEBOOK_COLORS = [
  { hex: '#592721', label: 'Espresso' },
  { hex: '#3b82f6', label: 'Cobalt' },
  { hex: '#16a34a', label: 'Forest' },
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#ef4444', label: 'Crimson' },
  { hex: '#8b5cf6', label: 'Violet' },
  { hex: '#525e5c', label: 'Slate' },
  { hex: '#9ba3a2', label: 'Sage' },
  { hex: '#0e0a0d', label: 'Obsidian' },
  { hex: '#cdced2', label: 'Silver' },
];

export function applyThemePreset(themeKey) {
  const preset = THEMES[themeKey] || THEMES.classic;
  const root = document.documentElement;
  root.style.colorScheme = preset.scheme;
  root.dataset.theme = themeKey in THEMES ? themeKey : 'classic';
  for (const [key, value] of Object.entries(preset.vars)) {
    root.style.setProperty(key, value);
  }
  try {
    localStorage.setItem('threadbook_theme', root.dataset.theme);
  } catch {
    // Ignore storage quota / private mode issues
  }
  return root.dataset.theme;
}
