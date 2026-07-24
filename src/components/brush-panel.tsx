import { useState, useRef, useEffect } from "react";
import { Star, Plus, Trash2, ArrowLeft, Upload, X, Download, SlidersHorizontal, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import type { BrushSettings } from "@/hooks/use-canvas";
import { DEFAULT_BRUSH_SETTINGS } from "@/hooks/use-canvas";
import { SIMPLE_BRUSHES, getSimpleBrush } from "@/data/simple-brushes";

export interface CustomBrush {
  id: string;
  name: string;
  textureDataUrl: string;
  spacing: number;
}

export interface BrushOverride extends Partial<BrushSettings> {
  name?: string;
}

export interface NorthBrushFile {
  format: 'northbrush';
  version: 1;
  name: string;
  textureDataUrl?: string;
  spacing: number;
  settings: Partial<BrushSettings>;
}

const BUILTIN_CATEGORIES = [
  "Simple", "Sketch", "Comic", "Ink", "Vector", "Airbrush",
  "Watercolor (flat)", "Watercolor (textured)", "Paint", "Marker",
  "Pastel", "Brush", "Outline", "Hair", "Light", "Digital",
  "Pointillism", "Plant", "Chain", "Materials",
];

const BUILTIN_BRUSHES: Record<string, string[]> = {
  Simple: SIMPLE_BRUSHES.map(b => b.name),
};

interface UserSection {
  id: string;
  name: string;
}

interface BrushPanelProps {
  activeBrush: string;
  onSelect: (brushName: string, texture?: string | null, spacing?: number) => void;
  className?: string;
  customBrushes: CustomBrush[];
  onAddCustomBrush: (brush: CustomBrush) => void;
  onDeleteCustomBrush: (id: string) => void;
  brushOverrides: Record<string, BrushOverride>;
  onUpdateBrushOverride: (brushName: string, override: BrushOverride) => void;
}

type PanelView = 'grid' | 'settings' | 'create';
type SettingsMode = 'simple' | 'advanced';
type SettingsTab = 'fade' | 'shape' | 'jitter' | 'dynamics';

function SettingRow({ label, value, children }: { label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex flex-col min-w-0">
        <span className="text-xs font-medium text-foreground">{label}</span>
        {value && <span className="text-[10px] text-muted-foreground">{value}</span>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SettingSlider({ label, value, min, max, step, display, onChange, note }: {
  label: string; value: number; min: number; max: number; step: number;
  display: (v: number) => string; onChange: (v: number) => void; note?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">{label}</span>
        <span className="text-[10px] font-mono text-muted-foreground">{display(value)}</span>
      </div>
      <Slider min={min} max={max} step={step} value={[value]}
        onValueChange={([v]) => onChange(v)}
        trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
      {note && <p className="text-[10px] text-muted-foreground">{note}</p>}
    </div>
  );
}

function SectionHeader({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider pt-1">{children}</div>;
}

function BrushStrokePreview({ textureDataUrl, spacing }: { textureDataUrl: string; spacing: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    const img = new Image();
    img.onload = () => {
      const stampSize = Math.round(H * 0.62);
      const spacingPx = Math.max(1, stampSize * (Math.max(1, spacing) / 100));
      const yOff = (H - stampSize) / 2;
      let x = 0;
      ctx.globalCompositeOperation = 'source-over';
      while (x < W) {
        ctx.drawImage(img, x, yOff, stampSize, stampSize);
        x += spacingPx;
      }
    };
    img.src = textureDataUrl;
  }, [textureDataUrl, spacing]);

  return <canvas ref={canvasRef} width={140} height={46} className="w-full h-full rounded-sm" />;
}

function PressureCurveEditor({
  x1, y1, x2, y2, onChange,
}: {
  x1: number; y1: number; x2: number; y2: number;
  onChange: (x1: number, y1: number, x2: number, y2: number) => void;
}) {
  const W = 144, H = 120, PAD = 14;
  const IW = W - PAD * 2, IH = H - PAD * 2;
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<'p1' | 'p2' | null>(null);

  const toSvg = (cx: number, cy: number) => ({ x: PAD + cx * IW, y: PAD + (1 - cy) * IH });
  const clamp = (v: number) => Math.max(0, Math.min(1, v));

  const getSvgPos = (e: React.PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { cx: 0.5, cy: 0.5 };
    return { cx: clamp((e.clientX - rect.left - PAD) / IW), cy: clamp(1 - (e.clientY - rect.top - PAD) / IH) };
  };

  const p0 = toSvg(0, 0), p1 = toSvg(x1, y1), p2 = toSvg(x2, y2), p3 = toSvg(1, 1);
  const curve = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y} ${p2.x} ${p2.y} ${p3.x} ${p3.y}`;

  const PRESETS: { label: string; v: [number,number,number,number] }[] = [
    { label: 'Linear', v: [0.25, 0.25, 0.75, 0.75] },
    { label: 'Soft',   v: [0.42, 0,    1,    1   ] },
    { label: 'Heavy',  v: [0,    0.6,  0.58, 1   ] },
  ];

  return (
    <div className="flex flex-col gap-2">
      <svg
        ref={svgRef} width={W} height={H}
        className="w-full rounded-lg bg-muted/20 border border-border touch-none select-none"
        style={{ cursor: dragging ? 'grabbing' : 'default' }}
        onPointerMove={e => { if (!dragging) return; const { cx, cy } = getSvgPos(e); dragging === 'p1' ? onChange(cx, cy, x2, y2) : onChange(x1, y1, cx, cy); }}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
      >
        {[0.25, 0.5, 0.75].map(t => {
          const gx = PAD + t * IW, gy = PAD + t * IH;
          return <g key={t} stroke="currentColor" strokeOpacity={0.08} strokeWidth={1}>
            <line x1={gx} y1={PAD} x2={gx} y2={PAD + IH} />
            <line x1={PAD} y1={gy} x2={PAD + IW} y2={gy} />
          </g>;
        })}
        <line x1={p0.x} y1={p0.y} x2={p3.x} y2={p3.y} stroke="currentColor" strokeOpacity={0.15} strokeWidth={1} strokeDasharray="3,3" />
        <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1} />
        <line x1={p3.x} y1={p3.y} x2={p2.x} y2={p2.y} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1} />
        <path d={curve} fill="none" stroke="hsl(var(--primary))" strokeWidth={2} />
        <circle cx={p0.x} cy={p0.y} r={3} fill="hsl(var(--primary))" fillOpacity={0.5} />
        <circle cx={p3.x} cy={p3.y} r={3} fill="hsl(var(--primary))" fillOpacity={0.5} />
        <circle cx={p1.x} cy={p1.y} r={6} fill="hsl(var(--primary))" style={{ cursor: 'grab' }}
          onPointerDown={e => { e.preventDefault(); setDragging('p1'); (e.target as Element).setPointerCapture(e.pointerId); }} />
        <circle cx={p2.x} cy={p2.y} r={6} fill="hsl(var(--primary))" style={{ cursor: 'grab' }}
          onPointerDown={e => { e.preventDefault(); setDragging('p2'); (e.target as Element).setPointerCapture(e.pointerId); }} />
        <text x={PAD + IW / 2} y={H - 2} textAnchor="middle" fontSize={7} fill="currentColor" fillOpacity={0.35} className="font-mono">pressure in</text>
        <text x={4} y={PAD + IH / 2} textAnchor="middle" fontSize={7} fill="currentColor" fillOpacity={0.35} className="font-mono"
          transform={`rotate(-90, 6, ${PAD + IH / 2})`}>effect out</text>
      </svg>
      <div className="flex gap-1">
        {PRESETS.map(p => (
          <button key={p.label} onClick={() => onChange(...p.v)}
            className="flex-1 text-[10px] py-0.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors">
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function BrushPanel({
  activeBrush,
  onSelect,
  className,
  customBrushes,
  onAddCustomBrush,
  onDeleteCustomBrush,
  brushOverrides,
  onUpdateBrushOverride,
}: BrushPanelProps) {
  const [activeCategory, setActiveCategory] = useState("Simple");
  const [favorites, setFavorites] = useState<string[]>([]);
  const [view, setView] = useState<PanelView>('grid');
  const [settingsBrush, setSettingsBrush] = useState<string | null>(null);
  const [settingsIsCustom, setSettingsIsCustom] = useState(false);
  const [settingsMode, setSettingsMode] = useState<SettingsMode>('simple');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('fade');

  // Custom categories and brush→category assignments are persisted in localStorage
  // so moving a brush to a new category (or creating a category) sticks across reloads.
  const [userSections, setUserSections] = useState<UserSection[]>(() => {
    try {
      const raw = localStorage.getItem('northstar-brush-sections');
      return raw ? (JSON.parse(raw) as UserSection[]) : [];
    } catch { return []; }
  });
  const [addingSectionName, setAddingSectionName] = useState(false);
  const [newSectionName, setNewSectionName] = useState("");

  const [brushSectionMap, setBrushSectionMap] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem('northstar-brush-section-map');
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch { return {}; }
  });
  const [movingBrush, setMovingBrush] = useState<string | null>(null);

  useEffect(() => {
    try { localStorage.setItem('northstar-brush-sections', JSON.stringify(userSections)); } catch { /* ignore */ }
  }, [userSections]);
  useEffect(() => {
    try { localStorage.setItem('northstar-brush-section-map', JSON.stringify(brushSectionMap)); } catch { /* ignore */ }
  }, [brushSectionMap]);

  const [newName, setNewName] = useState("My Brush");
  const [newTexture, setNewTexture] = useState<string | null>(null);
  const [newSpacing, setNewSpacing] = useState(20);
  const [newBrushOverride, setNewBrushOverride] = useState<BrushOverride>({});
  const [newSettingsMode, setNewSettingsMode] = useState<SettingsMode>('simple');
  const [newSettingsTab, setNewSettingsTab] = useState<SettingsTab>('fade');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importBrushRef = useRef<HTMLInputElement>(null);

  const toggleFavorite = (e: React.MouseEvent, brush: string) => {
    e.stopPropagation();
    setFavorites(prev => prev.includes(brush) ? prev.filter(b => b !== brush) : [...prev, brush]);
  };

  const allSections = [
    'Favorites',
    'Custom',
    ...BUILTIN_CATEGORIES,
    ...userSections.map(s => s.name),
  ];

  // Custom brushes are keyed by their stable `id` (not display name, which can
  // collide/change) when tracked in brushSectionMap.
  const customBrushById = (id: string) => customBrushes.find(cb => cb.id === id);

  const getBrushes = (cat: string): Array<{ name: string; isCustom: boolean; customId?: string }> => {
    if (cat === 'Favorites') return favorites.map(n => ({ name: n, isCustom: false }));
    if (cat === 'Custom') {
      return customBrushes
        .filter(cb => !brushSectionMap[cb.id] || brushSectionMap[cb.id] === 'Custom')
        .map(cb => ({ name: cb.name, isCustom: true, customId: cb.id }));
    }
    if (BUILTIN_CATEGORIES.includes(cat)) {
      const defaultBrushes = (BUILTIN_BRUSHES[cat] || [])
        .filter(b => !brushSectionMap[b] || brushSectionMap[b] === cat)
        .map(n => ({ name: n, isCustom: false }));
      const movedHere = Object.entries(brushSectionMap)
        .filter(([, sec]) => sec === cat)
        .map(([key]) => key)
        .filter(key => !BUILTIN_BRUSHES[cat]?.includes(key))
        .map(key => {
          const cb = customBrushById(key);
          return cb ? { name: cb.name, isCustom: true, customId: cb.id } : { name: key, isCustom: false };
        });
      return [...defaultBrushes, ...movedHere];
    }
    // User-created category
    return Object.entries(brushSectionMap)
      .filter(([, sec]) => sec === cat)
      .map(([key]) => {
        const cb = customBrushById(key);
        return cb ? { name: cb.name, isCustom: true, customId: cb.id } : { name: key, isCustom: false };
      });
  };

  const moveBrushTo = (brushKey: string, targetSection: string, isCustom: boolean) => {
    setBrushSectionMap(prev => {
      const next = { ...prev };
      const defaultSection = isCustom ? 'Custom' : BUILTIN_CATEGORIES.find(c => BUILTIN_BRUSHES[c]?.includes(brushKey));
      if (targetSection === defaultSection) delete next[brushKey];
      else next[brushKey] = targetSection;
      return next;
    });
    setMovingBrush(null);
  };

  const openSettings = (e: React.MouseEvent, brushName: string, isCustom: boolean) => {
    e.stopPropagation();
    setSettingsBrush(brushName);
    setSettingsIsCustom(isCustom);
    setSettingsMode('simple');
    setSettingsTab('fade');
    setView('settings');
  };

  const getOv = (): BrushOverride => brushOverrides[settingsBrush ?? ''] ?? {};
  const setOv = (patch: Partial<BrushOverride>) => {
    if (!settingsBrush) return;
    onUpdateBrushOverride(settingsBrush, { ...getOv(), ...patch });
  };
  const bs = (key: keyof BrushSettings): any => {
    const ov = getOv();
    return (ov as any)[key] !== undefined ? (ov as any)[key] : (DEFAULT_BRUSH_SETTINGS as any)[key];
  };

  const handleExportBrush = () => {
    if (!settingsBrush) return;
    const ov = getOv();
    const customBrush = settingsIsCustom ? customBrushes.find(cb => cb.id === settingsBrush || cb.name === settingsBrush) : null;
    const nb: NorthBrushFile = {
      format: 'northbrush',
      version: 1,
      name: ov.name ?? settingsBrush,
      textureDataUrl: customBrush?.textureDataUrl,
      spacing: customBrush?.spacing ?? DEFAULT_BRUSH_SETTINGS.spacing,
      settings: { ...ov },
    };
    const blob = new Blob([JSON.stringify(nb)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.download = `${(ov.name ?? settingsBrush).replace(/[^a-z0-9]/gi, '_')}.northbrush`;
    a.href = url;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportBrush = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const nb: NorthBrushFile = JSON.parse(ev.target?.result as string);
        if (nb.format !== 'northbrush') return;
        const id = `custom-${Date.now()}`;
        if (nb.textureDataUrl) {
          onAddCustomBrush({ id, name: nb.name || 'Imported Brush', textureDataUrl: nb.textureDataUrl, spacing: nb.spacing ?? 20 });
          onUpdateBrushOverride(id, { name: nb.name, ...nb.settings });
        } else {
          const placeholderCanvas = document.createElement('canvas');
          placeholderCanvas.width = 32; placeholderCanvas.height = 32;
          const ctx = placeholderCanvas.getContext('2d')!;
          ctx.fillStyle = '#000';
          ctx.beginPath(); ctx.arc(16, 16, 12, 0, Math.PI * 2); ctx.fill();
          const tex = placeholderCanvas.toDataURL('image/png');
          onAddCustomBrush({ id, name: nb.name || 'Imported Brush', textureDataUrl: tex, spacing: nb.spacing ?? 20 });
          onUpdateBrushOverride(id, { name: nb.name, ...nb.settings });
        }
        setActiveCategory('Custom');
        setView('grid');
      } catch {}
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCreateBrush = () => {
    if (!newTexture) return;
    const id = `custom-${Date.now()}`;
    const spacing = (newBrushOverride as any).spacing ?? newSpacing;
    onAddCustomBrush({ id, name: newName || "My Brush", textureDataUrl: newTexture, spacing });
    onUpdateBrushOverride(id, { name: newName || "My Brush", spacing, ...newBrushOverride });
    setNewName("My Brush");
    setNewTexture(null);
    setNewSpacing(20);
    setNewBrushOverride({});
    setNewSettingsMode('simple');
    setNewSettingsTab('fade');
    setActiveCategory("Custom");
    setView('grid');
  };

  const handleTextureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setNewTexture(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const handleAddSection = () => {
    const name = newSectionName.trim();
    if (!name) return;
    const id = `section-${Date.now()}`;
    setUserSections(prev => [...prev, { id, name }]);
    setNewSectionName("");
    setAddingSectionName(false);
    setActiveCategory(name);
  };

  // ── Settings view ──────────────────────────────────────────────────────────────
  if (view === 'settings' && settingsBrush) {
    const ov = getOv();
    const customBrush = settingsIsCustom ? customBrushes.find(cb => cb.id === settingsBrush || cb.name === settingsBrush) : null;
    const displayName = ov.name ?? settingsBrush;

    const ADVANCED_TABS: { id: SettingsTab; label: string }[] = [
      { id: 'fade', label: 'Fade' },
      { id: 'shape', label: 'Shape' },
      { id: 'jitter', label: 'Jitter' },
      { id: 'dynamics', label: 'Dynamics' },
    ];

    return (
      <div className={cn("w-80 bg-card border border-border shadow-2xl rounded-xl overflow-hidden flex flex-col z-50 max-h-[calc(100vh-6rem)]", className)}>
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/10 shrink-0">
          <Button variant="ghost" size="icon" className="w-7 h-7 shrink-0" onClick={() => setView('grid')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <Input
            value={displayName}
            onChange={e => setOv({ name: e.target.value })}
            className="h-7 text-sm font-medium flex-1 bg-transparent border-transparent hover:border-border focus:border-border px-1"
            placeholder="Brush name"
          />
          <Button variant="ghost" size="icon" className="w-7 h-7 text-muted-foreground hover:text-foreground shrink-0"
            title="Export .northbrush" onClick={handleExportBrush}>
            <Download className="w-3.5 h-3.5" />
          </Button>
          {settingsIsCustom && customBrush && (
            <Button variant="ghost" size="icon" className="w-7 h-7 text-destructive hover:bg-destructive/10 shrink-0"
              onClick={() => {
                onDeleteCustomBrush(customBrush.id);
                setBrushSectionMap(prev => {
                  if (!(customBrush.id in prev)) return prev;
                  const next = { ...prev };
                  delete next[customBrush.id];
                  return next;
                });
                setView('grid');
              }}>
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        {/* Simple / Advanced toggle */}
        <div className="flex border-b border-border shrink-0">
          <button
            onClick={() => setSettingsMode('simple')}
            className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
              settingsMode === 'simple' ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}
          >
            Simple
          </button>
          <button
            onClick={() => setSettingsMode('advanced')}
            className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
              settingsMode === 'advanced' ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}
          >
            Advanced
          </button>
        </div>

        {settingsMode === 'simple' ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="p-4 flex flex-col gap-4">
              {customBrush && (
                <div className="w-full h-14 rounded-lg border border-border bg-muted/20 flex items-center justify-center overflow-hidden">
                  <img src={customBrush.textureDataUrl} alt="texture" className="h-10 object-contain opacity-70" />
                </div>
              )}
              <SettingSlider label="Thickness start" value={bs('thicknessStart')} min={0} max={200} step={1}
                display={v => `${v}%`} onChange={v => setOv({ thicknessStart: v })} />
              <SettingSlider label="Thickness end" value={bs('thicknessEnd')} min={0} max={200} step={1}
                display={v => `${v}%`} onChange={v => setOv({ thicknessEnd: v })} />
              <SettingSlider label="Opacity" value={bs('opacityStart')} min={0} max={100} step={1}
                display={v => `${v}%`} onChange={v => setOv({ opacityStart: v, opacityEnd: v })} />
              <SettingSlider label="Spacing" value={bs('spacing')} min={1} max={400} step={1}
                display={v => `${v}%`} onChange={v => setOv({ spacing: v })} />
              <SettingSlider label="Softness (Blur)" value={bs('blurringDegree')} min={0} max={100} step={1}
                display={v => `${v}%`} onChange={v => setOv({ blurringDegree: v })} />
              <SettingRow label="Anti-aliasing">
                <Switch checked={bs('antiAliasing')} onCheckedChange={v => setOv({ antiAliasing: v })} />
              </SettingRow>
              <SettingRow label="Fixed thickness">
                <Switch checked={bs('fixedThickness')} onCheckedChange={v => setOv({ fixedThickness: v })} />
              </SettingRow>
            </div>
          </div>
        ) : (
          <>
            <div className="flex border-b border-border shrink-0">
              {ADVANCED_TABS.map(tab => (
                <button key={tab.id} onClick={() => setSettingsTab(tab.id)}
                  className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
                    settingsTab === tab.id ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}>
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="p-4 flex flex-col gap-4">
                {settingsTab === 'fade' && (
                  <>
                    <SectionHeader>Thickness</SectionHeader>
                    <SettingSlider label="Start" value={bs('thicknessStart')} min={0} max={200} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ thicknessStart: v })} />
                    <SettingSlider label="End" value={bs('thicknessEnd')} min={0} max={200} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ thicknessEnd: v })} />
                    <SectionHeader>Opacity</SectionHeader>
                    <SettingSlider label="Start" value={bs('opacityStart')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ opacityStart: v })} />
                    <SettingSlider label="End" value={bs('opacityEnd')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ opacityEnd: v })} />
                    <SectionHeader>Blurring</SectionHeader>
                    <SettingSlider label="Degree" value={bs('blurringDegree')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ blurringDegree: v })} />
                    <SettingSlider label="Blur start" value={bs('blurringStart')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ blurringStart: v })} />
                    <SettingSlider label="Blur end" value={bs('blurringEnd')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ blurringEnd: v })} />
                    <SettingSlider label="Jitter blurring" value={bs('jitterBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ jitterBlurring: v })} />
                  </>
                )}
                {settingsTab === 'shape' && (
                  <>
                    <SettingSlider label="Spacing" value={bs('spacing')} min={1} max={400} step={1}
                      display={v => `${v.toFixed(0)}%`} onChange={v => setOv({ spacing: v })} />
                    <SettingSlider label="Pattern opacity" value={bs('patternOpacity')} min={1} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ patternOpacity: v })} />
                    <SettingSlider label="Initial angle" value={bs('initialAngle')} min={0} max={360} step={1}
                      display={v => `${v}°`} onChange={v => setOv({ initialAngle: v })} />
                    <SettingRow label="Following rotation">
                      <Switch checked={bs('followingRotation')} onCheckedChange={v => setOv({ followingRotation: v })} />
                    </SettingRow>
                    <SettingSlider label="Aspect" value={bs('aspect')} min={-99} max={99} step={1}
                      display={v => `${v > 0 ? '+' : ''}${v}%`} onChange={v => setOv({ aspect: v })} />
                    <SettingRow label="Anti-aliasing">
                      <Switch checked={bs('antiAliasing')} onCheckedChange={v => setOv({ antiAliasing: v })} />
                    </SettingRow>
                    <SectionHeader>Advanced</SectionHeader>
                    <SettingSlider label="Dot" value={bs('dot')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ dot: v })} />
                    <SettingRow label="Add opacity">
                      <Switch checked={bs('addOpacity')} onCheckedChange={v => setOv({ addOpacity: v, constantOpacity: v ? false : bs('constantOpacity') })} />
                    </SettingRow>
                    <SettingRow label="Constant opacity">
                      <Switch checked={bs('constantOpacity')} onCheckedChange={v => setOv({ constantOpacity: v, addOpacity: v ? false : bs('addOpacity') })} />
                    </SettingRow>
                    <SettingRow label="Fixed thickness">
                      <Switch checked={bs('fixedThickness')} onCheckedChange={v => setOv({ fixedThickness: v })} />
                    </SettingRow>
                  </>
                )}
                {settingsTab === 'jitter' && (
                  <>
                    <SettingSlider label="Position" value={bs('jitterPosition')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ jitterPosition: v })} />
                    <SettingRow label="Restrict to vertical">
                      <Switch checked={bs('jitterPositionVertical')} onCheckedChange={v => setOv({ jitterPositionVertical: v })} />
                    </SettingRow>
                    <SettingSlider label="Thickness" value={bs('jitterThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ jitterThickness: v })} />
                    <SettingSlider label="Opacity" value={bs('jitterOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ jitterOpacity: v })} />
                    <SettingSlider label="Angle" value={bs('jitterAngle')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ jitterAngle: v })} />
                  </>
                )}
                {settingsTab === 'dynamics' && (
                  <>
                    <SectionHeader>Speed</SectionHeader>
                    <SettingSlider label="Thickness" value={bs('speedThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ speedThickness: v })} />
                    <SettingSlider label="Opacity" value={bs('speedOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ speedOpacity: v })} />
                    <SettingSlider label="Blurring" value={bs('speedBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ speedBlurring: v })} />
                    <SectionHeader>Pressure</SectionHeader>
                    <SettingSlider label="Thickness" value={bs('pressureThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ pressureThickness: v })} />
                    <SettingSlider label="Opacity" value={bs('pressureOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ pressureOpacity: v })} />
                    <SettingSlider label="Blurring" value={bs('pressureBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setOv({ pressureBlurring: v })} />
                    <SectionHeader>Pressure Curve</SectionHeader>
                    <PressureCurveEditor
                      x1={bs('pressureCurveX1')} y1={bs('pressureCurveY1')}
                      x2={bs('pressureCurveX2')} y2={bs('pressureCurveY2')}
                      onChange={(nx1,ny1,nx2,ny2) => setOv({ pressureCurveX1: nx1, pressureCurveY1: ny1, pressureCurveX2: nx2, pressureCurveY2: ny2 })}
                    />
                  </>
                )}
              </div>
            </div>
          </>
        )}

        <div className="p-3 border-t border-border shrink-0">
          <Button size="sm" className="w-full" onClick={() => {
            const texture = customBrush?.textureDataUrl ?? null;
            const sp = (ov.spacing ?? DEFAULT_BRUSH_SETTINGS.spacing) / 100;
            onSelect(settingsBrush, texture, sp);
            setView('grid');
          }}>
            Confirm Changes
          </Button>
        </div>
      </div>
    );
  }

  // ── Create brush view ──────────────────────────────────────────────────────────
  if (view === 'create') {
    const newBs = (key: keyof BrushSettings): any =>
      (newBrushOverride as any)[key] !== undefined
        ? (newBrushOverride as any)[key]
        : (DEFAULT_BRUSH_SETTINGS as any)[key];
    const setNewOv = (patch: Partial<BrushOverride>) =>
      setNewBrushOverride(prev => ({ ...prev, ...patch }));
    const CREATE_ADVANCED_TABS: { id: SettingsTab; label: string }[] = [
      { id: 'fade', label: 'Fade' },
      { id: 'shape', label: 'Shape' },
      { id: 'jitter', label: 'Jitter' },
      { id: 'dynamics', label: 'Dynamics' },
    ];
    return (
      <div className={cn("w-80 bg-card border border-border shadow-2xl rounded-xl overflow-hidden flex flex-col z-50 max-h-[calc(100vh-6rem)]", className)}>
        {/* Header: back + name input + import */}
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/10 shrink-0">
          <Button variant="ghost" size="icon" className="w-7 h-7 shrink-0" onClick={() => setView('grid')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <Input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            className="h-7 text-sm font-medium flex-1 bg-transparent border-transparent hover:border-border focus:border-border px-1"
            placeholder="Brush name"
          />
          <input ref={importBrushRef} type="file" accept=".northbrush,application/json" className="hidden" onChange={handleImportBrush} />
          <Button variant="ghost" size="icon" className="w-7 h-7 text-muted-foreground hover:text-foreground shrink-0"
            title="Import .northbrush file" onClick={() => importBrushRef.current?.click()}>
            <Upload className="w-3.5 h-3.5" />
          </Button>
        </div>
        {/* Texture upload compact */}
        <div className="px-3 pt-3 shrink-0">
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleTextureUpload} />
          <div
            className={cn(
              "w-full h-14 rounded-lg border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-colors",
              newTexture ? "border-primary/40 bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/20"
            )}
            onClick={() => fileInputRef.current?.click()}
          >
            {newTexture ? (
              <div className="relative w-full h-full flex items-center justify-center">
                <img src={newTexture} alt="preview" className="max-h-10 max-w-full object-contain rounded" />
                <button
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-card border border-border flex items-center justify-center"
                  onClick={e => { e.stopPropagation(); setNewTexture(null); }}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <>
                <Upload className="w-4 h-4 text-muted-foreground mb-0.5" />
                <span className="text-[11px] text-muted-foreground">Upload texture (required)</span>
              </>
            )}
          </div>
        </div>
        {/* Simple / Advanced toggle */}
        <div className="flex border-b border-border shrink-0 mt-3">
          <button onClick={() => setNewSettingsMode('simple')}
            className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
              newSettingsMode === 'simple' ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}>
            Simple
          </button>
          <button onClick={() => setNewSettingsMode('advanced')}
            className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
              newSettingsMode === 'advanced' ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}>
            Advanced
          </button>
        </div>
        {newSettingsMode === 'simple' ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="p-4 flex flex-col gap-4">
              <SettingSlider label="Thickness start" value={newBs('thicknessStart')} min={0} max={200} step={1}
                display={v => `${v}%`} onChange={v => setNewOv({ thicknessStart: v })} />
              <SettingSlider label="Thickness end" value={newBs('thicknessEnd')} min={0} max={200} step={1}
                display={v => `${v}%`} onChange={v => setNewOv({ thicknessEnd: v })} />
              <SettingSlider label="Opacity" value={newBs('opacityStart')} min={0} max={100} step={1}
                display={v => `${v}%`} onChange={v => setNewOv({ opacityStart: v, opacityEnd: v })} />
              <SettingSlider label="Spacing" value={newBs('spacing')} min={1} max={400} step={1}
                display={v => `${v}%`} onChange={v => setNewOv({ spacing: v })} />
              <SettingSlider label="Softness (Blur)" value={newBs('blurringDegree')} min={0} max={100} step={1}
                display={v => `${v}%`} onChange={v => setNewOv({ blurringDegree: v })} />
              <SettingRow label="Anti-aliasing">
                <Switch checked={newBs('antiAliasing')} onCheckedChange={v => setNewOv({ antiAliasing: v })} />
              </SettingRow>
              <SettingRow label="Fixed thickness">
                <Switch checked={newBs('fixedThickness')} onCheckedChange={v => setNewOv({ fixedThickness: v })} />
              </SettingRow>
            </div>
          </div>
        ) : (
          <>
            <div className="flex border-b border-border shrink-0">
              {CREATE_ADVANCED_TABS.map(tab => (
                <button key={tab.id} onClick={() => setNewSettingsTab(tab.id)}
                  className={cn("flex-1 py-1.5 text-[11px] font-medium transition-colors",
                    newSettingsTab === tab.id ? "text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground")}>
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="p-4 flex flex-col gap-4">
                {newSettingsTab === 'fade' && (
                  <>
                    <SectionHeader>Thickness</SectionHeader>
                    <SettingSlider label="Start" value={newBs('thicknessStart')} min={0} max={200} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ thicknessStart: v })} />
                    <SettingSlider label="End" value={newBs('thicknessEnd')} min={0} max={200} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ thicknessEnd: v })} />
                    <SectionHeader>Opacity</SectionHeader>
                    <SettingSlider label="Start" value={newBs('opacityStart')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ opacityStart: v })} />
                    <SettingSlider label="End" value={newBs('opacityEnd')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ opacityEnd: v })} />
                    <SectionHeader>Blurring</SectionHeader>
                    <SettingSlider label="Degree" value={newBs('blurringDegree')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ blurringDegree: v })} />
                    <SettingSlider label="Blur start" value={newBs('blurringStart')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ blurringStart: v })} />
                    <SettingSlider label="Blur end" value={newBs('blurringEnd')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ blurringEnd: v })} />
                    <SettingSlider label="Jitter blurring" value={newBs('jitterBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ jitterBlurring: v })} />
                  </>
                )}
                {newSettingsTab === 'shape' && (
                  <>
                    <SettingSlider label="Spacing" value={newBs('spacing')} min={1} max={400} step={1}
                      display={v => `${v.toFixed(0)}%`} onChange={v => setNewOv({ spacing: v })} />
                    <SettingSlider label="Pattern opacity" value={newBs('patternOpacity')} min={1} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ patternOpacity: v })} />
                    <SettingSlider label="Initial angle" value={newBs('initialAngle')} min={0} max={360} step={1}
                      display={v => `${v}°`} onChange={v => setNewOv({ initialAngle: v })} />
                    <SettingRow label="Following rotation">
                      <Switch checked={newBs('followingRotation')} onCheckedChange={v => setNewOv({ followingRotation: v })} />
                    </SettingRow>
                    <SettingSlider label="Aspect" value={newBs('aspect')} min={-99} max={99} step={1}
                      display={v => `${v > 0 ? '+' : ''}${v}%`} onChange={v => setNewOv({ aspect: v })} />
                    <SettingRow label="Anti-aliasing">
                      <Switch checked={newBs('antiAliasing')} onCheckedChange={v => setNewOv({ antiAliasing: v })} />
                    </SettingRow>
                    <SectionHeader>Advanced</SectionHeader>
                    <SettingSlider label="Dot" value={newBs('dot')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ dot: v })} />
                    <SettingRow label="Add opacity">
                      <Switch checked={newBs('addOpacity')} onCheckedChange={v => setNewOv({ addOpacity: v, constantOpacity: v ? false : newBs('constantOpacity') })} />
                    </SettingRow>
                    <SettingRow label="Constant opacity">
                      <Switch checked={newBs('constantOpacity')} onCheckedChange={v => setNewOv({ constantOpacity: v, addOpacity: v ? false : newBs('addOpacity') })} />
                    </SettingRow>
                    <SettingRow label="Fixed thickness">
                      <Switch checked={newBs('fixedThickness')} onCheckedChange={v => setNewOv({ fixedThickness: v })} />
                    </SettingRow>
                  </>
                )}
                {newSettingsTab === 'jitter' && (
                  <>
                    <SettingSlider label="Position" value={newBs('jitterPosition')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ jitterPosition: v })} />
                    <SettingRow label="Restrict to vertical">
                      <Switch checked={newBs('jitterPositionVertical')} onCheckedChange={v => setNewOv({ jitterPositionVertical: v })} />
                    </SettingRow>
                    <SettingSlider label="Thickness" value={newBs('jitterThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ jitterThickness: v })} />
                    <SettingSlider label="Opacity" value={newBs('jitterOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ jitterOpacity: v })} />
                    <SettingSlider label="Angle" value={newBs('jitterAngle')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ jitterAngle: v })} />
                  </>
                )}
                {newSettingsTab === 'dynamics' && (
                  <>
                    <SectionHeader>Speed</SectionHeader>
                    <SettingSlider label="Thickness" value={newBs('speedThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ speedThickness: v })} />
                    <SettingSlider label="Opacity" value={newBs('speedOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ speedOpacity: v })} />
                    <SettingSlider label="Blurring" value={newBs('speedBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ speedBlurring: v })} />
                    <SectionHeader>Pressure</SectionHeader>
                    <SettingSlider label="Thickness" value={newBs('pressureThickness')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ pressureThickness: v })} />
                    <SettingSlider label="Opacity" value={newBs('pressureOpacity')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ pressureOpacity: v })} />
                    <SettingSlider label="Blurring" value={newBs('pressureBlurring')} min={0} max={100} step={1}
                      display={v => `${v}%`} onChange={v => setNewOv({ pressureBlurring: v })} />
                    <SectionHeader>Pressure Curve</SectionHeader>
                    <PressureCurveEditor
                      x1={newBs('pressureCurveX1')} y1={newBs('pressureCurveY1')}
                      x2={newBs('pressureCurveX2')} y2={newBs('pressureCurveY2')}
                      onChange={(nx1,ny1,nx2,ny2) => setNewOv({ pressureCurveX1: nx1, pressureCurveY1: ny1, pressureCurveX2: nx2, pressureCurveY2: ny2 })}
                    />
                  </>
                )}
              </div>
            </div>
          </>
        )}
        <div className="p-3 border-t border-border shrink-0">
          <Button size="sm" className="w-full" disabled={!newTexture} onClick={handleCreateBrush}>
            Create Brush
          </Button>
        </div>
      </div>
    );
  }

  // ── Main grid view ─────────────────────────────────────────────────────────────
  const brushList = getBrushes(activeCategory);

  return (
    <div className={cn("w-80 h-96 bg-card border border-border shadow-2xl rounded-xl overflow-hidden flex z-50", className)}>
      {/* Left column — Categories */}
      <div className="w-28 shrink-0 border-r border-border bg-muted/10 flex flex-col">
        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col py-1.5">
            <CategoryBtn label="Favorites" active={activeCategory === 'Favorites'} onClick={() => setActiveCategory('Favorites')} />
            <div className="mx-2 my-1 h-px bg-border/60" />
            <CategoryBtn label="Custom" active={activeCategory === 'Custom'} onClick={() => setActiveCategory('Custom')} />
            <div className="mx-2 my-1 h-px bg-border/60" />
            {BUILTIN_CATEGORIES.map(cat => (
              <CategoryBtn key={cat} label={cat} active={activeCategory === cat} onClick={() => setActiveCategory(cat)} />
            ))}
            {userSections.map(sec => (
              <CategoryBtn key={sec.id} label={sec.name} active={activeCategory === sec.name} onClick={() => setActiveCategory(sec.name)} />
            ))}
          </div>
        </div>

        <div className="border-t border-border p-1.5 flex flex-col gap-1">
          {addingSectionName ? (
            <div className="flex flex-col gap-1">
              <Input
                value={newSectionName}
                onChange={e => setNewSectionName(e.target.value)}
                placeholder="Section name"
                className="h-6 text-[10px] px-1.5"
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleAddSection(); if (e.key === 'Escape') { setAddingSectionName(false); setNewSectionName(""); } }}
              />
              <div className="flex gap-1">
                <Button size="sm" className="flex-1 h-5 text-[9px] px-1" onClick={handleAddSection}>Add</Button>
                <Button size="sm" variant="ghost" className="flex-1 h-5 text-[9px] px-1" onClick={() => { setAddingSectionName(false); setNewSectionName(""); }}>✕</Button>
              </div>
            </div>
          ) : (
            <Button variant="ghost" size="sm" className="w-full h-7 gap-1 text-[10px] text-muted-foreground"
              onClick={() => setAddingSectionName(true)}>
              <Plus className="w-3 h-3" />
              New Section
            </Button>
          )}
          <Button variant="ghost" size="sm" className="w-full h-7 gap-1 text-[10px] text-muted-foreground"
            onClick={() => { setView('create'); setActiveCategory('Custom'); }}>
            <Plus className="w-3 h-3" />
            New Brush
          </Button>
        </div>
      </div>

      {/* Right column — Brush Grid */}
      <div className="flex-1 p-3 overflow-y-auto">
        <div className="grid grid-cols-2 gap-2">
          {brushList.map(({ name: brush, isCustom, customId }) => {
            const isFav = favorites.includes(brush);
            const isActive = activeBrush === brush || activeBrush === customId;
            const customBrushObj = isCustom ? customBrushes.find(cb => cb.id === customId) : null;
            const displayName = isCustom && customId && brushOverrides[customId]?.name
              ? brushOverrides[customId].name!
              : brush;
            const isMoving = movingBrush === (customId ?? brush);

            return (
              <div
                key={customId ?? brush}
                data-testid={`button-brush-${brush.replace(/\s+/g, '-').toLowerCase()}`}
                className={cn(
                  "h-24 rounded-lg relative overflow-hidden cursor-pointer border transition-colors",
                  isActive ? "bg-primary/10 border-primary ring-1 ring-primary/30" : "bg-muted/30 border-transparent hover:bg-muted/50"
                )}
                onClick={() => {
                  if (isMoving) return;
                  if (isCustom && customBrushObj) {
                    const ov = brushOverrides[customId!] ?? {};
                    const sp = (ov.spacing ?? customBrushObj.spacing) / 100;
                    onSelect(customId!, customBrushObj.textureDataUrl, sp);
                  } else {
                    const sb = getSimpleBrush(brush);
                    if (sb) {
                      const ov = brushOverrides[brush] ?? {};
                      const sp = (ov.spacing ?? sb.spacing) / 100;
                      onSelect(brush, sb.textureDataUrl, sp);
                    } else {
                      onSelect(brush);
                    }
                  }
                }}
              >
                <div className="absolute top-1.5 left-1.5 right-6 text-[11px] font-medium leading-tight truncate">
                  {displayName}
                </div>

                <button
                  className="absolute top-1.5 right-1.5 text-muted-foreground hover:text-yellow-400 z-10"
                  onClick={e => toggleFavorite(e, brush)}
                >
                  <Star className={cn("w-3.5 h-3.5", isFav && "fill-yellow-400 text-yellow-400")} />
                </button>

                <button
                  className="absolute bottom-1.5 right-1.5 text-muted-foreground/60 hover:text-foreground z-10"
                  onClick={e => openSettings(e, customId ?? brush, isCustom)}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>

                <button
                  className="absolute bottom-1.5 left-1.5 text-muted-foreground/60 hover:text-primary z-10"
                  onClick={e => { e.stopPropagation(); setMovingBrush(isMoving ? null : (customId ?? brush)); }}
                  title="Move to section"
                >
                  <ArrowRightLeft className="w-3 h-3" />
                </button>

                <div className="absolute inset-x-2 bottom-6 top-8 pointer-events-none overflow-hidden rounded-sm">
                  {(() => {
                    const sb = getSimpleBrush(brush);
                    const textureUrl = customBrushObj?.textureDataUrl ?? sb?.textureDataUrl;
                    const sp = customBrushObj
                      ? (brushOverrides[customId!]?.spacing ?? customBrushObj.spacing)
                      : (sb?.spacing ?? 20);
                    return textureUrl ? (
                      <BrushStrokePreview textureDataUrl={textureUrl} spacing={sp} />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <div className="w-full h-3 bg-foreground/80 opacity-60"
                          style={{ borderRadius: '50% 10% 50% 10%', transform: 'rotate(-15deg)' }} />
                      </div>
                    );
                  })()}
                </div>

                {isMoving && (
                  <div
                    className="absolute inset-0 bg-card/97 backdrop-blur-sm z-20 flex flex-col"
                    onClick={e => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between px-2 pt-1.5 pb-0.5">
                      <span className="text-[9px] text-muted-foreground font-medium uppercase tracking-wider">Move to</span>
                      <button className="text-muted-foreground hover:text-foreground" onClick={e => { e.stopPropagation(); setMovingBrush(null); }}>
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {allSections
                        .filter(s => s !== 'Favorites' && (isCustom ? true : s !== 'Custom'))
                        .map(sec => {
                          const key = customId ?? brush;
                          const isCurrent = brushSectionMap[key]
                            ? brushSectionMap[key] === sec
                            : (isCustom ? sec === 'Custom' : BUILTIN_BRUSHES[sec]?.includes(brush));
                          return (
                            <button
                              key={sec}
                              className={cn(
                                "w-full text-left text-[10px] px-2 py-1 hover:bg-primary/10 hover:text-primary transition-colors",
                                isCurrent && "text-primary font-medium"
                              )}
                              onClick={e => { e.stopPropagation(); moveBrushTo(key, sec, isCustom); }}
                            >
                              {sec}
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {brushList.length === 0 && (
            <div className="col-span-2 text-center py-8 text-sm text-muted-foreground">
              {activeCategory === 'Custom' ? (
                <div className="flex flex-col items-center gap-2">
                  <p>No custom brushes yet.</p>
                  <Button variant="outline" size="sm" className="gap-1" onClick={() => setView('create')}>
                    <Plus className="w-3.5 h-3.5" /> Create one
                  </Button>
                </div>
              ) : (
                <p className="text-xs">No brushes here.</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CategoryBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left py-1.5 px-3 text-[11px] transition-colors",
        active ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}
