import type { CSSProperties } from 'react';

export type BackdropType = 'solid' | 'gradient' | 'standard-grid' | 'dot-grid';

export interface AppSettings {
  accentColor: string;
  canvasBackdrop: string;
  canvasBackdropImage: string | null;
  backdropType: BackdropType;
  backdropColor: string;
  flippedTopbar: boolean;
  flippedSlidersFolder: boolean;
  pinnedTools: string[];
  toolbarTools: string[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  accentColor: '#00e3d4',
  canvasBackdrop: 'hsl(240 8% 10%)',
  canvasBackdropImage: null,
  backdropType: 'gradient',
  backdropColor: '#181818',
  flippedTopbar: false,
  flippedSlidersFolder: false,
  pinnedTools: [],
  toolbarTools: ['brush', 'color', 'eraser', 'bucket', 'transform', 'lasso'],
};

const KEY = 'northstar-settings';

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      toolbarTools: parsed.toolbarTools ?? DEFAULT_SETTINGS.toolbarTools,
      canvasBackdropImage: parsed.canvasBackdropImage ?? null,
      backdropType: parsed.backdropType ?? DEFAULT_SETTINGS.backdropType,
      backdropColor: parsed.backdropColor ?? DEFAULT_SETTINGS.backdropColor,
      flippedTopbar: parsed.flippedTopbar ?? false,
      flippedSlidersFolder: parsed.flippedSlidersFolder ?? false,
    };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(s: AppSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

function hexToHslStr(hex: string): string {
  hex = hex.replace('#', '');
  if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

export function applyAccentColor(hex: string) {
  if (!hex || !hex.startsWith('#')) return;
  const hsl = hexToHslStr(hex);
  const parts = hsl.split(' ');
  const l = parseFloat(parts[2]) / 100;
  const fg = l > 0.55 ? '0 0% 5%' : '0 0% 98%';
  const root = document.documentElement;
  root.style.setProperty('--primary', hsl);
  root.style.setProperty('--primary-foreground', fg);
  root.style.setProperty('--ring', hsl);
  root.style.setProperty('--sidebar-primary', hsl);
  root.style.setProperty('--sidebar-primary-foreground', fg);
  root.style.setProperty('--sidebar-ring', hsl);
}

export function applySettings(s: AppSettings) {
  applyAccentColor(s.accentColor);
}

export function getBackdropStyle(type: BackdropType, color: string): CSSProperties {
  const hex = color.replace('#', '').padEnd(6, '0');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const rgb = `${r},${g},${b}`;

  switch (type) {
    case 'gradient':
      return {
        background: `radial-gradient(ellipse at 40% 35%, rgba(${rgb},0.0) 0%, ${color} 70%)`,
        backgroundColor: color,
      };
    case 'standard-grid':
      return {
        backgroundColor: color,
        backgroundImage: `linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)`,
        backgroundSize: '40px 40px',
      };
    case 'dot-grid':
      return {
        backgroundColor: color,
        backgroundImage: `radial-gradient(rgba(255,255,255,0.18) 1px, transparent 1px)`,
        backgroundSize: '30px 30px',
      };
    default:
      return { backgroundColor: color };
  }
}
