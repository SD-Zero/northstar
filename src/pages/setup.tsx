import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { X } from "lucide-react";
import type { CanvasConfig, NsSavedState } from "@/App";
import { applySettings, loadSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

const DEFAULT_PRESETS = [
  { label: "HD", width: 1920, height: 1080 },
  { label: "Square", width: 1080, height: 1080 },
  { label: "4K", width: 3840, height: 2160 },
  { label: "A4", width: 2480, height: 3508 },
  { label: "Letter", width: 2550, height: 3300 },
  { label: "Banner", width: 1500, height: 500 },
];

interface CustomPreset {
  label: string;
  width: number;
  height: number;
}

function loadCustomPresets(): CustomPreset[] {
  try {
    const raw = localStorage.getItem('northstar-custom-presets');
    if (!raw) return [];
    return JSON.parse(raw) as CustomPreset[];
  } catch { return []; }
}

function saveCustomPresets(presets: CustomPreset[]) {
  try { localStorage.setItem('northstar-custom-presets', JSON.stringify(presets)); } catch {}
}

const BG_OPTIONS = [
  { label: "White", value: "#ffffff" },
  { label: "Black", value: "#111111" },
  { label: "Transparent", value: "transparent" },
];

interface SetupPageProps {
  onStart: (config: CanvasConfig) => void;
  onOpenNs: (state: NsSavedState) => void;
}

function getAutosave(): NsSavedState | null {
  try {
    const raw = localStorage.getItem('northstar-autosave');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version && parsed?.config && Array.isArray(parsed?.layers)) return parsed;
    return null;
  } catch { return null; }
}

function ColorWheelPicker({ color, onChange }: { color: string; onChange: (hex: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(0.8);
  const [val, setVal] = useState(0.9);
  const [dragging, setDragging] = useState<'ring' | 'square' | null>(null);

  useEffect(() => {
    let hex = color.replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(c => c + c).join('');
    if (hex.length !== 6) return;
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    setHue(h * 360); setSat(max === 0 ? 0 : d / max); setVal(max);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const size = 200, cx = 100, cy = 100, outerR = 95, innerR = 75;
    const sqSize = innerR * 1.3, sqX = cx - sqSize / 2, sqY = cy - sqSize / 2;
    ctx.clearRect(0, 0, size, size);
    const DEG = Math.PI / 180;
    for (let i = 0; i < 360; i++) {
      const a1 = (i - 0.7) * DEG, a2 = (i + 0.7) * DEG;
      ctx.beginPath(); ctx.arc(cx, cy, outerR, a1, a2); ctx.arc(cx, cy, innerR, a2, a1, true); ctx.closePath();
      ctx.fillStyle = `hsl(${i},100%,50%)`; ctx.fill();
    }
    const hg = ctx.createLinearGradient(sqX, sqY, sqX + sqSize, sqY);
    hg.addColorStop(0, '#fff'); hg.addColorStop(1, `hsl(${hue},100%,50%)`);
    ctx.fillStyle = hg; ctx.fillRect(sqX, sqY, sqSize, sqSize);
    const dg = ctx.createLinearGradient(sqX, sqY, sqX, sqY + sqSize);
    dg.addColorStop(0, 'rgba(0,0,0,0)'); dg.addColorStop(1, '#000');
    ctx.fillStyle = dg; ctx.fillRect(sqX, sqY, sqSize, sqSize);
    const mid = (outerR + innerR) / 2, hr = hue * Math.PI / 180;
    ctx.beginPath(); ctx.arc(cx + Math.cos(hr) * mid, cy + Math.sin(hr) * mid, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(sqX + sat * sqSize, sqY + (1 - val) * sqSize, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }, [hue, sat, val]);

  const toHex = (h: number, s: number, v: number): string => {
    const i = Math.floor((h / 360) * 6), f = (h / 360) * 6 - i;
    const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    let r = 0, g = 0, b = 0;
    switch (i % 6) {
      case 0: r=v; g=t; b=p; break; case 1: r=q; g=v; b=p; break;
      case 2: r=p; g=v; b=t; break; case 3: r=p; g=q; b=v; break;
      case 4: r=t; g=p; b=v; break; case 5: r=v; g=p; b=q; break;
    }
    const x = (n: number) => { const c = Math.round(n*255).toString(16); return c.length===1?'0'+c:c; };
    return `#${x(r)}${x(g)}${x(b)}`;
  };

  const handle = (e: React.PointerEvent<HTMLCanvasElement>, isRing: boolean, isSquare: boolean) => {
    const c = canvasRef.current!; const rect = c.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (200 / rect.width);
    const y = (e.clientY - rect.top) * (200 / rect.height);
    const cx = 100, cy = 100, innerR = 75, sqSize = innerR * 1.3;
    const sqX = cx - sqSize / 2, sqY = cy - sqSize / 2;
    if (isRing) {
      let a = Math.atan2(y - cy, x - cx) * 180 / Math.PI; if (a < 0) a += 360;
      setHue(a); onChange(toHex(a, sat, val));
    } else if (isSquare) {
      const s = Math.max(0, Math.min(1, (x - sqX) / sqSize));
      const v = Math.max(0, Math.min(1, 1 - (y - sqY) / sqSize));
      setSat(s); setVal(v); onChange(toHex(hue, s, v));
    }
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <canvas ref={canvasRef} width={200} height={200} className="w-[200px] h-[200px] cursor-crosshair touch-none"
        onPointerDown={e => {
          const c = canvasRef.current!; const rect = c.getBoundingClientRect();
          const x = (e.clientX - rect.left) * (200 / rect.width);
          const y = (e.clientY - rect.top) * (200 / rect.height);
          const dist = Math.sqrt((x - 100) ** 2 + (y - 100) ** 2);
          if (dist >= 75 && dist <= 95) { setDragging('ring'); handle(e, true, false); }
          else { setDragging('square'); handle(e, false, true); }
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e => { if (!dragging) return; handle(e, dragging==='ring', dragging==='square'); }}
        onPointerUp={e => { setDragging(null); e.currentTarget.releasePointerCapture(e.pointerId); }}
      />
      <Input value={color} onChange={e => onChange(e.target.value)} className="text-center font-mono text-sm h-8 w-full" />
    </div>
  );
}

export default function SetupPage({ onStart, onOpenNs }: SetupPageProps) {
  const [width, setWidth] = useState("1200");
  const [height, setHeight] = useState("800");
  const [background, setBackground] = useState("transparent");
  const [customColor, setCustomColor] = useState("#a855f7");
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(loadCustomPresets);
  const [addingPreset, setAddingPreset] = useState(false);
  const [deletingPresets, setDeletingPresets] = useState(false);
  const [newPresetLabel, setNewPresetLabel] = useState("");
  const [newPresetW, setNewPresetW] = useState("");
  const [newPresetH, setNewPresetH] = useState("");
  const [showColorWheel, setShowColorWheel] = useState(false);
  const [autosaveDismissed, setAutosaveDismissed] = useState(false);
  const autosave = autosaveDismissed ? null : getAutosave();

  useEffect(() => {
    const s = loadSettings();
    applySettings(s);
  }, []);

  const allPresets = [...DEFAULT_PRESETS, ...customPresets];

  const handlePreset = (w: number, h: number) => { setWidth(String(w)); setHeight(String(h)); };

  const handleStart = () => {
    const w = Math.max(1, Math.min(8000, parseInt(width, 10) || 1200));
    const h = Math.max(1, Math.min(8000, parseInt(height, 10) || 800));
    onStart({ width: w, height: h, background });
  };

  const handleAddPreset = () => {
    const w = parseInt(newPresetW, 10); const h = parseInt(newPresetH, 10);
    const label = newPresetLabel.trim();
    if (!label || !w || !h || w <= 0 || h <= 0) return;
    const updated = [...customPresets, { label, width: w, height: h }];
    setCustomPresets(updated); saveCustomPresets(updated);
    setNewPresetLabel(""); setNewPresetW(""); setNewPresetH(""); setAddingPreset(false);
    setWidth(String(w)); setHeight(String(h));
  };

  const handleDeletePreset = (idx: number) => {
    const updated = customPresets.filter((_, i) => i !== idx);
    setCustomPresets(updated); saveCustomPresets(updated);
    if (updated.length === 0) setDeletingPresets(false);
  };

  const handleOpenNsFile = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.north';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const state = JSON.parse(ev.target?.result as string) as NsSavedState;
          if (!state.version || !state.config || !state.layers) throw new Error('Invalid .north file');
          onOpenNs(state);
        } catch { alert('Could not open this file. Make sure it is a valid Northstar (.north) file.'); }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const isCustomColorSelected = background !== "transparent" && !BG_OPTIONS.some(b => b.value === background);
  const isValid = parseInt(width, 10) > 0 && parseInt(height, 10) > 0;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Full-width banner */}
      <div className="w-full relative overflow-hidden flex items-center justify-center" style={{ borderBottom: "1px solid rgba(255,255,255,0.07)", minHeight: "260px" }}>
        <img src="/banner.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: "brightness(0.75)" }} />
        <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.45) 100%)" }} />
        <img src="/logo.png" alt="Northstar" className="relative h-56 w-auto drop-shadow-2xl" />
      </div>

      <div className="flex-1 flex items-start justify-center pt-10 pb-16 px-4">
        <div className="w-full max-w-sm">

          {/* Resume autosave banner */}
          {autosave && (
            <div className="mb-6 p-3 rounded-xl border border-primary/30 bg-primary/5 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground">Unsaved session found</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {autosave.config.width}×{autosave.config.height} · {autosave.layers.length} layer{autosave.layers.length !== 1 ? 's' : ''}
                </p>
              </div>
              <Button size="sm" className="shrink-0 h-7 text-xs" onClick={() => onOpenNs(autosave)}>Resume</Button>
              <button
                onClick={() => { localStorage.removeItem('northstar-autosave'); setAutosaveDismissed(true); }}
                className="text-muted-foreground hover:text-foreground shrink-0"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <h1 className="text-xl font-semibold text-foreground mb-6 text-center">New Canvas</h1>

          {/* Dimension inputs */}
          <div className="flex items-end gap-3 mb-6">
            <div className="flex-1">
              <Label htmlFor="canvas-width" className="text-xs text-muted-foreground mb-1.5 block">Width (px)</Label>
              <Input id="canvas-width" data-testid="input-canvas-width" type="number" min={1} max={8000}
                value={width} onChange={e => setWidth(e.target.value)} className="bg-card border-border text-foreground" placeholder="1200" />
            </div>
            <span className="text-muted-foreground mb-2.5 text-sm">×</span>
            <div className="flex-1">
              <Label htmlFor="canvas-height" className="text-xs text-muted-foreground mb-1.5 block">Height (px)</Label>
              <Input id="canvas-height" data-testid="input-canvas-height" type="number" min={1} max={8000}
                value={height} onChange={e => setHeight(e.target.value)} className="bg-card border-border text-foreground" placeholder="800" />
            </div>
          </div>

          {/* Presets */}
          <div className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <Label className="text-xs text-muted-foreground">Presets</Label>
              <div className="flex items-center gap-3">
                {customPresets.length > 0 && (
                  <button
                    onClick={() => { setDeletingPresets(v => !v); setAddingPreset(false); }}
                    className={cn(
                      "text-[11px] font-medium",
                      deletingPresets ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {deletingPresets ? "Done" : "Delete"}
                  </button>
                )}
                <button
                  onClick={() => { setAddingPreset(v => !v); setDeletingPresets(false); }}
                  className="text-[11px] text-primary hover:text-primary/80 font-medium"
                >
                  {addingPreset ? "Cancel" : "+ Custom"}
                </button>
              </div>
            </div>
            {addingPreset && (
              <div className="mb-3 p-3 rounded-lg border border-border bg-card flex flex-col gap-2">
                <Input placeholder="Preset name" value={newPresetLabel} onChange={e => setNewPresetLabel(e.target.value)} className="h-8 text-xs bg-background" />
                <div className="flex gap-2">
                  <Input placeholder="Width" type="number" value={newPresetW} onChange={e => setNewPresetW(e.target.value)} className="h-8 text-xs bg-background" />
                  <span className="self-center text-muted-foreground text-xs">×</span>
                  <Input placeholder="Height" type="number" value={newPresetH} onChange={e => setNewPresetH(e.target.value)} className="h-8 text-xs bg-background" />
                </div>
                <Button size="sm" className="h-7 text-xs" onClick={handleAddPreset}
                  disabled={!newPresetLabel.trim() || !parseInt(newPresetW) || !parseInt(newPresetH)}>
                  Save Preset
                </Button>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              {allPresets.map((p, i) => {
                const isCustom = i >= DEFAULT_PRESETS.length;
                const customIdx = i - DEFAULT_PRESETS.length;
                const canDelete = isCustom && deletingPresets;
                return (
                  <div key={p.label + i} className="relative group">
                    <button
                      data-testid={`button-preset-${p.label.toLowerCase()}`}
                      onClick={() => canDelete ? handleDeletePreset(customIdx) : handlePreset(p.width, p.height)}
                      className={cn(
                        "w-full py-2 px-3 rounded-lg border text-xs font-medium transition-colors",
                        canDelete
                          ? "border-destructive/50 bg-destructive/5 text-destructive animate-pulse"
                          : width === String(p.width) && height === String(p.height)
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-muted-foreground hover:border-border/80 hover:text-foreground"
                      )}
                    >
                      <div className="font-semibold">{p.label}</div>
                      <div className="opacity-60 mt-0.5">{p.width}×{p.height}</div>
                    </button>
                    {isCustom && (
                      <button
                        data-testid={`button-delete-preset-${customIdx}`}
                        onClick={() => handleDeletePreset(customIdx)}
                        className={cn(
                          "absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-destructive text-destructive-foreground items-center justify-center flex",
                          deletingPresets ? "flex" : "hidden group-hover:flex"
                        )}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Background color */}
          <div className="mb-8">
            <Label className="text-xs text-muted-foreground mb-2 block">Canvas Background</Label>
            <div className="flex gap-2 flex-wrap">
              {BG_OPTIONS.map(bg => (
                <button key={bg.value} data-testid={`button-bg-${bg.label.toLowerCase()}`}
                  onClick={() => setBackground(bg.value)}
                  className={`flex items-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors flex-1 ${
                    background === bg.value ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="w-4 h-4 rounded border border-border/60 shrink-0" style={{
                    background: bg.value === "transparent" ? "repeating-conic-gradient(#888 0% 25%, transparent 0% 50%) 0 0 / 8px 8px" : bg.value
                  }} />
                  {bg.label}
                </button>
              ))}

              {/* Custom color button — opens color wheel */}
              <div className="relative">
                <button
                  onClick={() => setShowColorWheel(v => !v)}
                  className={`flex items-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                    isCustomColorSelected ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="w-4 h-4 rounded border border-border/60 shrink-0" style={{ background: customColor }} />
                  Custom
                </button>

                {showColorWheel && (
                  <div className="absolute top-full left-0 mt-2 z-50 bg-card border border-border rounded-xl shadow-2xl p-4 w-[240px]">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-semibold text-foreground">Custom Color</span>
                      <button onClick={() => setShowColorWheel(false)} className="text-muted-foreground hover:text-foreground">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <ColorWheelPicker
                      color={customColor}
                      onChange={hex => { setCustomColor(hex); setBackground(hex); }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <Button data-testid="button-start-drawing" onClick={handleStart} disabled={!isValid}
            className="w-full bg-primary text-primary-foreground hover:bg-primary/90 h-11 text-sm font-medium shadow-lg mb-3">
            Start Drawing
          </Button>

          <Button variant="outline" onClick={handleOpenNsFile} className="w-full h-9 text-sm">
            Open .north File
          </Button>

          <div className="h-10" />
        </div>
      </div>
    </div>
  );
}
