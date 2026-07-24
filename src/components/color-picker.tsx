import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Pipette } from "lucide-react";



interface ColorPickerProps {
  color: string;
  onChange: (hex: string) => void;
  recentColors?: string[];
  onSelectRecent?: (hex: string) => void;
  showRecentColors?: boolean;
  side?: 'left' | 'right';
  onOpenPalette?: () => void;
  onEyedropper?: () => void;
  /** Override the root div's className (removes default absolute positioning). */
  popupClassName?: string;
}

export function ColorPicker({ color, onChange, recentColors = [], onSelectRecent, showRecentColors = true, side = 'left', onOpenPalette, onEyedropper, popupClassName }: ColorPickerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(0);
  const [val, setVal] = useState(1);
  const [isDraggingRing, setIsDraggingRing] = useState(false);
  const [isDraggingSquare, setIsDraggingSquare] = useState(false);

  // Convert HEX to HSV on mount or when color prop changes externally
  useEffect(() => {
    let hex = color.replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(c => c + c).join("");
    if (hex.length !== 6) return;

    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;

    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    
    let h = 0;
    if (d !== 0) {
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else if (max === b) h = (r - g) / d + 4;
      h /= 6;
    }
    
    setHue(h * 360);
    setSat(max === 0 ? 0 : d / max);
    setVal(max);
  }, [color]); // Should probably only run on mount or separate internal/external state, but let's keep it simple

  // Draw circular HSV picker
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const outerR = 95;
    const innerR = 75;
    const sqSize = innerR * 1.3;
    const sqX = cx - sqSize / 2;
    const sqY = cy - sqSize / 2;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Hue ring
    const DEG = Math.PI / 180;
    for (let i = 0; i < 360; i++) {
      const startAngle = (i - 0.7) * DEG;
      const endAngle = (i + 0.7) * DEG;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startAngle, endAngle);
      ctx.arc(cx, cy, innerR, endAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = `hsl(${i}, 100%, 50%)`;
      ctx.fill();
    }

    // SV square
    const hueGrad = ctx.createLinearGradient(sqX, sqY, sqX + sqSize, sqY);
    hueGrad.addColorStop(0, '#fff');
    hueGrad.addColorStop(1, `hsl(${hue}, 100%, 50%)`);
    ctx.fillStyle = hueGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    const darkGrad = ctx.createLinearGradient(sqX, sqY, sqX, sqY + sqSize);
    darkGrad.addColorStop(0, 'rgba(0,0,0,0)');
    darkGrad.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = darkGrad;
    ctx.fillRect(sqX, sqY, sqSize, sqSize);

    // Indicators
    const ringMidR = (outerR + innerR) / 2;
    const hRad = hue * Math.PI / 180;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(hRad) * ringMidR, cy + Math.sin(hRad) * ringMidR, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(sqX + sat * sqSize, sqY + (1 - val) * sqSize, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

  }, [hue, sat, val]);

  const updateColor = (h: number, s: number, v: number) => {
    // HSV to RGB to Hex
    let r, g, b;
    const i = Math.floor((h / 360) * 6);
    const f = (h / 360) * 6 - i;
    const p = v * (1 - s);
    const q = v * (1 - f * s);
    const t = v * (1 - (1 - f) * s);
    switch (i % 6) {
      case 0: r = v, g = t, b = p; break;
      case 1: r = q, g = v, b = p; break;
      case 2: r = p, g = v, b = t; break;
      case 3: r = p, g = q, b = v; break;
      case 4: r = t, g = p, b = v; break;
      case 5: r = v, g = p, b = q; break;
      default: r = 0, g = 0, b = 0; break;
    }
    const toHex = (n: number) => {
      const hex = Math.round(n * 255).toString(16);
      return hex.length === 1 ? "0" + hex : hex;
    };
    onChange(`#${toHex(r)}${toHex(g)}${toHex(b)}`);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);

    if (dist >= 75 && dist <= 95) {
      setIsDraggingRing(true);
      handlePointerMove(e, true, false);
    } else {
      const innerR = 75;
      const sqSize = innerR * 1.3;
      const sqX = cx - sqSize / 2;
      const sqY = cy - sqSize / 2;
      if (x >= sqX && x <= sqX + sqSize && y >= sqY && y <= sqY + sqSize) {
        setIsDraggingSquare(true);
        handlePointerMove(e, false, true);
      }
    }
    
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>, ring = isDraggingRing, square = isDraggingSquare) => {
    if (!ring && !square) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;

    if (ring) {
      let angle = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
      if (angle < 0) angle += 360;
      setHue(angle);
      updateColor(angle, sat, val);
    } else if (square) {
      const innerR = 75;
      const sqSize = innerR * 1.3;
      const sqX = cx - sqSize / 2;
      const sqY = cy - sqSize / 2;
      
      let s = (x - sqX) / sqSize;
      let v = 1 - (y - sqY) / sqSize;
      s = Math.max(0, Math.min(1, s));
      v = Math.max(0, Math.min(1, v));
      
      setSat(s);
      setVal(v);
      updateColor(hue, s, v);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setIsDraggingRing(false);
    setIsDraggingSquare(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div className={popupClassName ?? `absolute top-10 w-72 bg-card border border-border shadow-2xl rounded-xl p-4 z-50 flex flex-col items-center ${side === 'right' ? 'right-0' : 'left-0'}`}>
      {/* Eyedropper button — top right */}
      {onEyedropper && (
        <button
          onClick={onEyedropper}
          title="Pick color from canvas"
          className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors"
        >
          <Pipette className="w-4 h-4" />
        </button>
      )}
      <canvas
        ref={canvasRef}
        width={200}
        height={200}
        className="w-[200px] h-[200px] cursor-crosshair touch-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      />
      
      <div className="w-full mt-4">
        <Input 
          data-testid="input-hex-color"
          value={color}
          onChange={(e) => onChange(e.target.value)}
          className="text-center font-mono text-sm h-8"
        />
      </div>

      {onOpenPalette && (
        <div className="w-full mt-4 flex items-center justify-between">
          <span className="text-xs font-medium text-muted-foreground">New Palette</span>
          <button
            data-testid="button-open-custom-palette"
            className="w-5 h-5 flex items-center justify-center rounded-sm border border-border/50 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
            onClick={onOpenPalette}
            title="Open custom palette"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>
      )}

      {showRecentColors && (
        <div className="w-full mt-4">
          <div className="text-xs font-medium text-muted-foreground mb-2">Recent Colors</div>
          <div className="grid grid-cols-10 grid-rows-2 gap-1">
            {Array.from({ length: 20 }).map((_, i) => {
              const c = recentColors[i];
              return (
                <button
                  key={i}
                  data-testid={`button-recent-color-${i}`}
                  className={`w-5 h-5 rounded-sm border ${c ? 'border-border/50 cursor-pointer hover:ring-1 hover:ring-primary/50' : 'border-border/20 cursor-default'}`}
                  style={{ backgroundColor: c || '#ffffff' }}
                  onClick={() => c && onSelectRecent?.(c)}
                  disabled={!c}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}