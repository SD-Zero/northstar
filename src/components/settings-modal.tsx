import { useEffect, useRef, useState } from "react";
import { X, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { type AppSettings, type BackdropType, applyAccentColor, getBackdropStyle } from "@/lib/settings";

interface SettingsModalProps {
  settings: AppSettings;
  onSave: (s: AppSettings) => void;
  onClose: () => void;
}

function MiniColorWheel({ color, onChange }: { color: string; onChange: (hex: string) => void }) {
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
    setHue(h * 360);
    setSat(max === 0 ? 0 : d / max);
    setVal(max);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    const cx = 90, cy = 90, outerR = 82, innerR = 64;
    const sqSize = innerR * 1.3, sqX = cx - sqSize / 2, sqY = cy - sqSize / 2;
    ctx.clearRect(0, 0, 180, 180);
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
    ctx.beginPath(); ctx.arc(cx + Math.cos(hr) * mid, cy + Math.sin(hr) * mid, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(sqX + sat * sqSize, sqY + (1 - val) * sqSize, 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }, [hue, sat, val]);

  const toHex = (h: number, s: number, v: number): string => {
    const i = Math.floor((h / 360) * 6), f = (h / 360) * 6 - i;
    const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
    let r = 0, g = 0, b = 0;
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break;
      case 2: r = p; g = v; b = t; break; case 3: r = p; g = q; b = v; break;
      case 4: r = t; g = p; b = v; break; case 5: r = v; g = p; b = q; break;
    }
    const x = (n: number) => { const c = Math.round(n * 255).toString(16); return c.length === 1 ? '0' + c : c; };
    return `#${x(r)}${x(g)}${x(b)}`;
  };

  const handle = (e: React.PointerEvent<HTMLCanvasElement>, ring: boolean, square: boolean) => {
    const c = canvasRef.current!; const rect = c.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (180 / rect.width);
    const y = (e.clientY - rect.top) * (180 / rect.height);
    const cx = 90, cy = 90, innerR = 64, sqSize = innerR * 1.3;
    const sqX = cx - sqSize / 2, sqY = cy - sqSize / 2;
    if (ring) {
      let a = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
      if (a < 0) a += 360;
      setHue(a); onChange(toHex(a, sat, val));
    } else if (square) {
      const s = Math.max(0, Math.min(1, (x - sqX) / sqSize));
      const v = Math.max(0, Math.min(1, 1 - (y - sqY) / sqSize));
      setSat(s); setVal(v); onChange(toHex(hue, s, v));
    }
  };

  return (
    <canvas ref={canvasRef} width={180} height={180}
      className="cursor-crosshair touch-none"
      style={{ width: 180, height: 180 }}
      onPointerDown={e => {
        const c = canvasRef.current!; const rect = c.getBoundingClientRect();
        const x = (e.clientX - rect.left) * (180 / rect.width);
        const y = (e.clientY - rect.top) * (180 / rect.height);
        const cx = 90, cy = 90, dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
        if (dist >= 64 && dist <= 82) { setDragging('ring'); handle(e, true, false); }
        else { setDragging('square'); handle(e, false, true); }
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e => {
        if (!dragging) return;
        handle(e, dragging === 'ring', dragging === 'square');
      }}
      onPointerUp={e => { setDragging(null); e.currentTarget.releasePointerCapture(e.pointerId); }}
    />
  );
}

const BACKDROP_TYPES: { id: BackdropType; label: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'standard-grid', label: 'Standard Grid' },
  { id: 'dot-grid', label: 'Dot Grid' },
];

function BackdropPreview({ type, color }: { type: BackdropType; color: string }) {
  return (
    <div
      className="w-full h-12 rounded-lg border border-border/50 overflow-hidden"
      style={getBackdropStyle(type, color)}
    />
  );
}

export function SettingsModal({ settings, onSave, onClose }: SettingsModalProps) {
  const [local, setLocal] = useState<AppSettings>({ ...settings });
  const [accentWheelOpen, setAccentWheelOpen] = useState(false);
  const [backdropWheelOpen, setBackdropWheelOpen] = useState(false);

  const set = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    setLocal(s => ({ ...s, [key]: val }));
  };

  const handleAccentChange = (hex: string) => {
    applyAccentColor(hex);
    set('accentColor', hex);
  };

  const handleSave = () => {
    onSave(local);
    onClose();
  };

  const handleCancel = () => {
    applyAccentColor(settings.accentColor);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) handleCancel(); }}>
      <div className="bg-card border border-border rounded-2xl shadow-2xl w-[480px] max-h-[80vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <span className="text-sm font-semibold text-foreground">Settings</span>
          <button onClick={handleCancel} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-6">

          {/* Accent Color */}
          <div>
            <div className="text-xs font-semibold text-foreground mb-3">Accent Color</div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-9 h-9 rounded-lg border border-border/60 shrink-0" style={{ background: local.accentColor }} />
              <span className="font-mono text-xs text-muted-foreground flex-1">{local.accentColor}</span>
              <button
                onClick={() => setAccentWheelOpen(v => !v)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                  accentWheelOpen
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-muted/10 text-muted-foreground hover:text-foreground hover:border-border/70"
                )}
              >
                Change Color
                <ChevronDown className={cn("w-3 h-3 transition-transform", accentWheelOpen && "rotate-180")} />
              </button>
            </div>
            {accentWheelOpen && (
              <div className="flex justify-center pt-1 pb-1">
                <MiniColorWheel color={local.accentColor} onChange={handleAccentChange} />
              </div>
            )}
          </div>

          <div className="h-px bg-border" />

          {/* Canvas Backdrop */}
          <div>
            <div className="text-xs font-semibold text-foreground mb-3">Canvas Backdrop</div>

            {/* Type selector */}
            <div className="grid grid-cols-4 gap-1.5 mb-3">
              {BACKDROP_TYPES.map(t => (
                <button
                  key={t.id}
                  onClick={() => set('backdropType', t.id)}
                  className={cn(
                    "py-2 px-1 rounded-lg border text-[11px] font-medium transition-all text-center",
                    local.backdropType === t.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/10 text-muted-foreground hover:border-border/70 hover:text-foreground"
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Preview */}
            <BackdropPreview type={local.backdropType} color={local.backdropColor} />

            {/* Color row */}
            <div className="flex items-center gap-3 mt-3">
              <div className="w-7 h-7 rounded-md border border-border/60 shrink-0" style={{ background: local.backdropColor }} />
              <span className="font-mono text-xs text-muted-foreground flex-1">{local.backdropColor}</span>
              <button
                onClick={() => setBackdropWheelOpen(v => !v)}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors",
                  backdropWheelOpen
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-muted/10 text-muted-foreground hover:text-foreground hover:border-border/70"
                )}
              >
                Change Color
                <ChevronDown className={cn("w-3 h-3 transition-transform", backdropWheelOpen && "rotate-180")} />
              </button>
            </div>
            {backdropWheelOpen && (
              <div className="flex justify-center pt-3 pb-1">
                <MiniColorWheel color={local.backdropColor} onChange={hex => set('backdropColor', hex)} />
              </div>
            )}
          </div>

          <div className="h-px bg-border" />

          {/* Layout Toggles */}
          <div>
            <div className="text-xs font-semibold text-foreground mb-3">Layout</div>
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">Flipped Topbar</span>
                <Switch
                  checked={local.flippedTopbar}
                  onCheckedChange={v => set('flippedTopbar', v)}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">Flipped Sliders / Folder UI</span>
                <Switch
                  checked={local.flippedSlidersFolder}
                  onCheckedChange={v => set('flippedSlidersFolder', v)}
                />
              </div>
            </div>
          </div>

        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border shrink-0">
          <Button variant="outline" size="sm" onClick={handleCancel}>Cancel</Button>
          <Button size="sm" onClick={handleSave}>Save Settings</Button>
        </div>
      </div>
    </div>
  );
}
