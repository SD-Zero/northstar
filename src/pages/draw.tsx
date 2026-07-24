import { useCallback, useEffect, useRef, useState } from "react";
import {
  Paintbrush, Eraser, PaintBucket,
  Undo2, Redo2, Square, Circle, Minus, Layers, ChevronDown, Lock, LockOpen,
  Hand, Waves, Palette, Copy, Pipette, Type, Ruler, FlipHorizontal, FlipVertical, Crop,
  Film, X, ChevronRight, MoreHorizontal, RotateCcw
} from "lucide-react";

function ToolIconFor({ id }: { id: string }) {
  switch (id) {
    case 'brush': return <Paintbrush className="w-4 h-4" />;
    case 'eraser': return <Eraser className="w-4 h-4" />;
    case 'bucket': return <PaintBucket className="w-4 h-4" />;
    case 'transform': return <TransformIcon />;
    case 'lasso': return <LassoIcon />;
    case 'square': return <Square className="w-4 h-4" />;
    case 'circle': return <Circle className="w-4 h-4" />;
    case 'line': return <Minus className="w-4 h-4" />;
    case 'smudge': return <Hand className="w-4 h-4" />;
    case 'blur': return <Waves className="w-4 h-4" />;
    case 'gradient': return <Palette className="w-4 h-4" />;
    case 'liquify': return <Waves className="w-4 h-4 rotate-90" />;
    case 'clone': return <Copy className="w-4 h-4" />;
    case 'eyedropper': return <Pipette className="w-4 h-4" />;
    case 'text': return <Type className="w-4 h-4" />;
    case 'ruler': return <Ruler className="w-4 h-4" />;
    case 'symmetry': return <FlipHorizontal className="w-4 h-4" />;
    case 'crop': return <Crop className="w-4 h-4" />;
    default: return <Paintbrush className="w-4 h-4" />;
  }
}

function LassoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 9a7 6 0 1 0 14 0A7 6 0 0 0 5 9z" />
      <path d="M12 15c-1.5 3-4 5.5-6 6" />
    </svg>
  );
}

function TransformIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="1" strokeDasharray="4 3" />
      <path d="M9 3v18M3 9h18" strokeWidth="1" strokeOpacity="0.5" />
      <circle cx="3" cy="3" r="2" fill="currentColor" stroke="none" />
      <circle cx="21" cy="3" r="2" fill="currentColor" stroke="none" />
      <circle cx="3" cy="21" r="2" fill="currentColor" stroke="none" />
      <circle cx="21" cy="21" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Slider } from "@/components/ui/slider";
import { useToast } from "@/hooks/use-toast";
import { useCanvas } from "@/hooks/use-canvas";
import type { CanvasConfig, NsSavedState, NsPaletteCategory } from "@/App";
import { DEFAULT_BRUSH_SETTINGS } from "@/hooks/use-canvas";
import type { BrushSettings } from "@/hooks/use-canvas";
import { cn } from "@/lib/utils";

import { ColorPicker } from "@/components/color-picker";
import { CustomPalettePanel, createDefaultPaletteCategories } from "@/components/custom-palette-panel";
import { BrushPanel, type CustomBrush, type BrushOverride } from "@/components/brush-panel";
import { LayersPanel, BlendModeDropdown, type LayerData } from "@/components/layers-panel";
import { AnimationDock, type AnimFrame } from "@/components/animation-dock";
import { EffectsFiltersDock } from "@/components/effects-filters-dock";
import { SettingsModal } from "@/components/settings-modal";
import { loadSettings, saveSettings, applySettings, getBackdropStyle, type AppSettings } from "@/lib/settings";
import { getSimpleBrush } from "@/data/simple-brushes";

interface DrawPageProps {
  config: CanvasConfig;
  onNewCanvas: () => void;
  savedState?: NsSavedState | null;
}

type ToolId = 'brush' | 'color' | 'eraser' | 'bucket' | 'transform' | 'lasso' | 'undo' | 'redo' | 'square' | 'circle' | 'line' | 'layers' | 'smudge' | 'blur' | 'gradient' | 'liquify' | 'clone' | 'eyedropper' | 'text' | 'ruler' | 'symmetry' | 'crop';

type BucketSubTool = 'bucket' | 'eraser-bucket' | 'surrounding-fill' | 'surrounding-eraser';

interface LassoState {
  phase: 'idle' | 'drawing' | 'selected';
  points: { x: number; y: number }[];
}

interface TransformState {
  phase: 'idle' | 'active';
  originalData: ImageData | null;
  contentBounds: { x: number; y: number; w: number; h: number } | null;
  tx: number; ty: number;
  scaleX: number; scaleY: number;
  rotation: number;
  activeHandle: string | null;
  dragStart: { mx: number; my: number; initTx: number; initTy: number; initScaleX: number; initScaleY: number; initRot: number } | null;
  isLassoTransform: boolean;
}

// Vertical slider without the colored range fill
function VSlider({ value, min, max, step, onChange, onCommit, className }: {
  value: number; min: number; max: number; step: number;
  onChange: (v: number) => void; onCommit?: () => void; className?: string;
}) {
  return (
    <Slider
      orientation="vertical"
      min={min} max={max} step={step}
      value={[value]}
      onValueChange={(val) => onChange(val[0])}
      onValueCommit={onCommit}
      className={cn("h-28", className)}
      trackClassName="bg-muted/30"
      rangeClassName="bg-transparent"
    />
  );
}

// Clickable number label that becomes an input on tap/click
function EditableNumber({ value, min, max, onChange }: {
  value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState('');

  const startEdit = () => { setRaw(String(value)); setEditing(true); };

  const commit = () => {
    const n = parseInt(raw, 10);
    if (!isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        autoFocus
        value={raw}
        onChange={e => setRaw(e.target.value.replace(/[^0-9]/g, ''))}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
        className="text-[10px] font-mono w-7 text-center bg-transparent border-b border-primary outline-none text-foreground"
        style={{ touchAction: 'auto' }}
      />
    );
  }

  return (
    <span
      className="text-[10px] font-mono text-foreground shrink-0 w-7 text-center cursor-text hover:text-primary transition-colors select-none"
      onClick={startEdit}
      title="Tap to type a value"
    >
      {value}
    </span>
  );
}

// ── Gradient types & constants ───────────────────────────────────────────────
type GradientMode = 'parallel' | 'concentric' | 'radial-line';
interface GradientStop { id: string; color: string; }


// ── Pure gradient pixel builder (no React, used by both preview and apply) ─────
function buildGradientCanvas(
  W: number, H: number, ox: number, oy: number,
  mode: GradientMode, wavelength: number, angle: number,
  phase: number, middle: number, contrast: number,
  stops: GradientStop[]
): HTMLCanvasElement | null {
  const parsedColors = stops.map(s => ({
    r: parseInt(s.color.slice(1, 3), 16),
    g: parseInt(s.color.slice(3, 5), 16),
    b: parseInt(s.color.slice(5, 7), 16),
  }));
  if (parsedColors.length === 0) return null;
  const sampleColor = (t: number) => {
    if (parsedColors.length === 1) return parsedColors[0];
    const idx = t * (parsedColors.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.min(lo + 1, parsedColors.length - 1);
    const f = idx - lo;
    return {
      r: Math.round(parsedColors[lo].r * (1 - f) + parsedColors[hi].r * f),
      g: Math.round(parsedColors[lo].g * (1 - f) + parsedColors[hi].g * f),
      b: Math.round(parsedColors[lo].b * (1 - f) + parsedColors[hi].b * f),
    };
  };
  const midVal = middle / 100, contrastVal = contrast / 100;
  const wl = Math.max(1, wavelength);
  const angleRad = (angle * Math.PI) / 180, phaseVal = phase / 100;
  const applyMiddle = (t: number): number => {
    if (Math.abs(midVal - 0.5) < 0.005) return t;
    if (t <= midVal) return midVal > 0 ? (t / midVal) * 0.5 : 0;
    return midVal < 1 ? 0.5 + ((t - midVal) / (1 - midVal)) * 0.5 : 1;
  };
  const applyContrast = (t: number): number => {
    if (contrastVal <= 0) return t;
    const k = contrastVal * 14;
    const sig = (x: number) => 1 / (1 + Math.exp(-k * (x - 0.5)));
    const lo = sig(0), hi = sig(1);
    return (sig(t) - lo) / (hi - lo);
  };
  const tc = document.createElement('canvas');
  tc.width = W; tc.height = H;
  const tCtx = tc.getContext('2d')!;
  const imageData = tCtx.createImageData(W, H);
  const data = imageData.data;
  const dx = Math.cos(angleRad), dy = Math.sin(angleRad);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let tRaw: number;
      if (mode === 'parallel') {
        tRaw = (((x - ox) * dx + (y - oy) * dy) / wl + phaseVal) % 1;
        if (tRaw < 0) tRaw += 1;
      } else if (mode === 'concentric') {
        tRaw = ((Math.sqrt((x - ox) ** 2 + (y - oy) ** 2) / wl) + phaseVal) % 1;
        if (tRaw < 0) tRaw += 1;
      } else {
        const ang = ((Math.atan2(y - oy, x - ox) - angleRad) * 180 / Math.PI + 720) % 360;
        tRaw = ((ang / wl) + phaseVal) % 1;
        if (tRaw < 0) tRaw += 1;
      }
      let t = applyMiddle(tRaw);
      t = applyContrast(t);
      t = Math.max(0, Math.min(1, t));
      const { r, g, b } = sampleColor(t);
      const i4 = (y * W + x) * 4;
      data[i4] = r; data[i4 + 1] = g; data[i4 + 2] = b; data[i4 + 3] = 255;
    }
  }
  tCtx.putImageData(imageData, 0, 0);
  return tc;
}

export default function DrawPage({ config, onNewCanvas, savedState }: DrawPageProps) {
  const { toast } = useToast();

  // Apply saved settings on mount
  useEffect(() => {
    const s = loadSettings();
    applySettings(s);
    setAppSettings(s);
    setPinnedTools(s.pinnedTools);
    if (s.toolbarTools?.length) setToolbarTools(s.toolbarTools);
  }, []);

  const [activeTool, setActiveTool] = useState<ToolId>('brush');
  const prevToolBeforeEyedropperRef = useRef<ToolId>('brush');
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [brushPanelOpen, setBrushPanelOpen] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);

  const [bucketSubTool, setBucketSubTool] = useState<BucketSubTool>('bucket');
  const [bucketMenuOpen, setBucketMenuOpen] = useState(false);
  const [gradientMode, setGradientMode] = useState<GradientMode>('parallel');
  const [gradientMenuOpen, setGradientMenuOpen] = useState(false);
  const [gradientWavelength, setGradientWavelength] = useState(200);
  const [gradientAngle, setGradientAngle] = useState(0);
  const [gradientPhase, setGradientPhase] = useState(0);
  const [gradientMiddle, setGradientMiddle] = useState(50);
  const [gradientContrast, setGradientContrast] = useState(0);
  const [gradientStops, setGradientStops] = useState<GradientStop[]>([
    { id: 'gs-a', color: '#ff0000' },
    { id: 'gs-b', color: '#0000ff' },
  ]);
  const [gradientBlendMode, setGradientBlendMode] = useState('source-over');
  const [gradientEditMode, setGradientEditMode] = useState(false);
  const [gradientOffsetX, setGradientOffsetX] = useState(() => config.width / 2);
  const [gradientOffsetY, setGradientOffsetY] = useState(() => config.height / 2);
  const [gradientStopPickerIdx, setGradientStopPickerIdx] = useState<number | null>(null);
  const gradientPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const gradientPreviewRafRef = useRef<number | null>(null);

  // ── Symmetry state ───────────────────────────────────────────────────────────
  const [symmetryEnabled, setSymmetryEnabled] = useState(false);
  const [symmetryPanelOpen, setSymmetryPanelOpen] = useState(false);
  const [symmetryVertical, setSymmetryVertical] = useState(true);
  const [symmetryHorizontal, setSymmetryHorizontal] = useState(false);
  const [symmetryAxisX, setSymmetryAxisX] = useState(() => config.width / 2);
  const [symmetryAxisY, setSymmetryAxisY] = useState(() => config.height / 2);
  const [symmetryLocked, setSymmetryLocked] = useState(false);
  const symmetryEnabledRef = useRef(false);
  const symmetryVerticalRef = useRef(true);
  const symmetryHorizontalRef = useRef(false);
  const symmetryAxisXRef = useRef(config.width / 2);
  const symmetryAxisYRef = useRef(config.height / 2);
  useEffect(() => { symmetryEnabledRef.current = symmetryEnabled; }, [symmetryEnabled]);
  useEffect(() => { symmetryVerticalRef.current = symmetryVertical; }, [symmetryVertical]);
  useEffect(() => { symmetryHorizontalRef.current = symmetryHorizontal; }, [symmetryHorizontal]);
  useEffect(() => { symmetryAxisXRef.current = symmetryAxisX; }, [symmetryAxisX]);
  useEffect(() => { symmetryAxisYRef.current = symmetryAxisY; }, [symmetryAxisY]);
  const preSymmetryDataRef = useRef<ImageData | null>(null);
  const [cloneSourcePos, setCloneSourcePos] = useState<{ x: number; y: number } | null>(null);
  const [bucketStrength, setBucketStrength] = useState(0);
  const [bucketExpansion, setBucketExpansion] = useState(0);
  const [bucketGapRecognition, setBucketGapRecognition] = useState(false);
  const [bucketContinuousFilling, setBucketContinuousFilling] = useState(false);
  const [bucketUnderLine, setBucketUnderLine] = useState(false);
  const [bucketEdgeFill, setBucketEdgeFill] = useState(false);

  const [isAnimationMode, setIsAnimationMode] = useState(false);
  const [animFrames, setAnimFrames] = useState<AnimFrame[]>([]);
  const animFramesRef = useRef<AnimFrame[]>([]);
  useEffect(() => { animFramesRef.current = animFrames; }, [animFrames]);
  const [currentAnimFrameIdx, setCurrentAnimFrameIdx] = useState(0);
  const currentAnimFrameIdxRef = useRef(0);
  useEffect(() => { currentAnimFrameIdxRef.current = currentAnimFrameIdx; }, [currentAnimFrameIdx]);
  const [animFps, setAnimFps] = useState(12);
  const animFpsRef = useRef(12);
  useEffect(() => { animFpsRef.current = animFps; }, [animFps]);
  const [animPlaying, setAnimPlaying] = useState(false);
  const animPlayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [animMusic, setAnimMusic] = useState<{ name: string; objectUrl: string } | null>(null);
  const [animMusicOffset, setAnimMusicOffset] = useState(0);
  const [animFrameThumbs, setAnimFrameThumbs] = useState<Record<string, string>>({});
  const [onionSkinEnabled, setOnionSkinEnabled] = useState(false);
  const [onionSkinOpacity, setOnionSkinOpacity] = useState(35);
  const animAudioCtxRef = useRef<AudioContext | null>(null);
  const animAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const animAudioBufRef = useRef<AudioBuffer | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [extraToolsOpen, setExtraToolsOpen] = useState(false);
  const [toolbarEditMode, setToolbarEditMode] = useState(false);
  const DEFAULT_TOOLBAR_TOOLS = ['brush', 'color', 'eraser', 'bucket', 'transform', 'lasso'];
  const [toolbarTools, setToolbarTools] = useState<string[]>(DEFAULT_TOOLBAR_TOOLS);
  const toolbarDragRef = useRef<{ id: string; startX: number; curOverId: string | null } | null>(null);
  const [toolbarDragId, setToolbarDragId] = useState<string | null>(null);
  const [toolbarDragOver, setToolbarDragOver] = useState<string | null>(null);
  const toolbarRowRef = useRef<HTMLDivElement>(null);
  const [effectsDockOpen, setEffectsDockOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadSettings());

  // Text tool state
  const [textPos, setTextPos] = useState<{ x: number; y: number } | null>(null);
  const [textContent, setTextContent] = useState('');
  const [textFont, setTextFont] = useState('Arial');
  const [textSize, setTextSize] = useState(24);
  const [textBold, setTextBold] = useState(false);
  const [textItalic, setTextItalic] = useState(false);
  const [textColor, setTextColor] = useState('#000000');
  const [textOutline, setTextOutline] = useState(false);
  const [textOutlineColor, setTextOutlineColor] = useState('#ffffff');
  const [textOutlineWidth, setTextOutlineWidth] = useState(2);
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('left');
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  // Forward ref so handleOverlayMouseDown (declared early) can call commitText (declared later)
  const commitTextRef = useRef<() => void>(() => {});

  // Topbar pinned tools (from settings)
  const [pinnedTools, setPinnedTools] = useState<string[]>(() => loadSettings().pinnedTools);

  const [brushSize, setBrushSize] = useState(5);
  const [opacity, setOpacity] = useState(100);
  const [sizePreviewing, setSizePreviewing] = useState(false);
  const _defaultFeltTip = getSimpleBrush("Felt tip pen (soft)");
  const [brushType, setBrushType] = useState("Felt tip pen (soft)");
  const [activeBrushTexture, setActiveBrushTexture] = useState<string | null>(_defaultFeltTip?.textureDataUrl ?? null);
  const [activeBrushSpacing, setActiveBrushSpacing] = useState(_defaultFeltTip ? _defaultFeltTip.spacing / 100 : 0.12);

  const [currentColor, setCurrentColor] = useState("#000000");
  const [recentColors, setRecentColors] = useState<string[]>([]);

  // Custom palette (floating window: categories of saved colors)
  const [paletteCategories, setPaletteCategories] = useState<NsPaletteCategory[]>(() => createDefaultPaletteCategories());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteLocked, setPaletteLocked] = useState(false);
  const [palettePos, setPalettePos] = useState({ x: 72, y: 56 });
  const [paletteEditMode, setPaletteEditMode] = useState(false);
  const paletteCategoriesRef = useRef(paletteCategories);
  const paletteOpenRef = useRef(paletteOpen);
  const paletteLockedRef = useRef(paletteLocked);
  const palettePosRef = useRef(palettePos);
  useEffect(() => { paletteCategoriesRef.current = paletteCategories; }, [paletteCategories]);
  useEffect(() => { paletteOpenRef.current = paletteOpen; }, [paletteOpen]);
  useEffect(() => { paletteLockedRef.current = paletteLocked; }, [paletteLocked]);
  useEffect(() => { palettePosRef.current = palettePos; }, [palettePos]);
  const paletteMounted = useRef(false);
  useEffect(() => {
    if (!paletteMounted.current) { paletteMounted.current = true; return; }
    scheduleAutosave();
  }, [paletteCategories, paletteOpen, paletteLocked, palettePos]); // eslint-disable-line react-hooks/exhaustive-deps

  // Custom brushes + per-brush settings — persisted globally in localStorage so they
  // survive page reloads / browser restarts and are available across all drawings.
  const [customBrushes, setCustomBrushes] = useState<CustomBrush[]>(() => {
    try {
      const raw = localStorage.getItem('northstar-custom-brushes');
      return raw ? (JSON.parse(raw) as CustomBrush[]) : [];
    } catch { return []; }
  });
  const [brushOverrides, setBrushOverrides] = useState<Record<string, BrushOverride>>(() => {
    try {
      const raw = localStorage.getItem('northstar-brush-overrides');
      if (raw) return JSON.parse(raw) as Record<string, BrushOverride>;
    } catch { /* ignore */ }
    return _defaultFeltTip?.defaults ? { "Felt tip pen (soft)": _defaultFeltTip.defaults } : {};
  });

  useEffect(() => {
    try { localStorage.setItem('northstar-custom-brushes', JSON.stringify(customBrushes)); } catch { /* ignore */ }
  }, [customBrushes]);
  useEffect(() => {
    try { localStorage.setItem('northstar-brush-overrides', JSON.stringify(brushOverrides)); } catch { /* ignore */ }
  }, [brushOverrides]);

  // Viewport transform state
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [canvasLocked, setCanvasLocked] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const panXRef = useRef(0);
  const panYRef = useRef(0);
  const rotationRef = useRef(0);
  const lockedRef = useRef(false);

  useEffect(() => { zoomRef.current = zoom; }, [zoom]);
  useEffect(() => { panXRef.current = panX; }, [panX]);
  useEffect(() => { panYRef.current = panY; }, [panY]);
  useEffect(() => { rotationRef.current = rotation; }, [rotation]);
  useEffect(() => { lockedRef.current = canvasLocked; }, [canvasLocked]);

  const defaultLayers: LayerData[] = [
    { id: 'bg-layer', name: 'Background', visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100, isBackground: true, locked: false },
    { id: 'layer-1', name: 'Layer 1', visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100 },
  ];
  const [layers, setLayers] = useState<LayerData[]>(defaultLayers);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const layersRef = useRef(layers);
  useEffect(() => { layersRef.current = layers; }, [layers]);
  const [activeLayerId, setActiveLayerId] = useState('layer-1');
  const activeLayerIdRef = useRef('layer-1');
  useEffect(() => { activeLayerIdRef.current = activeLayerId; }, [activeLayerId]);
  const layerCanvasesRef = useRef<Record<string, HTMLCanvasElement | null>>({});
  const canvasDataToRestoreRef = useRef<Record<string, string> | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const compositeCanvasRef = useRef<HTMLCanvasElement>(null);
  const onionCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);

  const lassoRef = useRef<LassoState>({ phase: 'idle', points: [] });
  const transformRef = useRef<TransformState>({ phase: 'idle', originalData: null, contentBounds: null, tx: 0, ty: 0, scaleX: 1, scaleY: 1, rotation: 0, activeHandle: null, dragStart: null, isLassoTransform: false });
  const [lassoPhase, setLassoPhase] = useState<'idle' | 'drawing' | 'selected'>('idle');
  const [transformPhase, setTransformPhase] = useState<'idle' | 'active'>('idle');
  const preStrokeDataRef = useRef<ImageData | null>(null);

  // ── Gesture system ───────────────────────────────────────────────────────────
  const pinchRef = useRef<{ active: boolean; dist: number; midX: number; midY: number; angle: number }>({
    active: false, dist: 0, midX: 0, midY: 0, angle: 0
  });
  const [isPinching, setIsPinching] = useState(false);
  // Ref to the active LayerCanvas's cancelStroke function so the native pinch handler
  // (which can't wait for a React re-render) can synchronously undo a partial stroke.
  const cancelActiveStrokeRef = useRef<(() => void) | null>(null);
  const cloneResetRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const getDist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const getMid = (t: TouchList, r: DOMRect) => ({
      x: (t[0].clientX + t[1].clientX) / 2 - r.left,
      y: (t[0].clientY + t[1].clientY) / 2 - r.top,
    });
    const getAngle = (t: TouchList) => Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX);

    const onTouchStart = (e: TouchEvent) => {
      if (lockedRef.current || e.touches.length < 2) return;
      e.preventDefault();
      // Cancel any in-progress stroke synchronously before React can re-render.
      // Without this, the dot placed by the first finger survives the pinch transition.
      cancelActiveStrokeRef.current?.();
      const rect = el.getBoundingClientRect();
      const m = getMid(e.touches, rect);
      pinchRef.current = { active: true, dist: getDist(e.touches), midX: m.x, midY: m.y, angle: getAngle(e.touches) };
      setIsPinching(true);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!pinchRef.current.active || lockedRef.current || e.touches.length < 2) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const vCX = rect.width / 2, vCY = rect.height / 2;
      const newDist = getDist(e.touches);
      const { x: newMidX, y: newMidY } = getMid(e.touches, rect);
      const newAngle = getAngle(e.touches);
      const oldZoom = zoomRef.current;
      const newZoom = Math.max(0.05, Math.min(16, oldZoom * (newDist / pinchRef.current.dist)));
      const newPanX = newMidX - vCX - (pinchRef.current.midX - vCX - panXRef.current) * (newZoom / oldZoom);
      const newPanY = newMidY - vCY - (pinchRef.current.midY - vCY - panYRef.current) * (newZoom / oldZoom);
      const newRotation = rotationRef.current + (newAngle - pinchRef.current.angle) * (180 / Math.PI);
      zoomRef.current = newZoom; panXRef.current = newPanX; panYRef.current = newPanY; rotationRef.current = newRotation;
      setZoom(newZoom); setPanX(newPanX); setPanY(newPanY); setRotation(newRotation);
      pinchRef.current = { active: true, dist: newDist, midX: newMidX, midY: newMidY, angle: newAngle };
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) { pinchRef.current.active = false; setIsPinching(false); }
    };

    const onWheel = (e: WheelEvent) => {
      if (lockedRef.current) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const vCX = rect.width / 2, vCY = rect.height / 2;
      const midX = e.clientX - rect.left, midY = e.clientY - rect.top;
      if (e.ctrlKey || e.metaKey) {
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        const oldZoom = zoomRef.current;
        const newZoom = Math.max(0.05, Math.min(16, oldZoom * factor));
        const newPanX = midX - vCX - (midX - vCX - panXRef.current) * (newZoom / oldZoom);
        const newPanY = midY - vCY - (midY - vCY - panYRef.current) * (newZoom / oldZoom);
        zoomRef.current = newZoom; panXRef.current = newPanX; panYRef.current = newPanY;
        setZoom(newZoom); setPanX(newPanX); setPanY(newPanY);
      } else {
        panXRef.current += e.shiftKey ? -e.deltaY : -e.deltaX;
        panYRef.current += e.shiftKey ? 0 : -e.deltaY;
        setPanX(panXRef.current); setPanY(panYRef.current);
      }
    };

    let mmDrag: { sx: number; sy: number; spx: number; spy: number } | null = null;
    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 1 && !lockedRef.current) {
        e.preventDefault();
        mmDrag = { sx: e.clientX, sy: e.clientY, spx: panXRef.current, spy: panYRef.current };
      }
    };
    const onMouseMove = (e: MouseEvent) => {
      if (mmDrag) {
        panXRef.current = mmDrag.spx + (e.clientX - mmDrag.sx);
        panYRef.current = mmDrag.spy + (e.clientY - mmDrag.sy);
        setPanX(panXRef.current); setPanY(panYRef.current);
      }
    };
    const onMouseUp = (e: MouseEvent) => { if (e.button === 1) mmDrag = null; };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('mousedown', onMouseDown);
    el.addEventListener('mousemove', onMouseMove);
    el.addEventListener('mouseup', onMouseUp);

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('mousedown', onMouseDown);
      el.removeEventListener('mousemove', onMouseMove);
      el.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // ── Fit canvas to viewport on first load ─────────────────────────────────────
  // Without this, zoom starts at 1 (100%) so large canvases appear extremely
  // zoomed in and the user has to pinch-out just to see the whole canvas.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    // Use a short delay so the DOM has finished laying out and we get real dimensions
    const id = setTimeout(() => {
      const { width: vw, height: vh } = el.getBoundingClientRect();
      if (!vw || !vh) return;
      const padding = 48;
      const fitZoom = Math.min(
        (vw - padding * 2) / config.width,
        (vh - padding * 2) / config.height,
        1 // never zoom in past 100%
      );
      const clamped = Math.max(0.05, fitZoom);
      if (Math.abs(clamped - 1) > 0.01) {
        // Slightly zoomed out — fits the whole canvas with breathing room
        setZoom(clamped);
        zoomRef.current = clamped;
      }
    }, 50);
    return () => clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally run once on mount only

  // ── Overlay helpers ──────────────────────────────────────────────────────────
  const getOverlayCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = overlayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round((e.clientX - rect.left) * canvas.width / rect.width),
      y: Math.round((e.clientY - rect.top) * canvas.height / rect.height),
    };
  };

  const pointInPolygon = (px: number, py: number, pts: { x: number; y: number }[]) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  };

  const commitLasso = useCallback(() => {
    lassoRef.current = { phase: 'idle', points: [] };
    setLassoPhase('idle');
    overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
  }, [config.width, config.height]);

  const commitTransform = useCallback(() => {
    const t = transformRef.current;
    if (t.phase === 'active' && t.originalData && t.contentBounds) {
      const ac = layerCanvasesRef.current[activeLayerId];
      if (ac) {
        const { x, y, w: bw, h: bh } = t.contentBounds;
        const cx = x + bw / 2; const cy = y + bh / 2;
        const temp = document.createElement('canvas');
        temp.width = ac.width; temp.height = ac.height;
        temp.getContext('2d')!.putImageData(t.originalData, 0, 0);
        const ctx = ac.getContext('2d')!;
        // Do NOT clearRect here — the layer already has the correct background:
        // lasso mode: layer has a hole where the selection was
        // full mode: layer was fully cleared in activateTransform
        ctx.save();
        ctx.translate(cx + t.tx, cy + t.ty);
        ctx.rotate(t.rotation * Math.PI / 180);
        ctx.scale(t.scaleX, t.scaleY);
        ctx.translate(-cx, -cy);
        ctx.drawImage(temp, 0, 0);
        ctx.restore();
      }
    }
    transformRef.current = { phase: 'idle', originalData: null, contentBounds: null, tx: 0, ty: 0, scaleX: 1, scaleY: 1, rotation: 0, activeHandle: null, dragStart: null, isLassoTransform: false };
    setTransformPhase('idle');
    overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
    updateThumbnails();
  }, [activeLayerId, config.width, config.height]);

  const cancelTransform = useCallback(() => {
    const t = transformRef.current;
    if (t.phase === 'active' && t.originalData) {
      const ac = layerCanvasesRef.current[activeLayerId];
      if (ac) {
        const ctx = ac.getContext('2d')!;
        const temp = document.createElement('canvas');
        temp.width = ac.width; temp.height = ac.height;
        temp.getContext('2d')!.putImageData(t.originalData, 0, 0);
        if (!t.isLassoTransform) {
          // Full-layer mode: layer was cleared, just draw everything back
          ctx.clearRect(0, 0, ac.width, ac.height);
        }
        // For lasso mode: layer has everything except the hole — drawImage
        // with source-over composites only non-transparent pixels back in.
        // Transparent pixels in originalData (outside lasso) leave layer intact.
        ctx.drawImage(temp, 0, 0);
      }
    }
    transformRef.current = { phase: 'idle', originalData: null, contentBounds: null, tx: 0, ty: 0, scaleX: 1, scaleY: 1, rotation: 0, activeHandle: null, dragStart: null, isLassoTransform: false };
    setTransformPhase('idle');
    overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
    updateThumbnails();
  }, [activeLayerId]);

  const drawLassoOverlay = () => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d')!;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const lasso = lassoRef.current;
    if (lasso.phase === 'idle' || lasso.points.length < 2) return;
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 2;
    ctx.beginPath();
    lasso.points.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    if (lasso.phase === 'selected') ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  const getTransformHandlePositions = (t: TransformState) => {
    if (!t.contentBounds) return null;
    const { x, y, w: bw, h: bh } = t.contentBounds;
    const cx = x + bw / 2; const cy = y + bh / 2;
    const rad = t.rotation * Math.PI / 180;
    const cos = Math.cos(rad); const sin = Math.sin(rad);
    const toC = (lx: number, ly: number) => ({
      x: cx + t.tx + lx * t.scaleX * cos - ly * t.scaleY * sin,
      y: cy + t.ty + lx * t.scaleX * sin + ly * t.scaleY * cos,
    });
    const hw = bw / 2; const hh = bh / 2;
    const tl = toC(-hw, -hh); const tc = toC(0, -hh); const tr = toC(hw, -hh);
    const ml = toC(-hw, 0); const mr = toC(hw, 0);
    const bl = toC(-hw, hh); const bc = toC(0, hh); const br = toC(hw, hh);
    const rot = { x: tc.x - sin * 30, y: tc.y - cos * 30 };
    return { tl, tc, tr, ml, mr, bl, bc, br, rot, cx: cx + t.tx, cy: cy + t.ty };
  };

  const drawTransformOverlay = () => {
    const overlay = overlayCanvasRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d')!;
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    const t = transformRef.current;
    if (t.phase !== 'active' || !t.originalData || !t.contentBounds) return;
    const { x, y, w: bw, h: bh } = t.contentBounds;
    const cx = x + bw / 2; const cy = y + bh / 2;
    const rad = t.rotation * Math.PI / 180;
    const temp = document.createElement('canvas');
    temp.width = overlay.width; temp.height = overlay.height;
    temp.getContext('2d')!.putImageData(t.originalData, 0, 0);
    ctx.save();
    ctx.translate(cx + t.tx, cy + t.ty);
    ctx.rotate(rad);
    ctx.scale(t.scaleX, t.scaleY);
    ctx.translate(-cx, -cy);
    ctx.drawImage(temp, 0, 0);
    ctx.restore();
    const h = getTransformHandlePositions(t)!;
    const corners = [h.tl, h.tr, h.br, h.bl];
    ctx.save();
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    corners.forEach((c, i) => i === 0 ? ctx.moveTo(c.x, c.y) : ctx.lineTo(c.x, c.y));
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    const allHandles = [h.tl, h.tc, h.tr, h.ml, h.mr, h.bl, h.bc, h.br];
    ctx.fillStyle = 'white'; ctx.strokeStyle = '#6495ed'; ctx.lineWidth = 1.5;
    allHandles.forEach(p => { ctx.beginPath(); ctx.rect(p.x - 5, p.y - 5, 10, 10); ctx.fill(); ctx.stroke(); });
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.moveTo(h.tc.x, h.tc.y); ctx.lineTo(h.rot.x, h.rot.y); ctx.stroke();
    ctx.fillStyle = '#6495ed'; ctx.strokeStyle = 'white'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(h.rot.x, h.rot.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  const activateTransform = useCallback((lassoOverride?: { phase: string; points: { x: number; y: number }[] }) => {
    const ac = layerCanvasesRef.current[activeLayerId];
    if (!ac) return;
    const ctx = ac.getContext('2d', { willReadFrequently: true })!;
    const w = ac.width; const h = ac.height;

    const lasso = lassoOverride ?? lassoRef.current;

    if (lasso.phase === 'selected' && lasso.points.length >= 3) {
      // Transform only the lasso-selected area
      const pts = lasso.points;
      const fullData = ctx.getImageData(0, 0, w, h);

      // Build a mask of the lasso area
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w; maskCanvas.height = h;
      const maskCtx = maskCanvas.getContext('2d')!;
      maskCtx.beginPath();
      pts.forEach((p, i) => i === 0 ? maskCtx.moveTo(p.x, p.y) : maskCtx.lineTo(p.x, p.y));
      maskCtx.closePath(); maskCtx.fill();
      const maskData = maskCtx.getImageData(0, 0, w, h);

      // Mask the full layer data to only keep pixels inside lasso
      const selData = new ImageData(new Uint8ClampedArray(fullData.data), w, h);
      for (let i = 0; i < maskData.data.length; i += 4) {
        if (maskData.data[i + 3] === 0) { selData.data[i] = 0; selData.data[i + 1] = 0; selData.data[i + 2] = 0; selData.data[i + 3] = 0; }
      }

      // Compute content bounds within the selection
      let minX = w; let minY = h; let maxX = 0; let maxY = 0; let hasContent = false;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          if (selData.data[(py * w + px) * 4 + 3] > 0) {
            minX = Math.min(minX, px); minY = Math.min(minY, py);
            maxX = Math.max(maxX, px); maxY = Math.max(maxY, py); hasContent = true;
          }
        }
      }
      if (!hasContent) return;

      // Erase only the lasso area from the layer (leave everything else intact)
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.closePath(); ctx.clip(); ctx.clearRect(0, 0, w, h); ctx.restore();

      // Clear the lasso selection (it's now "lifted")
      lassoRef.current = { phase: 'idle', points: [] };
      setLassoPhase('idle');
      overlayCanvasRef.current?.getContext('2d')?.clearRect(0, 0, w, h);

      const contentBounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      transformRef.current = { phase: 'active', originalData: selData, contentBounds, tx: 0, ty: 0, scaleX: 1, scaleY: 1, rotation: 0, activeHandle: null, dragStart: null, isLassoTransform: true };
      setTransformPhase('active');
      drawTransformOverlay();
    } else {
      // No lasso: transform the entire layer content
      const originalData = ctx.getImageData(0, 0, w, h);
      const data = originalData.data;
      let minX = w; let minY = h; let maxX = 0; let maxY = 0; let hasContent = false;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          if (data[(py * w + px) * 4 + 3] > 0) {
            minX = Math.min(minX, px); minY = Math.min(minY, py);
            maxX = Math.max(maxX, px); maxY = Math.max(maxY, py); hasContent = true;
          }
        }
      }
      if (!hasContent) { minX = 0; minY = 0; maxX = w - 1; maxY = h - 1; }
      const contentBounds = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      ctx.clearRect(0, 0, w, h);
      transformRef.current = { phase: 'active', originalData, contentBounds, tx: 0, ty: 0, scaleX: 1, scaleY: 1, rotation: 0, activeHandle: null, dragStart: null, isLassoTransform: false };
      setTransformPhase('active');
      drawTransformOverlay();
    }
  }, [activeLayerId]);

  const applyLassoClip = useCallback((layerId: string) => {
    if (lassoRef.current.phase !== 'selected') return;
    const pts = lassoRef.current.points;
    if (pts.length < 3) return;
    const canvas = layerCanvasesRef.current[layerId];
    const pre = preStrokeDataRef.current;
    if (!canvas || !pre) return;
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width; const h = canvas.height;
    const postData = ctx.getImageData(0, 0, w, h);
    ctx.clearRect(0, 0, w, h);
    const preCanvas = document.createElement('canvas');
    preCanvas.width = w; preCanvas.height = h;
    preCanvas.getContext('2d')!.putImageData(pre, 0, 0);
    ctx.drawImage(preCanvas, 0, 0);
    const postCanvas = document.createElement('canvas');
    postCanvas.width = w; postCanvas.height = h;
    postCanvas.getContext('2d')!.putImageData(postData, 0, 0);
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.clip();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(postCanvas, 0, 0);
    ctx.restore();
    drawLassoOverlay();
  }, []);

  const deleteLassoSelection = useCallback(() => {
    const pts = lassoRef.current.points;
    if (pts.length < 3) return;
    const ac = layerCanvasesRef.current[activeLayerId];
    if (!ac) return;
    const ctx = ac.getContext('2d')!;
    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.clip();
    ctx.clearRect(0, 0, ac.width, ac.height);
    ctx.restore();
    updateThumbnails();
    commitLasso();
  }, [activeLayerId, commitLasso]);

  const duplicateLassoSelection = useCallback(() => {
    const pts = lassoRef.current.points;
    if (pts.length < 3) return;
    const ac = layerCanvasesRef.current[activeLayerId];
    if (!ac) return;
    const w = config.width; const h = config.height;
    const ctx = ac.getContext('2d', { willReadFrequently: true })!;
    const fullData = ctx.getImageData(0, 0, w, h);
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = w; maskCanvas.height = h;
    const maskCtx = maskCanvas.getContext('2d')!;
    maskCtx.beginPath();
    pts.forEach((p, i) => i === 0 ? maskCtx.moveTo(p.x, p.y) : maskCtx.lineTo(p.x, p.y));
    maskCtx.closePath(); maskCtx.fill();
    const maskData = maskCtx.getImageData(0, 0, w, h);
    const copyData = new ImageData(new Uint8ClampedArray(fullData.data), w, h);
    for (let i = 0; i < maskData.data.length; i += 4) {
      if (maskData.data[i + 3] === 0) copyData.data[i + 3] = 0;
    }
    const newId = `layer-${Date.now()}`;
    const newCanvas = document.createElement('canvas');
    newCanvas.width = w; newCanvas.height = h;
    newCanvas.getContext('2d')!.putImageData(copyData, 0, 0);
    layerCanvasesRef.current[newId] = newCanvas;
    setLayers(prev => {
      const idx = prev.findIndex(l => l.id === activeLayerId);
      const next = [...prev];
      next.splice(idx + 1, 0, { id: newId, name: `Layer ${prev.length + 1}`, visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100 });
      return next;
    });
    setActiveLayerId(newId);
    commitLasso();
  }, [activeLayerId, config.width, config.height, commitLasso]);

  const handleOverlayMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'text') {
      if (textPos) { commitTextRef.current(); return; }
      const { x, y } = getOverlayCoords(e);
      setTextPos({ x: Math.round(x), y: Math.round(y) });
      setTextContent('');
      setTimeout(() => textAreaRef.current?.focus(), 30);
      return;
    }
    if (activeTool === 'lasso') {
      const { x, y } = getOverlayCoords(e);
      lassoRef.current = { phase: 'drawing', points: [{ x, y }] };
      setLassoPhase('drawing');
      drawLassoOverlay();
    } else if (activeTool === 'transform') {
      const { x, y } = getOverlayCoords(e);
      const t = transformRef.current;
      if (t.phase !== 'active' || !t.contentBounds) { activateTransform(); return; }
      const h = getTransformHandlePositions(t);
      if (!h) return;
      const RADIUS = 10;
      let hit: string | null = null;
      if (Math.hypot(x - h.rot.x, y - h.rot.y) < RADIUS) hit = 'rot';
      else {
        const namedHandles: [string, { x: number; y: number }][] = [
          ['tl', h.tl], ['tc', h.tc], ['tr', h.tr], ['ml', h.ml], ['mr', h.mr], ['bl', h.bl], ['bc', h.bc], ['br', h.br]
        ];
        for (const [name, pos] of namedHandles) {
          if (Math.hypot(x - pos.x, y - pos.y) < RADIUS) { hit = name; break; }
        }
      }
      if (!hit) {
        const { x: bx, y: by, w: bw, h: bh } = t.contentBounds;
        const cx = bx + bw / 2; const cy = by + bh / 2;
        const rad = t.rotation * Math.PI / 180;
        const cos = Math.cos(rad); const sin = Math.sin(rad);
        const dx = x - (cx + t.tx); const dy = y - (cy + t.ty);
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;
        if (Math.abs(localX) < bw / 2 * Math.abs(t.scaleX) + 10 && Math.abs(localY) < bh / 2 * Math.abs(t.scaleY) + 10) hit = 'move';
        else { commitTransform(); return; }
      }
      transformRef.current = { ...t, activeHandle: hit, dragStart: { mx: x, my: y, initTx: t.tx, initTy: t.ty, initScaleX: t.scaleX, initScaleY: t.scaleY, initRot: t.rotation } };
    }
  };

  const handleOverlayMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'lasso') {
      const { x, y } = getOverlayCoords(e);
      const lasso = lassoRef.current;
      if (lasso.phase === 'drawing') { lassoRef.current = { ...lasso, points: [...lasso.points, { x, y }] }; drawLassoOverlay(); }
    } else if (activeTool === 'transform') {
      const { x, y } = getOverlayCoords(e);
      const t = transformRef.current;
      if (t.phase !== 'active' || !t.activeHandle || !t.dragStart || !t.contentBounds) return;
      const { x: bx, y: by, w: bw, h: bh } = t.contentBounds;
      const cx = bx + bw / 2; const cy = by + bh / 2;
      const hw = bw / 2; const hh = bh / 2;
      const { initTx, initTy, initScaleX, initScaleY, initRot } = t.dragStart;
      const rad = initRot * Math.PI / 180;
      const cos = Math.cos(rad); const sin = Math.sin(rad);
      const toC0 = (lx: number, ly: number) => ({
        x: cx + initTx + lx * initScaleX * cos - ly * initScaleY * sin,
        y: cy + initTy + lx * initScaleX * sin + ly * initScaleY * cos,
      });
      let newTx = t.tx; let newTy = t.ty; let newScaleX = t.scaleX; let newScaleY = t.scaleY; let newRot = t.rotation;
      if (t.activeHandle === 'move') {
        newTx = initTx + (x - t.dragStart.mx);
        newTy = initTy + (y - t.dragStart.my);
      } else if (t.activeHandle === 'rot') {
        const centerX = cx + initTx; const centerY = cy + initTy;
        const initAngle = Math.atan2(t.dragStart.my - centerY, t.dragStart.mx - centerX);
        const newAngle = Math.atan2(y - centerY, x - centerX);
        newRot = initRot + (newAngle - initAngle) * 180 / Math.PI;
      } else {
        const oppLocal: Record<string, [number, number]> = {
          tl: [hw, hh], tc: [0, hh], tr: [-hw, hh],
          ml: [hw, 0], mr: [-hw, 0],
          bl: [hw, -hh], bc: [0, -hh], br: [-hw, -hh],
        };
        const dragLocal: Record<string, [number, number]> = {
          tl: [-hw, -hh], tc: [0, -hh], tr: [hw, -hh],
          ml: [-hw, 0], mr: [hw, 0],
          bl: [-hw, hh], bc: [0, hh], br: [hw, hh],
        };
        const [olx, oly] = oppLocal[t.activeHandle];
        const [dlx, dly] = dragLocal[t.activeHandle];
        const fp = toC0(olx, oly);
        let ex = x; let ey = y;
        if (dlx === 0) {
          const projDir = { x: -sin, y: cos };
          const toCursor = { x: ex - fp.x, y: ey - fp.y };
          const proj = toCursor.x * projDir.x + toCursor.y * projDir.y;
          ex = fp.x + proj * projDir.x; ey = fp.y + proj * projDir.y;
        }
        if (dly === 0) {
          const projDir = { x: cos, y: sin };
          const toCursor = { x: ex - fp.x, y: ey - fp.y };
          const proj = toCursor.x * projDir.x + toCursor.y * projDir.y;
          ex = fp.x + proj * projDir.x; ey = fp.y + proj * projDir.y;
        }
        newTx = (ex + fp.x) / 2 - cx;
        newTy = (ey + fp.y) / 2 - cy;
        const vx = (ex - fp.x) / 2; const vy = (ey - fp.y) / 2;
        if (dlx !== 0) newScaleX = (vx * cos + vy * sin) / dlx;
        if (dly !== 0) newScaleY = (-vx * sin + vy * cos) / dly;
      }
      transformRef.current = { ...t, tx: newTx, ty: newTy, scaleX: newScaleX, scaleY: newScaleY, rotation: newRot };
      drawTransformOverlay();
    }
  };

  const handleOverlayMouseUp = (_e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'lasso') {
      const lasso = lassoRef.current;
      if (lasso.phase === 'drawing' && lasso.points.length > 5) {
        lassoRef.current = { phase: 'selected', points: lasso.points };
        setLassoPhase('selected');
        drawLassoOverlay();
      } else if (lasso.phase === 'drawing') {
        lassoRef.current = { phase: 'idle', points: [] };
        setLassoPhase('idle');
        drawLassoOverlay();
      }
    } else if (activeTool === 'transform') {
      const t = transformRef.current;
      if (t.phase === 'active' && t.activeHandle) {
        transformRef.current = { ...t, activeHandle: null, dragStart: null };
        drawTransformOverlay();
      }
    }
  };

  const handleOverlayMouseLeave = () => {
    if (activeTool === 'lasso' && lassoRef.current.phase === 'drawing' && lassoRef.current.points.length > 5) {
      lassoRef.current = { phase: 'selected', points: lassoRef.current.points };
      setLassoPhase('selected');
      drawLassoOverlay();
    }
  };

  // ── Touch support for overlay (lasso + transform) ────────────────────────────
  const getOverlayCoordsFromTouch = (touch: React.Touch) => {
    const canvas = overlayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round((touch.clientX - rect.left) * canvas.width / rect.width),
      y: Math.round((touch.clientY - rect.top) * canvas.height / rect.height),
    };
  };

  const handleOverlayTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    const { x, y } = getOverlayCoordsFromTouch(e.touches[0]);
    if (activeTool === 'lasso') {
      lassoRef.current = { phase: 'drawing', points: [{ x, y }] };
      setLassoPhase('drawing');
      drawLassoOverlay();
    } else if (activeTool === 'transform') {
      const t = transformRef.current;
      if (t.phase !== 'active' || !t.contentBounds) { activateTransform(); return; }
      const h = getTransformHandlePositions(t);
      if (!h) return;
      // Scale RADIUS to screen pixels so handles are always finger-sized on any zoom level
      const oc = overlayCanvasRef.current!;
      const RADIUS = Math.max(18, 28 * oc.width / oc.getBoundingClientRect().width);
      let hit: string | null = null;
      if (Math.hypot(x - h.rot.x, y - h.rot.y) < RADIUS) hit = 'rot';
      else {
        const namedHandles: [string, { x: number; y: number }][] = [
          ['tl', h.tl], ['tc', h.tc], ['tr', h.tr], ['ml', h.ml], ['mr', h.mr], ['bl', h.bl], ['bc', h.bc], ['br', h.br]
        ];
        for (const [name, pos] of namedHandles) {
          if (Math.hypot(x - pos.x, y - pos.y) < RADIUS) { hit = name; break; }
        }
      }
      if (!hit) {
        const { x: bx, y: by, w: bw, h: bh } = t.contentBounds;
        const cx = bx + bw / 2; const cy = by + bh / 2;
        const rad = t.rotation * Math.PI / 180;
        const cos = Math.cos(rad); const sin = Math.sin(rad);
        const dx = x - (cx + t.tx); const dy = y - (cy + t.ty);
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;
        if (Math.abs(localX) < bw / 2 * Math.abs(t.scaleX) + 14 && Math.abs(localY) < bh / 2 * Math.abs(t.scaleY) + 14) hit = 'move';
        else { commitTransform(); return; }
      }
      transformRef.current = { ...t, activeHandle: hit, dragStart: { mx: x, my: y, initTx: t.tx, initTy: t.ty, initScaleX: t.scaleX, initScaleY: t.scaleY, initRot: t.rotation } };
    }
  };

  const handleOverlayTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length !== 1) return;
    e.preventDefault();
    const { x, y } = getOverlayCoordsFromTouch(e.touches[0]);
    if (activeTool === 'lasso') {
      const lasso = lassoRef.current;
      if (lasso.phase === 'drawing') { lassoRef.current = { ...lasso, points: [...lasso.points, { x, y }] }; drawLassoOverlay(); }
    } else if (activeTool === 'transform') {
      const t = transformRef.current;
      if (t.phase !== 'active' || !t.activeHandle || !t.dragStart || !t.contentBounds) return;
      const { x: bx, y: by, w: bw, h: bh } = t.contentBounds;
      const cx = bx + bw / 2; const cy = by + bh / 2;
      const hw = bw / 2; const hh = bh / 2;
      const { initTx, initTy, initScaleX, initScaleY, initRot } = t.dragStart;
      const rad = initRot * Math.PI / 180;
      const cos = Math.cos(rad); const sin = Math.sin(rad);
      const toC0 = (lx: number, ly: number) => ({
        x: cx + initTx + lx * initScaleX * cos - ly * initScaleY * sin,
        y: cy + initTy + lx * initScaleX * sin + ly * initScaleY * cos,
      });
      let newTx = t.tx; let newTy = t.ty; let newScaleX = t.scaleX; let newScaleY = t.scaleY; let newRot = t.rotation;
      if (t.activeHandle === 'move') {
        newTx = initTx + (x - t.dragStart.mx); newTy = initTy + (y - t.dragStart.my);
      } else if (t.activeHandle === 'rot') {
        const centerX = cx + initTx; const centerY = cy + initTy;
        const initAngle = Math.atan2(t.dragStart.my - centerY, t.dragStart.mx - centerX);
        const newAngle = Math.atan2(y - centerY, x - centerX);
        newRot = initRot + (newAngle - initAngle) * 180 / Math.PI;
      } else {
        const oppLocal: Record<string, [number, number]> = {
          tl: [hw, hh], tc: [0, hh], tr: [-hw, hh], ml: [hw, 0], mr: [-hw, 0],
          bl: [hw, -hh], bc: [0, -hh], br: [-hw, -hh],
        };
        const dragLocal: Record<string, [number, number]> = {
          tl: [-hw, -hh], tc: [0, -hh], tr: [hw, -hh], ml: [-hw, 0], mr: [hw, 0],
          bl: [-hw, hh], bc: [0, hh], br: [hw, hh],
        };
        const [olx, oly] = oppLocal[t.activeHandle];
        const [dlx, dly] = dragLocal[t.activeHandle];
        const fp = toC0(olx, oly);
        let ex = x; let ey = y;
        if (dlx === 0) { const projDir = { x: -sin, y: cos }; const toCursor = { x: ex - fp.x, y: ey - fp.y }; const proj = toCursor.x * projDir.x + toCursor.y * projDir.y; ex = fp.x + proj * projDir.x; ey = fp.y + proj * projDir.y; }
        if (dly === 0) { const projDir = { x: cos, y: sin }; const toCursor = { x: ex - fp.x, y: ey - fp.y }; const proj = toCursor.x * projDir.x + toCursor.y * projDir.y; ex = fp.x + proj * projDir.x; ey = fp.y + proj * projDir.y; }
        newTx = (ex + fp.x) / 2 - cx; newTy = (ey + fp.y) / 2 - cy;
        const vx = (ex - fp.x) / 2; const vy = (ey - fp.y) / 2;
        if (dlx !== 0) newScaleX = (vx * cos + vy * sin) / dlx;
        if (dly !== 0) newScaleY = (-vx * sin + vy * cos) / dly;
      }
      transformRef.current = { ...t, tx: newTx, ty: newTy, scaleX: newScaleX, scaleY: newScaleY, rotation: newRot };
      drawTransformOverlay();
    }
  };

  const handleOverlayTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (activeTool === 'lasso') {
      const lasso = lassoRef.current;
      if (lasso.phase === 'drawing' && lasso.points.length > 5) {
        lassoRef.current = { phase: 'selected', points: lasso.points };
        setLassoPhase('selected');
        drawLassoOverlay();
      } else if (lasso.phase === 'drawing') {
        lassoRef.current = { phase: 'idle', points: [] };
        setLassoPhase('idle');
        drawLassoOverlay();
      }
    } else if (activeTool === 'transform') {
      const t = transformRef.current;
      if (t.phase === 'active' && t.activeHandle) {
        transformRef.current = { ...t, activeHandle: null, dragStart: null };
        drawTransformOverlay();
      }
    }
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lassoRef.current.phase !== 'idle') commitLasso();
        if (transformRef.current.phase === 'active') cancelTransform();
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && lassoRef.current.phase === 'selected') {
        deleteLassoSelection();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [commitLasso, cancelTransform, deleteLassoSelection]);

  const addRecentColor = useCallback((color: string) => {
    setRecentColors(prev => [color, ...prev.filter(c => c !== color)].slice(0, 20));
  }, []);

  // ── Gradient live preview (debounced via rAF) ────────────────────────────────
  const scheduleGradientPreview = useCallback(() => {
    if (gradientPreviewRafRef.current !== null) cancelAnimationFrame(gradientPreviewRafRef.current);
    gradientPreviewRafRef.current = requestAnimationFrame(() => {
      gradientPreviewRafRef.current = null;
      const prev = gradientPreviewCanvasRef.current;
      if (!prev) return;
      const tc = buildGradientCanvas(
        config.width, config.height, gradientOffsetX, gradientOffsetY,
        gradientMode, gradientWavelength, gradientAngle, gradientPhase,
        gradientMiddle, gradientContrast, gradientStops
      );
      const ctx = prev.getContext('2d')!;
      ctx.clearRect(0, 0, config.width, config.height);
      if (tc) ctx.drawImage(tc, 0, 0);
    });
  }, [config.width, config.height, gradientOffsetX, gradientOffsetY, gradientMode, gradientWavelength, gradientAngle, gradientPhase, gradientMiddle, gradientContrast, gradientStops]);

  useEffect(() => {
    if (!gradientMenuOpen || activeTool !== 'gradient') {
      if (gradientPreviewRafRef.current !== null) cancelAnimationFrame(gradientPreviewRafRef.current);
      gradientPreviewCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
      return;
    }
    scheduleGradientPreview();
  }, [gradientMenuOpen, activeTool, scheduleGradientPreview, config.width, config.height]);

  // ── Commit gradient to active layer ─────────────────────────────────────────
  const applyGradient = () => {
    const canvas = layerCanvasesRef.current[activeLayerId];
    if (!canvas) return;
    pushLayerHistory([activeLayerId]);
    const tc = buildGradientCanvas(
      config.width, config.height, gradientOffsetX, gradientOffsetY,
      gradientMode, gradientWavelength, gradientAngle, gradientPhase,
      gradientMiddle, gradientContrast, gradientStops
    );
    if (!tc) return;
    const ctx = canvas.getContext('2d')!;
    ctx.save();
    ctx.globalCompositeOperation = gradientBlendMode as GlobalCompositeOperation;
    ctx.drawImage(tc, 0, 0);
    ctx.restore();
    gradientPreviewCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
    setGradientMenuOpen(false);
    setGradientStopPickerIdx(null);
    updateThumbnails();
    scheduleAutosave();
  };

  // ── Symmetry: apply mirror to canvas after stroke ────────────────────────────
  const applySymmetryToCanvas = useCallback((canvas: HTMLCanvasElement, preData: ImageData) => {
    const ctx = canvas.getContext('2d')!;
    const W = canvas.width, H = canvas.height;
    const curData = ctx.getImageData(0, 0, W, H);
    const pre = preData.data, cur = curData.data;

    const buildDiff = (srcData: Uint8ClampedArray, preD: Uint8ClampedArray): HTMLCanvasElement => {
      const dc = document.createElement('canvas'); dc.width = W; dc.height = H;
      const dctx = dc.getContext('2d')!;
      const id = new ImageData(W, H); const d = id.data;
      for (let i = 0; i < srcData.length; i += 4) {
        if (srcData[i] !== preD[i] || srcData[i+1] !== preD[i+1] || srcData[i+2] !== preD[i+2] || srcData[i+3] !== preD[i+3]) {
          d[i] = srcData[i]; d[i+1] = srcData[i+1]; d[i+2] = srcData[i+2]; d[i+3] = srcData[i+3];
        }
      }
      dctx.putImageData(id, 0, 0);
      return dc;
    };

    if (symmetryVerticalRef.current) {
      const diff = buildDiff(cur, pre);
      ctx.save();
      ctx.translate(symmetryAxisXRef.current * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(diff, 0, 0);
      ctx.restore();
    }
    if (symmetryHorizontalRef.current) {
      const cur2 = ctx.getImageData(0, 0, W, H).data;
      const diff2 = buildDiff(cur2, pre);
      ctx.save();
      ctx.translate(0, symmetryAxisYRef.current * 2);
      ctx.scale(1, -1);
      ctx.drawImage(diff2, 0, 0);
      ctx.restore();
    }
  }, []);

  // ── Symmetry axis handle drag (mouse + touch) ─────────────────────────────────
  const handleSymmetryHandleMouseDown = (e: React.MouseEvent) => {
    if (symmetryLocked) return;
    e.preventDefault(); e.stopPropagation();
    const startMX = e.clientX, startMY = e.clientY;
    const startAX = symmetryAxisX, startAY = symmetryAxisY;
    const onMove = (ev: MouseEvent) => {
      const ddx = ev.clientX - startMX, ddy = ev.clientY - startMY;
      const rad = -rotationRef.current * Math.PI / 180;
      const cdx = (ddx * Math.cos(rad) - ddy * Math.sin(rad)) / zoomRef.current;
      const cdy = (ddx * Math.sin(rad) + ddy * Math.cos(rad)) / zoomRef.current;
      if (symmetryVerticalRef.current) setSymmetryAxisX(Math.max(0, Math.min(config.width, startAX + cdx)));
      if (symmetryHorizontalRef.current) setSymmetryAxisY(Math.max(0, Math.min(config.height, startAY + cdy)));
    };
    const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const handleSymmetryHandleTouchStart = (e: React.TouchEvent) => {
    if (symmetryLocked || e.touches.length !== 1) return;
    e.preventDefault(); e.stopPropagation();
    const touch = e.touches[0];
    const startMX = touch.clientX, startMY = touch.clientY;
    const startAX = symmetryAxisX, startAY = symmetryAxisY;
    const onMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      const ddx = t.clientX - startMX, ddy = t.clientY - startMY;
      const rad = -rotationRef.current * Math.PI / 180;
      const cdx = (ddx * Math.cos(rad) - ddy * Math.sin(rad)) / zoomRef.current;
      const cdy = (ddx * Math.sin(rad) + ddy * Math.cos(rad)) / zoomRef.current;
      if (symmetryVerticalRef.current) setSymmetryAxisX(Math.max(0, Math.min(config.width, startAX + cdx)));
      if (symmetryHorizontalRef.current) setSymmetryAxisY(Math.max(0, Math.min(config.height, startAY + cdy)));
    };
    const onEnd = () => { window.removeEventListener('touchmove', onMove as any); window.removeEventListener('touchend', onEnd); };
    window.addEventListener('touchmove', onMove as any, { passive: false }); window.addEventListener('touchend', onEnd);
  };

  // ── Gradient handle drag: move origin ────────────────────────────────────────
  const handleGradientRingMouseDown = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const startMX = e.clientX, startMY = e.clientY;
    const startOX = gradientOffsetX, startOY = gradientOffsetY;
    const onMove = (ev: MouseEvent) => {
      const ddx = ev.clientX - startMX, ddy = ev.clientY - startMY;
      const rad = -rotationRef.current * Math.PI / 180;
      const cdx = (ddx * Math.cos(rad) - ddy * Math.sin(rad)) / zoomRef.current;
      const cdy = (ddx * Math.sin(rad) + ddy * Math.cos(rad)) / zoomRef.current;
      setGradientOffsetX(Math.max(0, Math.min(config.width,  startOX + cdx)));
      setGradientOffsetY(Math.max(0, Math.min(config.height, startOY + cdy)));
    };
    const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const handleGradientRingTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    e.preventDefault(); e.stopPropagation();
    const touch = e.touches[0];
    const startMX = touch.clientX, startMY = touch.clientY;
    const startOX = gradientOffsetX, startOY = gradientOffsetY;
    const onMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      const ddx = t.clientX - startMX, ddy = t.clientY - startMY;
      const rad = -rotationRef.current * Math.PI / 180;
      const cdx = (ddx * Math.cos(rad) - ddy * Math.sin(rad)) / zoomRef.current;
      const cdy = (ddx * Math.sin(rad) + ddy * Math.cos(rad)) / zoomRef.current;
      setGradientOffsetX(Math.max(0, Math.min(config.width, startOX + cdx)));
      setGradientOffsetY(Math.max(0, Math.min(config.height, startOY + cdy)));
    };
    const onEnd = () => { window.removeEventListener('touchmove', onMove as any); window.removeEventListener('touchend', onEnd); };
    window.addEventListener('touchmove', onMove as any, { passive: false }); window.addEventListener('touchend', onEnd);
  };

  // ── Gradient handle drag: rotate angle ───────────────────────────────────────
  const handleGradientRotMouseDown = (e: React.MouseEvent) => {
    e.preventDefault(); e.stopPropagation();
    const capturedOX = gradientOffsetX, capturedOY = gradientOffsetY;
    const onMove = (ev: MouseEvent) => {
      const center = canvasToScreen(capturedOX, capturedOY);
      const ang = Math.atan2(ev.clientY - center.y, ev.clientX - center.x);
      setGradientAngle(Math.round(((ang * 180 / Math.PI) + 90 + 360) % 360));
    };
    const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
  };
  const handleGradientRotTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    e.preventDefault(); e.stopPropagation();
    const capturedOX = gradientOffsetX, capturedOY = gradientOffsetY;
    const onMove = (ev: TouchEvent) => {
      if (ev.touches.length !== 1) return;
      const t = ev.touches[0];
      const center = canvasToScreen(capturedOX, capturedOY);
      const ang = Math.atan2(t.clientY - center.y, t.clientX - center.x);
      setGradientAngle(Math.round(((ang * 180 / Math.PI) + 90 + 360) % 360));
    };
    const onEnd = () => { window.removeEventListener('touchmove', onMove as any); window.removeEventListener('touchend', onEnd); };
    window.addEventListener('touchmove', onMove as any, { passive: false }); window.addEventListener('touchend', onEnd);
  };

  // Close color picker when clicking outside it
  useEffect(() => {
    if (!colorPickerOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      const picker = document.querySelector('[data-color-picker]');
      const trigger = document.querySelector('[data-testid="button-tool-color"]');
      if (picker && !picker.contains(target) && trigger && !trigger.contains(target)) {
        setColorPickerOpen(false);
      }
    };
    const t = setTimeout(() => document.addEventListener('mousedown', handler), 0);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', handler); };
  }, [colorPickerOpen]);

  const updateThumbnails = useCallback(() => {
    setThumbnails(() => {
      const t: Record<string, string> = {};
      Object.entries(layerCanvasesRef.current).forEach(([id, canvas]) => {
        if (!canvas) return;
        const th = document.createElement('canvas');
        th.width = 48; th.height = 30;
        th.getContext('2d')?.drawImage(canvas, 0, 0, 48, 30);
        t[id] = th.toDataURL();
      });
      return t;
    });
  }, []);

  // ── Layer-level undo / redo ────────────────────────────────────────────────
  // Tracks structural changes (add/delete/merge/reorder/clear/etc.) separately
  // from the per-layer pixel history in useCanvas. Each entry stores the full
  // layer array + only the canvas pixel data for the layers that actually
  // changed. Metadata-only changes (visibility, opacity, blend mode, name) save
  // an empty canvasSnapshots map — no large ImageData clone needed.
  type LayerHistoryEntry = {
    layers: LayerData[];
    activeLayerId: string;
    canvasSnapshots: Record<string, ImageData>;
  };
  const layerHistoryRef = useRef<LayerHistoryEntry[]>([]);
  const layerRedoStackRef = useRef<LayerHistoryEntry[]>([]);

  // captureLayerSnapshot always reads `layers`/`activeLayerId` from the render
  // closure so it is guaranteed current when called before a setLayers() call.
  const captureLayerSnapshot = (canvasIds: string[]): LayerHistoryEntry => {
    const snapshots: Record<string, ImageData> = {};
    for (const id of canvasIds) {
      const canvas = layerCanvasesRef.current[id];
      if (!canvas) continue;
      const ctx = canvas.getContext('2d');
      if (ctx) snapshots[id] = ctx.getImageData(0, 0, canvas.width, canvas.height);
    }
    return { layers: layers.map(l => ({ ...l })), activeLayerId, canvasSnapshots: snapshots };
  };

  const pushLayerHistory = (canvasIds: string[] = []) => {
    layerHistoryRef.current.push(captureLayerSnapshot(canvasIds));
    if (layerHistoryRef.current.length > 30) layerHistoryRef.current.shift();
    layerRedoStackRef.current = []; // new action clears redo branch
  };

  const applyLayerHistoryEntry = (entry: LayerHistoryEntry) => {
    // Restore pixel data first (may recreate deleted canvases)
    for (const [id, imageData] of Object.entries(entry.canvasSnapshots)) {
      let canvas = layerCanvasesRef.current[id];
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.width = config.width; canvas.height = config.height;
        layerCanvasesRef.current[id] = canvas;
      }
      canvas.getContext('2d')!.putImageData(imageData, 0, 0);
    }
    // Drop canvases that were added after the snapshot (undo of add/duplicate)
    const entryIds = new Set(entry.layers.map(l => l.id));
    for (const id of Object.keys(layerCanvasesRef.current)) {
      if (!entryIds.has(id)) delete layerCanvasesRef.current[id];
    }
    setLayers(entry.layers);
    setActiveLayerId(entry.activeLayerId);
    setTimeout(() => updateThumbnails(), 0);
  };

  const clearLayer = (id: string) => {
    pushLayerHistory([id]);
    const canvas = layerCanvasesRef.current[id];
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const screenToCanvas = useCallback((clientX: number, clientY: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return { x: 0, y: 0 };
    const rect = viewport.getBoundingClientRect();
    const vpCX = rect.left + rect.width / 2;
    const vpCY = rect.top + rect.height / 2;
    let dx = clientX - vpCX - panXRef.current;
    let dy = clientY - vpCY - panYRef.current;
    dx /= zoomRef.current;
    dy /= zoomRef.current;
    const rad = -rotationRef.current * Math.PI / 180;
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
    return {
      x: Math.round(rx + config.width / 2),
      y: Math.round(ry + config.height / 2),
    };
  }, [config.width, config.height]);

  // Inverse of screenToCanvas — canvas pixel coords → window client coords
  const canvasToScreen = useCallback((canvasX: number, canvasY: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return { x: 0, y: 0 };
    const rect = viewport.getBoundingClientRect();
    const vpCX = rect.left + rect.width / 2;
    const vpCY = rect.top + rect.height / 2;
    const rx = canvasX - config.width / 2;
    const ry = canvasY - config.height / 2;
    const rad = rotationRef.current * Math.PI / 180;
    const rotX = rx * Math.cos(rad) - ry * Math.sin(rad);
    const rotY = rx * Math.sin(rad) + ry * Math.cos(rad);
    return {
      x: rotX * zoomRef.current + panXRef.current + vpCX,
      y: rotY * zoomRef.current + panYRef.current + vpCY,
    };
  }, [config.width, config.height]);

  const handleMouseUp = () => {
    if (['brush', 'bucket', 'square', 'circle', 'line'].includes(activeTool)) addRecentColor(currentColor);
  };

  const handleToolClick = (tool: ToolId) => {
    if (tool === 'color') { setColorPickerOpen(!colorPickerOpen); setBrushPanelOpen(false); return; }
    if (tool === 'layers') { setLayersOpen(!layersOpen); return; }
    if (tool === 'brush') {
      if (activeTool === 'brush') { setBrushPanelOpen(!brushPanelOpen); }
      else { if (activeTool === 'transform') commitTransform(); setActiveTool('brush'); setBrushPanelOpen(false); }
      setColorPickerOpen(false); return;
    }
    if (tool === 'bucket') {
      if (activeTool === 'transform') commitTransform();
      setActiveTool('bucket');
      setBucketMenuOpen(true);
      setBrushPanelOpen(false); setColorPickerOpen(false); setGradientMenuOpen(false); return;
    }
    if (tool === 'gradient') {
      if (activeTool === 'transform') commitTransform();
      setActiveTool('gradient');
      setGradientMenuOpen(true);
      setBrushPanelOpen(false); setColorPickerOpen(false); setBucketMenuOpen(false); return;
    }
    if (tool === 'symmetry') {
      const next = !symmetryEnabled;
      setSymmetryEnabled(next);
      setSymmetryPanelOpen(next);
      return;
    }
    if (activeTool === 'transform' && tool !== 'transform') commitTransform();
    if (tool === 'transform') {
      setActiveTool('transform'); setBrushPanelOpen(false); setColorPickerOpen(false);
      setBucketMenuOpen(false); setGradientMenuOpen(false);
      activateTransform();
      return;
    }
    if (tool === 'lasso' && lassoPhase !== 'idle') { commitLasso(); }
    setActiveTool(tool); setBrushPanelOpen(false); setColorPickerOpen(false); setBucketMenuOpen(false); setGradientMenuOpen(false);
  };

  // ── Export ──────────────────────────────────────────────────────────────────
  const compositeToCanvas = (target: HTMLCanvasElement) => {
    const ctx = target.getContext('2d');
    if (!ctx) return;
    // Always use the ref so the animation-frame loop sees the latest state
    const currentLayers = layersRef.current;
    ctx.clearRect(0, 0, config.width, config.height);
    if (config.background !== 'transparent') { ctx.fillStyle = config.background; ctx.fillRect(0, 0, config.width, config.height); }

    // Build an off-screen accumulator for clipping-mask groups.
    // Each "group" = one base layer + all clip layers stacked on top of it.
    // We composite the whole group onto the main ctx at once so blend modes
    // are applied to the group result, not to the partially-composited stack.
    let i = 0;
    while (i < currentLayers.length) {
      const layer = currentLayers[i];
      if (!layer.visible) { i++; continue; }
      const lc = layerCanvasesRef.current[layer.id];
      if (!lc) { i++; continue; }

      // Collect this layer + any clip-mask layers immediately above it
      const group: { layer: typeof layer; canvas: HTMLCanvasElement }[] = [{ layer, canvas: lc }];
      let j = i + 1;
      while (j < currentLayers.length && currentLayers[j].clippingMask) {
        const cl = currentLayers[j];
        const clCanvas = layerCanvasesRef.current[cl.id];
        if (cl.visible && clCanvas) group.push({ layer: cl, canvas: clCanvas });
        j++;
      }

      if (group.length === 1) {
        // No clip layers — draw normally
        const layerAlpha = (layer.opacity ?? 100) / 100;
        ctx.globalAlpha = layerAlpha;
        ctx.globalCompositeOperation = layer.blendMode as GlobalCompositeOperation;
        ctx.drawImage(lc, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else {
        // Composite the clip group onto an off-screen canvas, then draw that
        const groupCanvas = document.createElement('canvas');
        groupCanvas.width = config.width; groupCanvas.height = config.height;
        const gCtx = groupCanvas.getContext('2d')!;

        // Draw the base layer first
        const baseAlpha = (layer.opacity ?? 100) / 100;
        gCtx.globalAlpha = baseAlpha;
        gCtx.globalCompositeOperation = 'source-over';
        gCtx.drawImage(lc, 0, 0);
        gCtx.globalAlpha = 1;

        // For each clip layer: draw it clipped to the base-layer pixels
        for (let k = 1; k < group.length; k++) {
          const { layer: cl, canvas: clCanvas } = group[k];
          const clipOff = document.createElement('canvas');
          clipOff.width = config.width; clipOff.height = config.height;
          const clipCtx = clipOff.getContext('2d')!;
          // Draw clip layer content
          clipCtx.globalAlpha = (cl.opacity ?? 100) / 100;
          clipCtx.globalCompositeOperation = 'source-over';
          clipCtx.drawImage(clCanvas, 0, 0);
          clipCtx.globalAlpha = 1;
          // Restrict to base layer pixels
          clipCtx.globalCompositeOperation = 'destination-in';
          clipCtx.drawImage(lc, 0, 0);
          // Composite onto group canvas with the clip layer's blend mode
          gCtx.globalCompositeOperation = cl.blendMode as GlobalCompositeOperation;
          gCtx.drawImage(clipOff, 0, 0);
          gCtx.globalAlpha = 1;
          gCtx.globalCompositeOperation = 'source-over';
        }

        // Draw the whole group onto the main canvas with the base layer's blend mode
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = layer.blendMode as GlobalCompositeOperation;
        ctx.drawImage(groupCanvas, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }

      i = j;
    }
  };

  const handleExport = (type: 'png' | 'jpeg') => {
    const ec = document.createElement('canvas'); ec.width = config.width; ec.height = config.height;
    compositeToCanvas(ec);
    const dataUrl = ec.toDataURL(type === 'png' ? 'image/png' : 'image/jpeg', 0.92);
    const link = document.createElement("a");
    link.download = `drawing.${type}`; link.href = dataUrl;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  // ── Autosave / .ns helpers ──────────────────────────────────────────────────
  const collectNsState = useCallback((): NsSavedState => {
    const nsLayers = layersRef.current.map(layer => {
      const canvas = layerCanvasesRef.current[layer.id];
      return { ...layer, imageData: canvas ? canvas.toDataURL('image/png') : '' };
    });
    return {
      version: 1, config, layers: nsLayers, activeLayerId: activeLayerIdRef.current,
      customPalette: {
        categories: paletteCategoriesRef.current, open: paletteOpenRef.current,
        locked: paletteLockedRef.current, x: palettePosRef.current.x, y: palettePosRef.current.y,
      },
    };
  }, [config]);

  const scheduleAutosave = useCallback(() => {
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(async () => {
      try {
        // Use toBlob (async) instead of toDataURL (sync) so PNG encoding
        // doesn't block the main thread and freeze/crash the browser tab.
        const dataUrls = await Promise.all(
          layersRef.current.map(layer => new Promise<string>(resolve => {
            const canvas = layerCanvasesRef.current[layer.id];
            if (!canvas) { resolve(''); return; }
            canvas.toBlob(blob => {
              if (!blob) { resolve(''); return; }
              const fr = new FileReader();
              fr.onload = () => resolve(fr.result as string);
              fr.onerror = () => resolve('');
              fr.readAsDataURL(blob);
            }, 'image/png');
          }))
        );
        const nsLayers = layersRef.current.map((layer, i) => ({ ...layer, imageData: dataUrls[i] }));
        const state: NsSavedState = {
          version: 1, config, layers: nsLayers, activeLayerId: activeLayerIdRef.current,
          customPalette: {
            categories: paletteCategoriesRef.current, open: paletteOpenRef.current,
            locked: paletteLockedRef.current, x: palettePosRef.current.x, y: palettePosRef.current.y,
          },
        };
        localStorage.setItem('northstar-autosave', JSON.stringify(state));
      } catch {}
    }, 2500);
  }, [config]);

  const commitText = useCallback(() => {
    if (!textPos || !textContent.trim()) { setTextPos(null); setTextContent(''); return; }
    const canvas = layerCanvasesRef.current[activeLayerIdRef.current];
    if (!canvas) { setTextPos(null); setTextContent(''); return; }
    const ctx = canvas.getContext('2d')!;
    const lines = textContent.split('\n');
    const lineH = textSize * 1.2;
    const fontStr = `${textItalic ? 'italic ' : ''}${textBold ? 'bold ' : ''}${textSize}px "${textFont}"`;
    ctx.save();
    ctx.font = fontStr;
    ctx.textBaseline = 'top';
    ctx.textAlign = textAlign as CanvasTextAlign;
    lines.forEach((line, i) => {
      const ly = textPos.y + i * lineH;
      if (textOutline && textOutlineWidth > 0) {
        ctx.strokeStyle = textOutlineColor;
        ctx.lineWidth = textOutlineWidth * 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(line, textPos.x, ly);
      }
      ctx.fillStyle = textColor;
      ctx.fillText(line, textPos.x, ly);
    });
    ctx.restore();
    updateThumbnails();
    scheduleAutosave();
    setTextPos(null);
    setTextContent('');
  }, [textPos, textContent, textFont, textSize, textBold, textItalic, textColor, textOutline, textOutlineColor, textOutlineWidth, textAlign, updateThumbnails, scheduleAutosave]);
  // Keep the forward ref in sync
  useEffect(() => { commitTextRef.current = commitText; }, [commitText]);

  const handleSaveNs = useCallback(() => {
    const state = collectNsState();
    const blob = new Blob([JSON.stringify(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = 'drawing.north'; link.href = url;
    document.body.appendChild(link); link.click(); document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: 'Saved as drawing.north' });
  }, [collectNsState, toast]);

  // Restore canvas image data from a saved state object
  const applyNsState = useCallback((state: NsSavedState) => {
    const pendingData: Record<string, string> = {};
    state.layers.forEach(l => { if (l.imageData) pendingData[l.id] = l.imageData; });
    canvasDataToRestoreRef.current = pendingData;

    // Immediately restore any layers whose canvases are already mounted (same IDs — no onRef re-fire)
    state.layers.forEach(l => {
      const canvas = layerCanvasesRef.current[l.id];
      const imgData = l.imageData;
      if (canvas && imgData) {
        const img = new Image();
        img.onload = () => {
          const ctx = canvas.getContext('2d');
          if (ctx) { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); }
          if (canvasDataToRestoreRef.current) delete canvasDataToRestoreRef.current[l.id];
          setTimeout(() => updateThumbnails(), 30);
        };
        img.src = imgData;
      }
    });

    let layerMeta = state.layers.map(({ imageData: _, ...l }) => l as LayerData);
    // Ensure the Background layer always exists at index 0
    if (!layerMeta.find(l => l.isBackground)) {
      layerMeta = [{ id: 'bg-layer', name: 'Background', visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100, isBackground: true, locked: false }, ...layerMeta];
    }
    setLayers(layerMeta);
    setActiveLayerId(state.activeLayerId ?? state.layers[0]?.id ?? 'layer-1');

    if (state.customPalette) {
      setPaletteCategories(state.customPalette.categories?.length ? state.customPalette.categories : createDefaultPaletteCategories());
      setPaletteOpen(state.customPalette.open ?? false);
      setPaletteLocked(state.customPalette.locked ?? false);
      setPalettePos({ x: state.customPalette.x ?? 72, y: state.customPalette.y ?? 56 });
    }
  }, [updateThumbnails]);

  // On mount: restore from savedState prop only (passed explicitly via Resume or .ns import)
  useEffect(() => {
    if (savedState) { applyNsState(savedState); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear autosave when New Canvas is chosen (done via onNewCanvas in parent)

  // ── Animation helpers ────────────────────────────────────────────────────────
  const captureLayerSnapshots = useCallback((): Record<string, ImageData> => {
    const snapshots: Record<string, ImageData> = {};
    layersRef.current.forEach(l => {
      const canvas = layerCanvasesRef.current[l.id];
      if (canvas) {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) snapshots[l.id] = ctx.getImageData(0, 0, canvas.width, canvas.height);
      }
    });
    return snapshots;
  }, []);

  const updateCurrentAnimThumb = useCallback(() => {
    const cc = compositeCanvasRef.current;
    const frameId = animFramesRef.current[currentAnimFrameIdxRef.current]?.id;
    if (!cc || !frameId) return;
    const scale = Math.min(116 / config.width, 116 / config.height);
    const tw = Math.max(1, Math.round(config.width * scale));
    const th = Math.max(1, Math.round(config.height * scale));
    const tc = document.createElement('canvas'); tc.width = tw; tc.height = th;
    tc.getContext('2d')?.drawImage(cc, 0, 0, tw, th);
    setAnimFrameThumbs(prev => ({ ...prev, [frameId]: tc.toDataURL('image/png') }));
  }, [config.width, config.height]);

  const enterAnimationMode = useCallback(() => {
    const snapshots = captureLayerSnapshots();
    const frame: AnimFrame = { id: `frame-${Date.now()}`, snapshots };
    const frames = [frame];
    animFramesRef.current = frames;
    setAnimFrames(frames);
    currentAnimFrameIdxRef.current = 0;
    setCurrentAnimFrameIdx(0);
    setIsAnimationMode(true);
    setTimeout(() => updateCurrentAnimThumb(), 50);
  }, [captureLayerSnapshots, updateCurrentAnimThumb]);

  const exitAnimationMode = useCallback(() => {
    if (animPlayTimerRef.current) clearTimeout(animPlayTimerRef.current);
    setAnimPlaying(false);
    try { animAudioSourceRef.current?.stop(); } catch {}
    animAudioSourceRef.current = null;
    try { animAudioCtxRef.current?.close(); } catch {}
    animAudioCtxRef.current = null;
    setIsAnimationMode(false);
    setAnimFrames([]);
    setAnimFrameThumbs({});
  }, []);

  const restoreFrameToCanvases = useCallback((frame: AnimFrame) => {
    layersRef.current.forEach(l => {
      const canvas = layerCanvasesRef.current[l.id];
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const snap = frame.snapshots[l.id];
      if (snap) ctx.putImageData(snap, 0, 0);
    });
  }, []);

  const switchAnimFrame = useCallback((newIdx: number) => {
    const currentFrames = animFramesRef.current;
    const currentIdx = currentAnimFrameIdxRef.current;
    if (newIdx === currentIdx || newIdx < 0 || newIdx >= currentFrames.length) return;

    // Capture current frame
    const snapshots = captureLayerSnapshots();
    const updatedFrames = currentFrames.map((f, i) => i === currentIdx ? { ...f, snapshots } : f);
    animFramesRef.current = updatedFrames;
    setAnimFrames(updatedFrames);

    // Restore next frame
    restoreFrameToCanvases(updatedFrames[newIdx]);
    currentAnimFrameIdxRef.current = newIdx;
    setCurrentAnimFrameIdx(newIdx);
    setTimeout(() => updateThumbnails(), 20);
  }, [captureLayerSnapshots, restoreFrameToCanvases, updateThumbnails]);

  const addAnimFrame = useCallback(() => {
    const currentFrames = animFramesRef.current;
    const currentIdx = currentAnimFrameIdxRef.current;
    const snapshots = captureLayerSnapshots();
    const updatedFrames = currentFrames.map((f, i) => i === currentIdx ? { ...f, snapshots } : f);

    // New blank frame (empty snapshots)
    const newFrame: AnimFrame = { id: `frame-${Date.now()}`, snapshots: {} };
    const newFrames = [...updatedFrames, newFrame];
    const newIdx = newFrames.length - 1;

    animFramesRef.current = newFrames;
    setAnimFrames(newFrames);

    // Clear all canvases for the new frame
    layersRef.current.forEach(l => {
      const canvas = layerCanvasesRef.current[l.id];
      if (canvas) canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    });
    currentAnimFrameIdxRef.current = newIdx;
    setCurrentAnimFrameIdx(newIdx);
    setTimeout(() => { updateThumbnails(); updateCurrentAnimThumb(); }, 20);
  }, [captureLayerSnapshots, updateThumbnails, updateCurrentAnimThumb]);

  const duplicateAnimFrame = useCallback((idx: number) => {
    const currentFrames = animFramesRef.current;
    const currentIdx = currentAnimFrameIdxRef.current;
    const snapshots = captureLayerSnapshots();
    const updatedFrames = currentFrames.map((f, i) => i === currentIdx ? { ...f, snapshots } : f);

    const srcFrame = updatedFrames[idx];
    const dupFrame: AnimFrame = { id: `frame-${Date.now()}`, snapshots: { ...srcFrame.snapshots } };
    const newFrames = [...updatedFrames.slice(0, idx + 1), dupFrame, ...updatedFrames.slice(idx + 1)];
    const newIdx = idx + 1;

    animFramesRef.current = newFrames;
    setAnimFrames(newFrames);

    // Switch to the duplicated frame
    restoreFrameToCanvases(dupFrame);
    currentAnimFrameIdxRef.current = newIdx;
    setCurrentAnimFrameIdx(newIdx);

    // Copy thumb
    const srcThumb = animFrameThumbs[srcFrame.id];
    if (srcThumb) setAnimFrameThumbs(prev => ({ ...prev, [dupFrame.id]: srcThumb }));
    setTimeout(() => updateThumbnails(), 20);
  }, [captureLayerSnapshots, restoreFrameToCanvases, animFrameThumbs, updateThumbnails]);

  const deleteAnimFrame = useCallback((idx: number) => {
    const currentFrames = animFramesRef.current;
    if (currentFrames.length <= 1) return;
    const newFrames = currentFrames.filter((_, i) => i !== idx);
    const newIdx = Math.min(idx, newFrames.length - 1);
    animFramesRef.current = newFrames;
    setAnimFrames(newFrames);
    restoreFrameToCanvases(newFrames[newIdx]);
    currentAnimFrameIdxRef.current = newIdx;
    setCurrentAnimFrameIdx(newIdx);
    setTimeout(() => updateThumbnails(), 20);
  }, [restoreFrameToCanvases, updateThumbnails]);

  // Decode music whenever the source changes
  useEffect(() => {
    animAudioBufRef.current = null;
    if (!animMusic?.objectUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const ctx = new AudioContext();
        const resp = await fetch(animMusic.objectUrl);
        const buf = await resp.arrayBuffer();
        const audioBuf = await ctx.decodeAudioData(buf);
        await ctx.close();
        if (!cancelled) animAudioBufRef.current = audioBuf;
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [animMusic]);

  // Onion skin rendering
  useEffect(() => {
    const oc = onionCanvasRef.current;
    if (!oc) return;
    const ctx = oc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, oc.width, oc.height);
    if (!isAnimationMode || !onionSkinEnabled) return;
    const frames = animFramesRef.current;
    if (frames.length < 2) return;
    const prevIdx = (currentAnimFrameIdx - 1 + frames.length) % frames.length;
    if (prevIdx === currentAnimFrameIdx) return;
    const prevFrame = frames[prevIdx];

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = config.width; fullCanvas.height = config.height;
    const fullCtx = fullCanvas.getContext('2d')!;
    const compCanvas = document.createElement('canvas');
    compCanvas.width = config.width; compCanvas.height = config.height;
    const compCtx = compCanvas.getContext('2d')!;

    layersRef.current.forEach(layer => {
      if (!layer.visible) return;
      const snap = prevFrame.snapshots[layer.id];
      if (!snap) return;
      fullCtx.clearRect(0, 0, fullCanvas.width, fullCanvas.height);
      fullCtx.putImageData(snap, 0, 0);
      compCtx.globalAlpha = (layer.opacity ?? 100) / 100;
      compCtx.globalCompositeOperation = layer.blendMode as GlobalCompositeOperation;
      compCtx.drawImage(fullCanvas, 0, 0);
      compCtx.globalAlpha = 1;
      compCtx.globalCompositeOperation = 'source-over';
    });

    ctx.globalAlpha = onionSkinOpacity / 100;
    ctx.drawImage(compCanvas, 0, 0);
    ctx.globalAlpha = 1;
  }, [isAnimationMode, onionSkinEnabled, onionSkinOpacity, currentAnimFrameIdx, config.width, config.height]);

  const stopAnimPlay = useCallback(() => {
    if (animPlayTimerRef.current) clearTimeout(animPlayTimerRef.current);
    animPlayTimerRef.current = null;
    setAnimPlaying(false);
    // Stop music
    try { animAudioSourceRef.current?.stop(); } catch {}
    animAudioSourceRef.current = null;
    try { animAudioCtxRef.current?.close(); } catch {}
    animAudioCtxRef.current = null;
  }, []);

  const startAnimPlay = useCallback(() => {
    if (animFramesRef.current.length < 2) return;
    setAnimPlaying(true);
    // Start music from offset
    if (animAudioBufRef.current) {
      try {
        const ctx = new AudioContext();
        animAudioCtxRef.current = ctx;
        const source = ctx.createBufferSource();
        source.buffer = animAudioBufRef.current;
        source.loop = true;
        source.connect(ctx.destination);
        source.start(0, animMusicOffset);
        animAudioSourceRef.current = source;
      } catch {}
    }
    const tick = () => {
      const frames = animFramesRef.current;
      const nextIdx = (currentAnimFrameIdxRef.current + 1) % frames.length;
      restoreFrameToCanvases(frames[nextIdx]);
      currentAnimFrameIdxRef.current = nextIdx;
      setCurrentAnimFrameIdx(nextIdx);
      animPlayTimerRef.current = setTimeout(tick, 1000 / animFpsRef.current);
    };
    animPlayTimerRef.current = setTimeout(tick, 1000 / animFpsRef.current);
  }, [restoreFrameToCanvases, animMusicOffset]);

  const handleExportAnimation = useCallback(async (format: 'mp4' | 'webm') => {
    const currentFrames = animFramesRef.current;
    const currentIdx = currentAnimFrameIdxRef.current;

    // Save current frame first
    const currentSnaps = captureLayerSnapshots();
    const allFrames = currentFrames.map((f, i) => i === currentIdx ? { ...f, snapshots: currentSnaps } : f);

    // Create export canvas
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = config.width; exportCanvas.height = config.height;

    const mimeTypes = format === 'mp4'
      ? ['video/mp4;codecs=h264', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mimeType = mimeTypes.find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';
    const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';

    const videoStream = exportCanvas.captureStream(animFps);
    let combinedStream: MediaStream = videoStream;

    if (animMusic) {
      try {
        const audioCtx = new AudioContext();
        const resp = await fetch(animMusic.objectUrl);
        const buf = await resp.arrayBuffer();
        const audioBuf = await audioCtx.decodeAudioData(buf);
        const dest = audioCtx.createMediaStreamDestination();
        const src = audioCtx.createBufferSource();
        src.buffer = audioBuf; src.loop = true; src.connect(dest); src.start(0);
        const audioTrack = dest.stream.getAudioTracks()[0];
        if (audioTrack) combinedStream = new MediaStream([...videoStream.getVideoTracks(), audioTrack]);
      } catch { /* audio mixing failed, export without audio */ }
    }

    const recorder = new MediaRecorder(combinedStream, { mimeType });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `animation.${ext}`; link.href = url;
      document.body.appendChild(link); link.click(); document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast({ title: `Animation saved as ${ext.toUpperCase()}!` });
      // Restore current frame
      restoreFrameToCanvases(allFrames[currentIdx]);
      setTimeout(() => updateThumbnails(), 50);
    };

    recorder.start();
    const frameDuration = 1000 / animFps;
    for (const frame of allFrames) {
      restoreFrameToCanvases(frame);
      compositeToCanvas(exportCanvas);
      await new Promise<void>(r => setTimeout(r, frameDuration));
    }
    recorder.stop();
  }, [captureLayerSnapshots, restoreFrameToCanvases, compositeToCanvas, config.width, config.height, animFps, animMusic, updateThumbnails, toast]);

  const handleSpeedpaint = () => {
    if (isRecording) { mediaRecorderRef.current?.stop(); setIsRecording(false); return; }
    const composite = compositeCanvasRef.current;
    if (!composite) return;
    try {
      const stream = composite.captureStream(24);
      const tryTypes = [
        'video/mp4;codecs=h264', 'video/mp4;codecs=avc1', 'video/mp4',
        'video/webm;codecs=h264', 'video/webm;codecs=vp9', 'video/webm'
      ];
      const mimeType = tryTypes.find(t => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';
      const ext = mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.download = `speedpaint.${ext}`; link.href = url;
        document.body.appendChild(link); link.click(); document.body.removeChild(link);
        URL.revokeObjectURL(url); toast({ title: "Speedpaint saved!" });
      };
      recorder.start(); mediaRecorderRef.current = recorder; setIsRecording(true);
      toast({ title: "Recording speedpaint..." });
    } catch { toast({ title: "Speedpaint not supported in this browser", variant: "destructive" }); }
  };

  // Composite render loop — throttle frame rate for large canvases to prevent lag.
  // 8000×8000 = 64 Mpx → 20 fps. 4K / very large → 30 fps. Smaller → 60 fps.
  // We always composite (no dirty-flag gating) so active strokes are visible in real-time.
  useEffect(() => {
    const totalPixels = config.width * config.height;
    // Minimum ms between composites: 50 (20 fps) for huge, 33 (30 fps) for large, 0 (60 fps) for small
    const minInterval = totalPixels > 20_000_000 ? 50 : totalPixels > 4_000_000 ? 33 : 0;
    let id: number;
    let lastTime = 0;
    const render = (now: number) => {
      const c = compositeCanvasRef.current;
      if (c && (minInterval === 0 || now - lastTime >= minInterval)) {
        compositeToCanvas(c);
        lastTime = now;
      }
      id = requestAnimationFrame(render);
    };
    id = requestAnimationFrame(render);
    return () => cancelAnimationFrame(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.width, config.height, layers, config.background]);

  const undoFnRef = useRef<(() => void) | null>(null);
  const redoFnRef = useRef<(() => void) | null>(null);

  const dispatchUndo = () => {
    if (layerHistoryRef.current.length > 0) {
      // Snapshot full canvas state → redo stack so redo can bring it back
      const allIds = Object.keys(layerCanvasesRef.current);
      layerRedoStackRef.current.push(captureLayerSnapshot(allIds));
      applyLayerHistoryEntry(layerHistoryRef.current.pop()!);
    } else {
      undoFnRef.current?.(); setTimeout(() => updateThumbnails(), 50);
    }
  };
  const dispatchRedo = () => {
    if (layerRedoStackRef.current.length > 0) {
      const allIds = Object.keys(layerCanvasesRef.current);
      layerHistoryRef.current.push(captureLayerSnapshot(allIds));
      applyLayerHistoryEntry(layerRedoStackRef.current.pop()!);
    } else {
      redoFnRef.current?.(); setTimeout(() => updateThumbnails(), 50);
    }
  };

  const handleBrushSelect = (nameOrId: string, texture?: string | null, spacing?: number) => {
    const cb = customBrushes.find(c => c.id === nameOrId);
    if (cb) { setBrushType(cb.id); setActiveBrushTexture(cb.textureDataUrl); setActiveBrushSpacing(cb.spacing / 100); }
    else {
      setBrushType(nameOrId); setActiveBrushTexture(texture ?? null); setActiveBrushSpacing(spacing ?? 0.2);
      // Auto-apply Simple brush defaults if no override exists yet
      const sb = getSimpleBrush(nameOrId);
      if (sb && !brushOverrides[nameOrId]) {
        setBrushOverrides(prev => ({ ...prev, [nameOrId]: sb.defaults }));
      }
    }
    setBrushPanelOpen(false);
  };

  // Build effective BrushSettings from override + defaults
  const getEffectiveBrushSettings = (): BrushSettings => {
    const ov = brushOverrides[brushType] ?? {};
    const base: BrushSettings = { ...DEFAULT_BRUSH_SETTINGS, spacing: activeBrushSpacing * 100 };
    // Apply all fields from override
    const result = { ...base } as BrushSettings;
    const keys = Object.keys(DEFAULT_BRUSH_SETTINGS) as Array<keyof BrushSettings>;
    for (const k of keys) {
      if ((ov as any)[k] !== undefined) (result as any)[k] = (ov as any)[k];
    }
    return result;
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-background overflow-hidden relative">
      {/* Topbar */}
      <header className="h-12 bg-card border-b border-border flex items-center px-2 shrink-0 z-30 shadow-sm relative">
          {/* Layers cluster (extra tools + layers btn) — side controlled by Flipped Sliders/Folder UI */}
          <div style={{ order: appSettings.flippedSlidersFolder ? 0 : 6 }} className="flex items-center">
            {/* Extra tools grid panel */}
            <div className="relative">
              <Button variant="ghost" size="icon"
                className={cn("w-8 h-8 rounded-md", extraToolsOpen && "bg-primary/10 text-primary")}
                onClick={() => { const next = !extraToolsOpen; setExtraToolsOpen(next); if (!next) setToolbarEditMode(false); }}
                title="Extra tools">
                <MoreHorizontal className="w-4 h-4" />
              </Button>
              {extraToolsOpen && (() => {
                const ALL_POSSIBLE_TOOLS = ['brush', 'color', 'eraser', 'bucket', 'transform', 'lasso', 'square', 'circle', 'line', 'smudge', 'blur', 'gradient', 'liquify', 'text', 'ruler', 'symmetry', 'crop'];
                const extraTools = ALL_POSSIBLE_TOOLS.filter(t => !toolbarTools.includes(t));
                const EXTRA_LABELS: Record<string, string> = {
                  brush: 'Brush', color: 'Color', eraser: 'Eraser', bucket: 'Bucket',
                  transform: 'Transform', lasso: 'Lasso',
                  square: 'Rectangle', circle: 'Ellipse', line: 'Line', smudge: 'Smudge',
                  blur: 'Blur', gradient: 'Gradient', liquify: 'Liquify',
                  text: 'Text', ruler: 'Ruler', symmetry: 'Symmetry', crop: 'Crop'
                };
                return (
                  <div className={cn("absolute top-10 bg-card border border-border rounded-xl shadow-2xl z-50 w-52 overflow-hidden", appSettings.flippedSlidersFolder ? "left-0" : "right-0")}>
                    <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/10">
                      <span className="text-[11px] font-semibold text-foreground">Tools</span>
                      <button
                        onClick={() => setToolbarEditMode(v => !v)}
                        className={cn("text-[11px] font-medium px-2.5 py-0.5 rounded-md transition-colors",
                          toolbarEditMode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30")}
                      >
                        {toolbarEditMode ? 'Done' : 'Edit'}
                      </button>
                    </div>
                    {toolbarEditMode && (
                      <div className="px-3 py-1.5 bg-primary/5 border-b border-primary/20">
                        <p className="text-[10px] text-primary/70 leading-tight">Tap below to add to toolbar • Tap toolbar tools to remove • Drag toolbar to reorder</p>
                      </div>
                    )}
                    <div className="p-2 grid grid-cols-4 gap-1 max-h-56 overflow-y-auto">
                      {extraTools.map(tId => (
                        <button key={tId}
                          className={cn(
                            "flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-lg border text-[9px] font-medium transition-all",
                            toolbarEditMode
                              ? "border-primary/40 bg-primary/5 hover:bg-primary/15 text-primary"
                              : "border-border/60 bg-muted/10 text-muted-foreground hover:border-border hover:text-foreground hover:bg-muted/30"
                          )}
                          onClick={() => {
                            if (toolbarEditMode) {
                              setToolbarTools(prev => {
                                const next = [...prev, tId];
                                saveSettings({ ...appSettings, toolbarTools: next, pinnedTools });
                                return next;
                              });
                            } else {
                              handleToolClick(tId as ToolId);
                              setExtraToolsOpen(false);
                            }
                          }}
                        >
                          <ToolIconFor id={tId} />
                          <span className="text-center leading-tight">{EXTRA_LABELS[tId] ?? tId}</span>
                        </button>
                      ))}
                      {extraTools.length === 0 && (
                        <div className="col-span-4 py-4 text-center text-[10px] text-muted-foreground">
                          All tools pinned
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
            <ToolBtn id="layers" icon={<Layers className="w-4 h-4" />} current={layersOpen ? 'layers' : ''} onClick={handleToolClick} />
          </div>
          {/* File menu + toolbar — side controlled by Flipped Topbar */}
          <div style={{ order: appSettings.flippedTopbar ? 7 : 1 }} className="flex items-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-7 gap-0.5 text-xs px-2 mr-2" data-testid="button-file-menu">
              File <ChevronDown className="w-3 h-3 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="text-xs min-w-[160px]">
            <DropdownMenuItem className="text-xs" onClick={() => setSettingsOpen(true)}>Settings</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs" onClick={onNewCanvas}>New Canvas</DropdownMenuItem>
            <DropdownMenuItem className="text-xs" onClick={() => {
              const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
                const url = URL.createObjectURL(file);
                const img = new Image();
                img.onload = () => {
                  const newId = `layer-${Date.now()}`;
                  const newCanvas = document.createElement('canvas');
                  newCanvas.width = config.width; newCanvas.height = config.height;
                  const ctx = newCanvas.getContext('2d')!;
                  const scale = Math.min(config.width / img.width, config.height / img.height, 1);
                  const w = img.width * scale; const h = img.height * scale;
                  ctx.drawImage(img, (config.width - w) / 2, (config.height - h) / 2, w, h);
                  layerCanvasesRef.current[newId] = newCanvas;
                  setLayers(prev => {
                    const idx = prev.findIndex(l => l.id === activeLayerId);
                    const next = [...prev];
                    next.splice(idx + 1, 0, { id: newId, name: file.name.replace(/\.[^.]+$/, ''), visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100 });
                    return next;
                  });
                  setActiveLayerId(newId);
                  setTimeout(() => updateThumbnails(), 0);
                  URL.revokeObjectURL(url);
                };
                img.src = url;
              };
              input.click();
            }}>Import Image</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs" onClick={() => { setEffectsDockOpen(true); }}>
              Effects / Filters
            </DropdownMenuItem>
            {isAnimationMode ? (
              <>
                <DropdownMenuItem className="text-xs" onClick={() => handleExportAnimation('mp4')}>Save as .mp4</DropdownMenuItem>
                <DropdownMenuItem className="text-xs" onClick={() => handleExportAnimation('webm')}>Save as .webm</DropdownMenuItem>
              </>
            ) : (
              <>
                <DropdownMenuItem className="text-xs" onClick={() => handleExport('png')}>Save as .png</DropdownMenuItem>
                <DropdownMenuItem className="text-xs" onClick={() => handleExport('jpeg')}>Save as .jpg</DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem className="text-xs" onClick={handleSaveNs}>Save as .north</DropdownMenuItem>
            {!isAnimationMode && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-xs" onClick={handleSpeedpaint}>
                  {isRecording ? "Stop & Save Speedpaint" : "Start Speedpaint"}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-xs gap-2" onClick={() => isAnimationMode ? exitAnimationMode() : enterAnimationMode()}>
              <Film className="w-3.5 h-3.5" />
              {isAnimationMode ? 'Exit Animation Mode' : 'Animation Mode'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Dynamic toolbar tools */}
        <div className="flex items-center gap-0.5" ref={toolbarRowRef}>
          {toolbarTools.map((toolId) => {
            const isDragging = toolbarDragId === toolId;
            const isOver = toolbarDragOver === toolId && toolbarDragId !== toolId;
            const getActiveCurrent = (): string => {
              if (toolId === 'color') return colorPickerOpen ? 'color' : '';
              if (toolId === 'transform') return transformPhase === 'active' ? 'transform' : activeTool;
              if (toolId === 'lasso') return lassoPhase !== 'idle' ? 'lasso' : activeTool;
              if (toolId === 'symmetry') return symmetryEnabled ? 'symmetry' : activeTool;
              return activeTool;
            };
            const icon = toolId === 'color'
              ? <div className="w-5 h-5 rounded-sm border border-white/25 shadow-sm" style={{ background: currentColor }} />
              : <ToolIconFor id={toolId} />;

            return (
              <div
                key={toolId}
                data-toolbar-tool={toolId}
                className={cn("relative shrink-0", isDragging && "opacity-30", isOver && toolbarEditMode && "ring-2 ring-primary/50 rounded-md")}
                onPointerDown={toolbarEditMode ? (e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  toolbarDragRef.current = { id: toolId, startX: e.clientX, curOverId: null };
                  setToolbarDragId(toolId);
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                } : undefined}
                onPointerMove={toolbarEditMode ? (e) => {
                  const ds = toolbarDragRef.current;
                  if (!ds) return;
                  const row = toolbarRowRef.current;
                  if (!row) return;
                  const items = row.querySelectorAll('[data-toolbar-tool]');
                  let foundId: string | null = null;
                  for (const item of items) {
                    const rect = item.getBoundingClientRect();
                    if (e.clientX >= rect.left && e.clientX <= rect.right) {
                      foundId = (item as HTMLElement).dataset.toolbarTool ?? null;
                      break;
                    }
                  }
                  if (foundId !== ds.curOverId) { ds.curOverId = foundId; setToolbarDragOver(foundId); }
                } : undefined}
                onPointerUp={toolbarEditMode ? (e) => {
                  const ds = toolbarDragRef.current;
                  if (!ds) return;
                  (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                  if (ds.curOverId && ds.curOverId !== ds.id) {
                    setToolbarTools(prev => {
                      const fi = prev.indexOf(ds.id), ti = prev.indexOf(ds.curOverId!);
                      if (fi === -1 || ti === -1) return prev;
                      const next = [...prev]; next.splice(fi, 1); next.splice(ti, 0, ds.id);
                      saveSettings({ ...appSettings, toolbarTools: next, pinnedTools });
                      return next;
                    });
                  }
                  toolbarDragRef.current = null; setToolbarDragId(null); setToolbarDragOver(null);
                } : undefined}
              >
                <ToolBtn id={toolId} icon={icon} current={getActiveCurrent()} onClick={toolbarEditMode ? () => {} : handleToolClick} />
                {toolId === 'brush' && brushPanelOpen && !toolbarEditMode && (
                  <BrushPanel
                    activeBrush={brushType} onSelect={handleBrushSelect}
                    className={cn("absolute top-10", appSettings.flippedTopbar ? "right-0" : "left-0")}
                    customBrushes={customBrushes}
                    onAddCustomBrush={(brush) => setCustomBrushes(prev => [...prev, brush])}
                    onDeleteCustomBrush={(id) => {
                      setCustomBrushes(prev => prev.filter(cb => cb.id !== id));
                      if (brushType === id) { setBrushType('Felt tip pen (soft)'); setActiveBrushTexture(_defaultFeltTip?.textureDataUrl ?? null); setActiveBrushSpacing(_defaultFeltTip ? _defaultFeltTip.spacing / 100 : 0.12); }
                    }}
                    brushOverrides={brushOverrides}
                    onUpdateBrushOverride={(name, override) => setBrushOverrides(prev => ({ ...prev, [name]: override }))}
                  />
                )}
                {toolId === 'color' && colorPickerOpen && !toolbarEditMode && (
                  <div data-color-picker>
                    <ColorPicker color={currentColor} onChange={setCurrentColor} recentColors={recentColors}
                      onSelectRecent={(hex) => { setCurrentColor(hex); addRecentColor(hex); setColorPickerOpen(false); }}
                      side={appSettings.flippedTopbar ? 'right' : 'left'}
                      onOpenPalette={() => { setColorPickerOpen(false); setPaletteOpen(true); }}
                      onEyedropper={() => {
                        prevToolBeforeEyedropperRef.current = activeTool === 'color' ? 'brush' : activeTool;
                        setColorPickerOpen(false);
                        setActiveTool('eyedropper');
                      }} />
                  </div>
                )}
                {toolbarEditMode && (
                  <button
                    className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-destructive text-white flex items-center justify-center z-50 shadow-md hover:bg-red-600 transition-colors"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setToolbarTools(prev => {
                        const next = prev.filter(t => t !== toolId);
                        saveSettings({ ...appSettings, toolbarTools: next, pinnedTools });
                        return next;
                      });
                    }}
                  >
                    <X className="w-2 h-2" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
          </div>{/* end file+tools wrapper */}
          {/* Flex spacer */}
          <div style={{ order: 3, flex: 1 }} />
          {/* Right group items — side controlled by Flipped Topbar */}
          <div style={{ order: appSettings.flippedTopbar ? 1 : 5 }} className="flex items-center gap-0.5">
          {isAnimationMode && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30 mr-1 select-none">
              Animation Mode
            </span>
          )}
          <span className="text-[11px] text-muted-foreground font-mono w-10 text-right select-none mr-1">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground"
            onClick={() => { setZoom(1); setPanX(0); setPanY(0); setRotation(0); }} title="Reset view">Reset</Button>
          <div className="w-px h-6 bg-border mx-1" />
          <Button variant="ghost" size="icon"
            className={cn("w-8 h-8 rounded-md", canvasLocked && "bg-primary/20 text-primary ring-1 ring-primary/40")}
            onClick={() => setCanvasLocked(v => !v)}
            title={canvasLocked ? "Unlock canvas" : "Lock canvas"}
            data-testid="button-canvas-lock">
            {canvasLocked ? <Lock className="w-4 h-4" /> : <LockOpen className="w-4 h-4" />}
          </Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 rounded-md" data-testid="button-tool-undo" onClick={dispatchUndo}><Undo2 className="w-4 h-4" /></Button>
          <Button variant="ghost" size="icon" className="w-8 h-8 rounded-md" data-testid="button-tool-redo" onClick={dispatchRedo}><Redo2 className="w-4 h-4" /></Button>
        </div>
      </header>

      {/* Text tool properties bar */}
      {activeTool === 'text' && (
        <div className="h-10 bg-card/95 border-b border-border flex items-center px-3 gap-3 shrink-0 z-20 overflow-x-auto">
          <span className="text-[10px] text-muted-foreground font-medium shrink-0">TEXT</span>
          <div className="w-px h-5 bg-border shrink-0" />
          {/* Font family */}
          <select
            className="h-7 bg-background border border-border rounded text-xs px-1.5 min-w-[110px]"
            value={textFont}
            onChange={e => setTextFont(e.target.value)}
          >
            {['Arial', 'Georgia', 'Courier New', 'Times New Roman', 'Verdana', 'Comic Sans MS', 'Impact', 'Trebuchet MS', 'Palatino', 'Garamond'].map(f => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
          {/* Font size */}
          <input type="number" min={6} max={500} value={textSize} onChange={e => setTextSize(Number(e.target.value))}
            className="h-7 w-14 bg-background border border-border rounded text-xs px-1.5 text-center tabular-nums" />
          <div className="w-px h-5 bg-border shrink-0" />
          {/* Bold/Italic */}
          <button title="Bold" onClick={() => setTextBold(v => !v)}
            className={`h-7 w-7 rounded font-bold text-xs flex items-center justify-center transition-colors ${textBold ? 'bg-primary/20 text-primary' : 'hover:bg-muted/50 text-muted-foreground'}`}>B</button>
          <button title="Italic" onClick={() => setTextItalic(v => !v)}
            className={`h-7 w-7 rounded italic text-xs flex items-center justify-center transition-colors ${textItalic ? 'bg-primary/20 text-primary' : 'hover:bg-muted/50 text-muted-foreground'}`}>I</button>
          <div className="w-px h-5 bg-border shrink-0" />
          {/* Align */}
          {(['left', 'center', 'right'] as const).map(a => (
            <button key={a} title={`Align ${a}`} onClick={() => setTextAlign(a)}
              className={`h-7 w-7 rounded text-[10px] flex items-center justify-center transition-colors ${textAlign === a ? 'bg-primary/20 text-primary' : 'hover:bg-muted/50 text-muted-foreground'}`}>
              {a === 'left' ? '⬛' : a === 'center' ? '⬜' : '▪'}
            </button>
          ))}
          <div className="w-px h-5 bg-border shrink-0" />
          {/* Text color */}
          <label className="flex items-center gap-1.5 cursor-pointer" title="Text color">
            <span className="text-[10px] text-muted-foreground">Color</span>
            <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)}
              className="w-6 h-6 rounded cursor-pointer border border-border bg-transparent p-0" />
          </label>
          {/* Outline */}
          <label className="flex items-center gap-1.5 cursor-pointer">
            <span className="text-[10px] text-muted-foreground">Outline</span>
            <input type="checkbox" checked={textOutline} onChange={e => setTextOutline(e.target.checked)} className="accent-primary" />
          </label>
          {textOutline && (
            <>
              <input type="color" value={textOutlineColor} onChange={e => setTextOutlineColor(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer border border-border bg-transparent p-0" />
              <input type="number" min={1} max={20} value={textOutlineWidth} onChange={e => setTextOutlineWidth(Number(e.target.value))}
                className="h-7 w-12 bg-background border border-border rounded text-xs px-1 text-center tabular-nums" />
            </>
          )}
          {textPos && (
            <>
              <div className="w-px h-5 bg-border shrink-0" />
              <button onClick={commitText}
                className="h-7 px-3 bg-primary text-primary-foreground text-xs rounded hover:bg-primary/90 transition-colors shrink-0">
                Apply
              </button>
              <button onClick={() => { setTextPos(null); setTextContent(''); }}
                className="h-7 px-2 text-xs rounded hover:bg-muted/50 text-muted-foreground transition-colors shrink-0">
                Cancel
              </button>
            </>
          )}
        </div>
      )}

      {/* Main Area */}
      <main className="flex-1 flex overflow-hidden relative">
        {/* Left sidebar — sliders only */}
        <aside className={cn("w-14 bg-card/80 flex flex-col items-center py-3 gap-3 shrink-0 z-10 relative overflow-x-visible", appSettings.flippedSlidersFolder ? "border-l order-last" : "border-r order-first")}>
          {/* Size slider */}
          <div className="flex flex-col items-center gap-1" style={{ minHeight: '9rem' }}>
            <span className="text-[9px] text-muted-foreground uppercase tracking-wider shrink-0">SZ</span>
            <div className="flex-1 flex items-center justify-center w-full">
              <VSlider
                value={brushSize} min={0.1} max={100} step={0.1}
                onChange={(v) => { setBrushSize(v); setSizePreviewing(true); }}
                onCommit={() => setSizePreviewing(false)}
                className="h-24"
              />
            </div>
            <EditableNumber value={brushSize} min={0.1} max={100} onChange={setBrushSize} />
          </div>

          {/* Opacity slider */}
          <div className="flex flex-col items-center gap-1" style={{ minHeight: '9rem' }}>
            <span className="text-[9px] text-muted-foreground uppercase tracking-wider shrink-0">OP</span>
            <div className="flex-1 flex items-center justify-center w-full">
              <VSlider value={opacity} min={0} max={100} step={1} onChange={setOpacity} className="h-24" />
            </div>
            <EditableNumber value={opacity} min={0} max={100} onChange={setOpacity} />
          </div>

          {/* Brush-size preview bubble — positioned in viewport space */}
          {sizePreviewing && (
            <div
              className="absolute left-full ml-3 top-1/3 -translate-y-1/2 pointer-events-none z-50 flex items-center justify-center"
              style={{ width: 56, height: 56 }}
            >
              <div
                className="rounded-full border-2 border-white/70 bg-white/10 shadow-lg backdrop-blur-sm transition-all"
                style={{
                  width: Math.max(4, Math.min(52, brushSize * 0.52)),
                  height: Math.max(4, Math.min(52, brushSize * 0.52)),
                }}
              />
            </div>
          )}
        </aside>

        {/* Lasso action bar */}
        {lassoPhase === 'selected' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 bg-card border border-border rounded-lg shadow-xl px-3 py-1.5 pointer-events-auto">
            <span className="text-[11px] text-muted-foreground font-medium mr-1 select-none">Lasso</span>
            <div className="w-px h-4 bg-border mr-1" />
            <Button size="sm" variant="ghost" className="h-7 text-xs px-2.5" onClick={duplicateLassoSelection}>
              Duplicate to Layer
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs px-2.5 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={deleteLassoSelection}>
              Delete
            </Button>
            <div className="w-px h-4 bg-border mx-1" />
            <Button size="sm" variant="ghost" className="h-7 text-xs px-2.5" onClick={commitLasso}>
              Deselect
            </Button>
          </div>
        )}

        {/* Transform action bar */}
        {transformPhase === 'active' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 bg-card border border-border rounded-lg shadow-xl px-3 py-1.5 pointer-events-auto">
            <span className="text-[11px] text-muted-foreground font-medium mr-1 select-none">Free Transform</span>
            <div className="w-px h-4 bg-border mr-1" />
            <Button size="sm" className="h-7 text-xs px-3 bg-primary text-primary-foreground hover:bg-primary/90" onClick={commitTransform}>
              Apply
            </Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs px-2.5" onClick={cancelTransform}>
              Cancel
            </Button>
          </div>
        )}

        {/* Viewport */}
        <div
          ref={viewportRef}
          className="flex-1 relative overflow-hidden flex items-center justify-center select-none"
          style={{
            ...getBackdropStyle(appSettings.backdropType, appSettings.backdropColor),
            touchAction: 'none'
          }}
        >

          {/* Eyedropper overlay — sits above everything in the viewport, captures clicks to sample canvas color */}
          {activeTool === 'eyedropper' && (
            <div
              className="absolute inset-0"
              style={{ zIndex: 9999, cursor: 'crosshair' }}
              onMouseDown={(e) => {
                const { x, y } = screenToCanvas(e.clientX, e.clientY);
                const cx = Math.max(0, Math.min(Math.round(x), config.width - 1));
                const cy = Math.max(0, Math.min(Math.round(y), config.height - 1));
                const composite = compositeCanvasRef.current;
                if (!composite) return;
                const ctx = composite.getContext('2d');
                if (!ctx) return;
                try {
                  const px = ctx.getImageData(cx, cy, 1, 1).data;
                  const hex = '#' + [px[0], px[1], px[2]].map(v => v.toString(16).padStart(2, '0')).join('');
                  setCurrentColor(hex);
                  addRecentColor(hex);
                } catch { /* canvas may be tainted */ }
                setActiveTool(prevToolBeforeEyedropperRef.current);
              }}
            />
          )}

          {/* Symmetry axis drag handle — fixed position on screen, moves with canvas */}
          {symmetryEnabled && !symmetryLocked && (symmetryVertical || symmetryHorizontal) && (() => {
            const center = canvasToScreen(symmetryAxisX, symmetryAxisY);
            return (
              <div
                style={{ position: 'fixed', left: center.x - 13, top: center.y - 13, width: 26, height: 26, borderRadius: '50%', background: 'rgba(99,179,237,0.92)', border: '2.5px solid white', boxShadow: '0 2px 10px rgba(0,0,0,0.35)', zIndex: 8005, cursor: 'move', pointerEvents: 'auto', touchAction: 'none' }}
                onMouseDown={handleSymmetryHandleMouseDown}
                onTouchStart={handleSymmetryHandleTouchStart}
              />
            );
          })()}

          {/* Gradient canvas handles — ring (move origin) + rotation knob */}
          {gradientMenuOpen && activeTool === 'gradient' && (() => {
            const RING_R = 80;
            const center = canvasToScreen(gradientOffsetX, gradientOffsetY);
            const rotRad = (gradientAngle - 90) * Math.PI / 180;
            const hX = center.x + Math.cos(rotRad) * RING_R;
            const hY = center.y + Math.sin(rotRad) * RING_R;
            return (
              <>
                {/* Draggable ring — move the gradient origin */}
                <div
                  style={{ position: 'fixed', left: center.x - RING_R, top: center.y - RING_R, width: RING_R * 2, height: RING_R * 2, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.85)', boxShadow: '0 0 0 1px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(0,0,0,0.15)', zIndex: 8000, cursor: 'move', pointerEvents: 'auto', touchAction: 'none' }}
                  onMouseDown={handleGradientRingMouseDown}
                  onTouchStart={handleGradientRingTouchStart}
                />
                {/* Centre dot */}
                <div style={{ position: 'fixed', left: center.x - 4, top: center.y - 4, width: 8, height: 8, borderRadius: '50%', background: 'rgba(255,255,255,0.9)', boxShadow: '0 0 0 1px rgba(0,0,0,0.4)', zIndex: 8001, pointerEvents: 'none' }} />
                {/* Rotation knob */}
                <div
                  style={{ position: 'fixed', left: hX - 12, top: hY - 12, width: 24, height: 24, borderRadius: '50%', background: 'rgba(255,255,255,0.95)', border: '1.5px solid rgba(0,0,0,0.2)', boxShadow: '0 2px 6px rgba(0,0,0,0.25)', zIndex: 8002, cursor: 'grab', pointerEvents: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'none' }}
                  onMouseDown={handleGradientRotMouseDown}
                  onTouchStart={handleGradientRotTouchStart}
                >
                  <RotateCcw style={{ width: 13, height: 13, color: '#444' }} />
                </div>
              </>
            );
          })()}

          {/* Gradient stop colour picker popup */}
          {gradientMenuOpen && activeTool === 'gradient' && gradientStopPickerIdx !== null && (
            <div className="absolute z-[300] bottom-4 flex flex-col bg-card border border-border shadow-2xl rounded-xl overflow-hidden" style={{ right: 'calc(18rem + 1.25rem)' }}>
              <div className="flex items-center justify-between px-3 py-2 border-b border-border">
                <span className="text-xs font-semibold text-foreground">Color {gradientStopPickerIdx + 1}</span>
                <button className="text-muted-foreground hover:text-foreground" onClick={() => setGradientStopPickerIdx(null)}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <ColorPicker
                color={gradientStops[gradientStopPickerIdx]?.color ?? '#ffffff'}
                onChange={(hex) => setGradientStops(prev => prev.map((s, i) => i === gradientStopPickerIdx ? { ...s, color: hex } : s))}
                showRecentColors={false}
                popupClassName="w-72 bg-card p-4 flex flex-col items-center"
              />
            </div>
          )}

          {/* Transformable canvas group */}
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            marginTop: -config.height / 2, marginLeft: -config.width / 2,
            width: config.width, height: config.height,
            transformOrigin: '50% 50%',
            transform: `translate(${panX}px, ${panY}px) scale(${zoom}) rotate(${rotation}deg)`,
          }}>
            <div
              className="relative shadow-2xl rounded-sm ring-1 ring-border/50 w-full h-full"
              style={{
                background: config.background === "transparent"
                  ? "repeating-conic-gradient(#555 0% 25%, #444 0% 50%) 0 0 / 20px 20px"
                  : config.background
              }}
              onMouseUp={handleMouseUp}
            >
              <canvas ref={compositeCanvasRef} width={config.width} height={config.height}
                className="absolute inset-0 pointer-events-none" style={{ zIndex: 20 }} />

              {/* Gradient live-preview canvas — CSS mix-blend-mode composites it with the layers below */}
              <canvas
                ref={gradientPreviewCanvasRef}
                width={config.width} height={config.height}
                className="absolute inset-0 pointer-events-none"
                style={{ zIndex: 21, mixBlendMode: gradientBlendMode as any }}
              />

              {/* Onion skin ghost overlay */}
              <canvas ref={onionCanvasRef} width={config.width} height={config.height}
                className="absolute inset-0 pointer-events-none" style={{ zIndex: 25 }} />

              {/* Symmetry axis lines — inside canvas group so they zoom/pan with the canvas */}
              {symmetryEnabled && (symmetryVertical || symmetryHorizontal) && (
                <svg className="absolute inset-0 pointer-events-none" width={config.width} height={config.height} style={{ zIndex: 27 }}>
                  {symmetryVertical && (
                    <line x1={symmetryAxisX} y1={0} x2={symmetryAxisX} y2={config.height}
                      stroke="rgba(99,179,237,0.75)" strokeWidth={1.5} strokeDasharray="10 6" />
                  )}
                  {symmetryHorizontal && (
                    <line x1={0} y1={symmetryAxisY} x2={config.width} y2={symmetryAxisY}
                      stroke="rgba(99,179,237,0.75)" strokeWidth={1.5} strokeDasharray="10 6" />
                  )}
                  {/* Center cross mark */}
                  {symmetryVertical && symmetryHorizontal && (
                    <>
                      <line x1={symmetryAxisX - 8} y1={symmetryAxisY} x2={symmetryAxisX + 8} y2={symmetryAxisY} stroke="rgba(99,179,237,0.9)" strokeWidth={1.5} />
                      <line x1={symmetryAxisX} y1={symmetryAxisY - 8} x2={symmetryAxisX} y2={symmetryAxisY + 8} stroke="rgba(99,179,237,0.9)" strokeWidth={1.5} />
                    </>
                  )}
                </svg>
              )}

              {/* Overlay for lasso/transform */}
              <canvas ref={overlayCanvasRef} width={config.width} height={config.height}
                className="absolute inset-0"
                style={{
                  zIndex: 30,
                  touchAction: 'none',
                  pointerEvents: (['lasso', 'transform'].includes(activeTool) || (activeTool === 'text' && !textPos)) ? 'auto' : 'none',
                  cursor: activeTool === 'lasso' ? 'crosshair' : activeTool === 'transform' ? 'move' : activeTool === 'text' ? 'text' : 'default'
                }}
                onMouseDown={handleOverlayMouseDown}
                onMouseMove={handleOverlayMouseMove}
                onMouseUp={handleOverlayMouseUp}
                onMouseLeave={handleOverlayMouseLeave}
                onTouchStart={handleOverlayTouchStart}
                onTouchMove={handleOverlayTouchMove}
                onTouchEnd={handleOverlayTouchEnd}
              />

              {/* Text input overlay — placed inside the transformable group so it scales with zoom */}
              {activeTool === 'text' && textPos && (
                <div
                  style={{
                    position: 'absolute',
                    left: textPos.x,
                    top: textPos.y,
                    zIndex: 50,
                    pointerEvents: 'all',
                    transformOrigin: '0 0',
                  }}
                  onClick={e => e.stopPropagation()}
                >
                  <textarea
                    ref={textAreaRef}
                    autoFocus
                    value={textContent}
                    onChange={e => setTextContent(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Escape') { setTextPos(null); setTextContent(''); }
                      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitText(); }
                      e.stopPropagation();
                    }}
                    onBlur={commitText}
                    style={{
                      background: 'rgba(0,0,0,0.08)',
                      border: '1.5px dashed rgba(255,255,255,0.6)',
                      color: textColor,
                      font: `${textItalic ? 'italic ' : ''}${textBold ? 'bold ' : ''}${textSize}px "${textFont}"`,
                      minWidth: 80,
                      minHeight: textSize * 1.3,
                      resize: 'both',
                      outline: 'none',
                      padding: 3,
                      lineHeight: 1.2,
                      caretColor: textColor,
                      borderRadius: 2,
                      textAlign: textAlign,
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              )}

              {layers.map((layer) => (
                <LayerCanvas
                  key={layer.id}
                  layer={layer}
                  isActive={layer.id === activeLayerId && layer.type !== 'folder'}
                  config={config}
                  tool={activeTool}
                  color={currentColor}
                  brushSize={brushSize}
                  opacity={opacity}
                  brushType={brushType}
                  customBrushTexture={activeBrushTexture}
                  customBrushSpacing={activeBrushSpacing}
                  brushSettings={getEffectiveBrushSettings()}
                  alphaLock={layer.alphaLock}
                  isPinching={isPinching}
                  cancelStrokeRef={layer.id === activeLayerId ? cancelActiveStrokeRef : undefined}
                  onUndoRef={layer.id === activeLayerId ? (fn) => { undoFnRef.current = fn; } : undefined}
                  onRedoRef={layer.id === activeLayerId ? (fn) => { redoFnRef.current = fn; } : undefined}
                  coordTransform={screenToCanvas}
                  bucketSubTool={bucketSubTool}
                  bucketStrength={bucketStrength}
                  bucketExpansion={bucketExpansion}
                  bucketGapRecognition={bucketGapRecognition}
                  bucketContinuousFilling={bucketContinuousFilling}
                  bucketUnderLine={bucketUnderLine}
                  bucketEdgeFill={bucketEdgeFill}
                  onCloneSourceChange={layer.id === activeLayerId ? (pos) => setCloneSourcePos(pos) : undefined}
                  onCloneResetRef={layer.id === activeLayerId ? cloneResetRef : undefined}
                  symmetryConfig={symmetryEnabledRef ? { enabledRef: symmetryEnabledRef, verticalRef: symmetryVerticalRef, horizontalRef: symmetryHorizontalRef, axisXRef: symmetryAxisXRef, axisYRef: symmetryAxisYRef } : undefined}
                  onRef={(canvas) => {
                    layerCanvasesRef.current[layer.id] = canvas;
                    const imgData = canvasDataToRestoreRef.current?.[layer.id];
                    if (imgData && canvas) {
                      const img = new Image();
                      img.onload = () => {
                        canvas.getContext('2d')?.drawImage(img, 0, 0);
                        delete canvasDataToRestoreRef.current![layer.id];
                        setTimeout(() => updateThumbnails(), 30);
                      };
                      img.src = imgData;
                    } else if (canvas && layer.isBackground && !imgData) {
                      // Fill background layer with canvas background color on first creation
                      const ctx = canvas.getContext('2d');
                      if (ctx && config.background !== 'transparent') {
                        ctx.fillStyle = config.background;
                        ctx.fillRect(0, 0, config.width, config.height);
                      }
                    }
                  }}
                  onGetLassoPoints={() => lassoRef.current.phase === 'selected' ? lassoRef.current.points : null}
                  onBeforeStroke={() => {
                    if (lassoRef.current.phase === 'selected') {
                      const ac = layerCanvasesRef.current[activeLayerId];
                      if (ac) preStrokeDataRef.current = ac.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, ac.width, ac.height) ?? null;
                    }
                    if (symmetryEnabledRef.current) {
                      const ac = layerCanvasesRef.current[activeLayerId];
                      if (ac) preSymmetryDataRef.current = ac.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, ac.width, ac.height) ?? null;
                    } else {
                      preSymmetryDataRef.current = null;
                    }
                  }}
                  onStrokeEnd={() => {
                    addRecentColor(currentColor);
                    if (lassoRef.current.phase === 'selected') applyLassoClip(activeLayerId);
                    // Post-stroke pixel-diff symmetry only for non-stamp tools (shapes, gradient).
                    // Brush/eraser/symmetry apply mirroring live during stamping.
                    const isStampTool = ['brush', 'eraser', 'symmetry', 'smudge', 'blur', 'clone'].includes(activeTool);
                    if (symmetryEnabledRef.current && preSymmetryDataRef.current && !isStampTool) {
                      const ac = layerCanvasesRef.current[activeLayerId];
                      if (ac) applySymmetryToCanvas(ac, preSymmetryDataRef.current);
                    }
                    preSymmetryDataRef.current = null;
                    updateThumbnails();
                    scheduleAutosave();
                    if (isAnimationMode) setTimeout(() => updateCurrentAnimThumb(), 30);
                    // Any new canvas stroke invalidates stale layer-level redo.
                    layerRedoStackRef.current = [];
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Bucket tool menu */}
        {bucketMenuOpen && activeTool === 'bucket' && (
          <div className="absolute bottom-4 right-4 z-40 w-60 bg-card border border-border rounded-xl shadow-2xl p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">Fill Options</span>
              <button className="text-muted-foreground hover:text-foreground" onClick={() => setBucketMenuOpen(false)}><X className="w-3.5 h-3.5" /></button>
            </div>

            <div className="grid grid-cols-2 gap-1">
              {([
                { id: 'bucket', label: 'Bucket' },
                { id: 'eraser-bucket', label: 'Eraser Bucket' },
                { id: 'surrounding-fill', label: 'Surrounding Fill' },
                { id: 'surrounding-eraser', label: 'Surrounding Eraser' },
              ] as { id: BucketSubTool; label: string }[]).map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setBucketSubTool(id)}
                  className={cn(
                    "px-2 py-1.5 text-[11px] rounded-md border transition-colors text-left",
                    bucketSubTool === id
                      ? "bg-primary/15 border-primary/40 text-primary font-medium"
                      : "bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40"
                  )}
                >{label}</button>
              ))}
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-muted-foreground">Tolerance</span>
                <span className="text-[11px] font-mono">{bucketStrength}%</span>
              </div>
              <Slider min={0} max={100} step={1} value={[bucketStrength]} onValueChange={([v]) => setBucketStrength(v)}
                trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-muted-foreground">Expansion</span>
                <span className="text-[11px] font-mono">{bucketExpansion}px</span>
              </div>
              <Slider min={0} max={20} step={1} value={[bucketExpansion]} onValueChange={([v]) => setBucketExpansion(v)}
                trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
            </div>

            <div className="flex flex-col gap-1.5">
              {[
                { label: 'Gap recognition', value: bucketGapRecognition, set: setBucketGapRecognition },
                { label: 'Continuous filling', value: bucketContinuousFilling, set: setBucketContinuousFilling },
                { label: 'Under line', value: bucketUnderLine, set: setBucketUnderLine },
                { label: 'Edge fill', value: bucketEdgeFill, set: setBucketEdgeFill },
              ].map(({ label, value, set }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">{label}</span>
                  <Switch checked={value} onCheckedChange={set} className="scale-75 origin-right" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Gradient tool menu */}
        {gradientMenuOpen && activeTool === 'gradient' && (
          <div className="absolute bottom-4 right-4 z-40 w-72 bg-card border border-border rounded-xl shadow-2xl flex flex-col max-h-[92vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-border sticky top-0 bg-card z-10">
              <span className="text-xs font-semibold text-foreground">Gradient</span>
              <button className="text-muted-foreground hover:text-foreground" onClick={() => {
                setGradientMenuOpen(false);
                setGradientStopPickerIdx(null);
                gradientPreviewCanvasRef.current?.getContext('2d')?.clearRect(0, 0, config.width, config.height);
              }}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3 flex flex-col gap-3">
              {/* Mode selector */}
              <div className="flex gap-1">
                {(['parallel', 'concentric', 'radial-line'] as GradientMode[]).map((m) => (
                  <button key={m} onClick={() => setGradientMode(m)}
                    className={cn("flex-1 py-1.5 text-[10px] rounded-md border transition-colors",
                      gradientMode === m
                        ? "bg-primary/15 border-primary/40 text-primary font-medium"
                        : "bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40"
                    )}>
                    {m === 'parallel' ? 'Parallel' : m === 'concentric' ? 'Concentric' : 'Radial Line'}
                  </button>
                ))}
              </div>

              {/* Wave Length */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground">Wave Length</span>
                  <span className="text-[11px] font-mono">{gradientWavelength}{gradientMode === 'radial-line' ? '°' : 'px'}</span>
                </div>
                <Slider
                  min={gradientMode === 'radial-line' ? 10 : 10}
                  max={gradientMode === 'radial-line' ? 360 : 2000}
                  step={gradientMode === 'radial-line' ? 5 : 10}
                  value={[gradientWavelength]}
                  onValueChange={([v]) => setGradientWavelength(v)}
                  trackClassName="bg-muted/40" rangeClassName="bg-primary/60"
                />
              </div>

              {/* Angle */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground">Angle</span>
                  <span className="text-[11px] font-mono">{gradientAngle}°</span>
                </div>
                <Slider min={0} max={360} step={1} value={[gradientAngle]} onValueChange={([v]) => setGradientAngle(v)}
                  trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
              </div>

              {/* Phase */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground">Phase</span>
                  <span className="text-[11px] font-mono">{gradientPhase}%</span>
                </div>
                <Slider min={0} max={100} step={1} value={[gradientPhase]} onValueChange={([v]) => setGradientPhase(v)}
                  trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
              </div>

              {/* Middle */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground">Middle</span>
                  <span className="text-[11px] font-mono">{gradientMiddle}%</span>
                </div>
                <Slider min={1} max={99} step={1} value={[gradientMiddle]} onValueChange={([v]) => setGradientMiddle(v)}
                  trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
              </div>

              {/* Contrast */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-muted-foreground">Contrast</span>
                  <span className="text-[11px] font-mono">{gradientContrast}%</span>
                </div>
                <Slider min={0} max={100} step={1} value={[gradientContrast]} onValueChange={([v]) => setGradientContrast(v)}
                  trackClassName="bg-muted/40" rangeClassName="bg-primary/60" />
              </div>

              {/* Color stops */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-foreground">Colors</span>
                  <button
                    onClick={() => setGradientEditMode(v => !v)}
                    className={cn("text-[10px] px-2 py-0.5 rounded border transition-colors",
                      gradientEditMode
                        ? "bg-primary text-primary-foreground border-primary"
                        : "text-muted-foreground border-border hover:text-foreground"
                    )}
                  >
                    {gradientEditMode ? 'Done' : 'Edit'}
                  </button>
                </div>

                {/* Preview strip */}
                <div
                  className="h-5 rounded-md border border-border/50"
                  style={{ background: `linear-gradient(to right, ${gradientStops.map(s => s.color).join(', ')})` }}
                />

                {/* Stop swatches — click a swatch to open the colour picker, + to add a new stop */}
                <div className="flex flex-wrap gap-1.5 items-center">
                  {gradientStops.map((stop, idx) => (
                    <div key={stop.id} className="flex items-center gap-0.5">
                      {gradientEditMode && idx > 0 && (
                        <button
                          onClick={() => setGradientStops(prev => { const a=[...prev]; [a[idx-1],a[idx]]=[a[idx],a[idx-1]]; return a; })}
                          className="w-4 h-4 rounded text-muted-foreground hover:text-foreground flex items-center justify-center text-[11px] leading-none"
                        >‹</button>
                      )}
                      <div
                        className={cn("w-7 h-7 rounded-md border-2 cursor-pointer hover:scale-110 transition-transform shadow-sm",
                          gradientStopPickerIdx === idx ? "border-primary ring-1 ring-primary/40" : "border-border/60")}
                        style={{ backgroundColor: stop.color }}
                        onClick={() => setGradientStopPickerIdx(gradientStopPickerIdx === idx ? null : idx)}
                        title={stop.color}
                      />
                      {gradientEditMode && gradientStops.length > 2 && (
                        <button
                          onClick={() => { setGradientStops(prev => prev.filter((_, i) => i !== idx)); if (gradientStopPickerIdx === idx) setGradientStopPickerIdx(null); }}
                          className="w-4 h-4 rounded text-muted-foreground hover:text-destructive flex items-center justify-center text-[11px] leading-none"
                        >×</button>
                      )}
                      {gradientEditMode && idx < gradientStops.length - 1 && (
                        <button
                          onClick={() => setGradientStops(prev => { const a=[...prev]; [a[idx],a[idx+1]]=[a[idx+1],a[idx]]; return a; })}
                          className="w-4 h-4 rounded text-muted-foreground hover:text-foreground flex items-center justify-center text-[11px] leading-none"
                        >›</button>
                      )}
                    </div>
                  ))}
                  <button
                    onClick={() => {
                      const newIdx = gradientStops.length;
                      const last = gradientStops[gradientStops.length - 1].color;
                      setGradientStops(prev => [...prev, { id: `gs-${Date.now()}`, color: last }]);
                      setGradientStopPickerIdx(newIdx);
                    }}
                    className="w-7 h-7 rounded-md border border-dashed border-border/60 text-muted-foreground hover:border-primary hover:text-primary flex items-center justify-center text-lg leading-none transition-colors"
                    title="Add colour stop"
                  >+</button>
                </div>
              </div>

              {/* Blend mode */}
              <div className="flex flex-col gap-1">
                <span className="text-[11px] text-muted-foreground">Blend Mode</span>
                <BlendModeDropdown value={gradientBlendMode} onChange={setGradientBlendMode} />
              </div>

              {/* Apply */}
              <button
                onClick={applyGradient}
                className="w-full py-2 text-[12px] font-medium rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                Apply to Layer
              </button>
            </div>
          </div>
        )}

        {/* Symmetry panel */}
        {symmetryPanelOpen && (
          <div className="absolute bottom-4 right-4 z-40 w-52 bg-card border border-border rounded-xl shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
              <div className="flex items-center gap-1.5">
                <FlipHorizontal className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs font-semibold text-foreground">Symmetry</span>
              </div>
              <button onClick={() => { setSymmetryPanelOpen(false); setSymmetryEnabled(false); }} className="text-muted-foreground hover:text-foreground transition-colors">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3 flex flex-col gap-3">
              {/* Axis toggles */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => setSymmetryVertical(v => !v)}
                  className={cn("flex flex-col items-center gap-1 py-2.5 px-1 rounded-lg border text-[11px] font-medium transition-colors",
                    symmetryVertical ? "bg-primary/15 border-primary/40 text-primary" : "bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                  )}
                >
                  <FlipHorizontal className="w-4 h-4" />
                  <span>Vertical</span>
                </button>
                <button
                  onClick={() => setSymmetryHorizontal(v => !v)}
                  className={cn("flex flex-col items-center gap-1 py-2.5 px-1 rounded-lg border text-[11px] font-medium transition-colors",
                    symmetryHorizontal ? "bg-primary/15 border-primary/40 text-primary" : "bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                  )}
                >
                  <FlipVertical className="w-4 h-4" />
                  <span>Horizontal</span>
                </button>
              </div>
              {/* Lock + Reset */}
              <div className="flex gap-1.5">
                <button
                  onClick={() => setSymmetryLocked(v => !v)}
                  className={cn("flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md border text-[11px] font-medium transition-colors",
                    symmetryLocked
                      ? "bg-primary/15 border-primary/40 text-primary"
                      : "bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                  )}
                >
                  {symmetryLocked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
                  {symmetryLocked ? 'Locked' : 'Lock'}
                </button>
                <button
                  onClick={() => { setSymmetryAxisX(config.width / 2); setSymmetryAxisY(config.height / 2); }}
                  disabled={symmetryLocked}
                  className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md border text-[11px] font-medium bg-muted/20 border-border/40 text-muted-foreground hover:bg-muted/40 hover:text-foreground transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
              <p className="text-[10px] text-muted-foreground leading-snug">
                {symmetryLocked ? 'Axis is locked — unlock to reposition.' : 'Drag the blue circle on the canvas to move the axis.'}
              </p>
            </div>
          </div>
        )}

        {/* Clone tool source indicator */}
        {activeTool === 'clone' && cloneSourcePos && (() => {
          const ac = layerCanvasesRef.current[activeLayerId];
          if (!ac) return null;
          const acRect = ac.getBoundingClientRect();
          const canvasRect = ac.getBoundingClientRect();
          const scaleX = canvasRect.width / config.width;
          const scaleY = canvasRect.height / config.height;
          const sx = cloneSourcePos.x * scaleX;
          const sy = cloneSourcePos.y * scaleY;
          return (
            <div style={{ position: 'absolute', left: acRect.left + sx - 12, top: acRect.top + sy - 12, width: 24, height: 24, pointerEvents: 'none', zIndex: 80 }}>
              <svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="white" strokeWidth="1.5" /><circle cx="12" cy="12" r="9" fill="none" stroke="black" strokeWidth="3" strokeDasharray="4 3" /><line x1="12" y1="4" x2="12" y2="20" stroke="white" strokeWidth="1.5" /><line x1="4" y1="12" x2="20" y2="12" stroke="white" strokeWidth="1.5" /></svg>
            </div>
          );
        })()}

        {/* Clone tool — reset source button */}
        {activeTool === 'clone' && (
          <div className="absolute bottom-4 right-4 z-40 bg-card border border-border rounded-xl shadow-xl p-2.5 flex flex-col gap-2 w-44">
            <span className="text-[11px] text-muted-foreground leading-tight">
              {cloneSourcePos ? 'Source set. Drag to clone pixels.' : 'Tap canvas to set clone source.'}
            </span>
            {cloneSourcePos && (
              <button onClick={() => { cloneResetRef.current?.(); setCloneSourcePos(null); }} className="text-[11px] py-1 px-2 rounded-md bg-muted/40 hover:bg-muted/70 text-foreground border border-border/60 transition-colors">Reset source</button>
            )}
          </div>
        )}

        {layersOpen && (
          // Always use absolute overlay so the layers panel never pushes the canvas sideways
          <div style={{
            position: 'absolute',
            ...(appSettings.flippedSlidersFolder ? { left: 0 } : { right: 0 }),
            top: 0, height: '100%', zIndex: 50,
          }}>
          <LayersPanel
            side={appSettings.flippedSlidersFolder ? 'left' : 'right'}
            layers={layers}
            activeLayerId={activeLayerId}
            thumbnails={thumbnails}
            onAddLayer={() => {
              const MAX_LAYERS = 700;
              if (layers.length >= MAX_LAYERS) {
                toast({ title: `Layer limit reached (${MAX_LAYERS} max)`, variant: "destructive" });
                return;
              }
              pushLayerHistory([]);
              const id = `layer-${Date.now()}`;
              setLayers(prev => {
                const layerCount = prev.filter(l => !l.isBackground && l.type !== 'folder').length;
                const newLayer = { id, name: `Layer ${layerCount + 1}`, visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100 } as LayerData;
                const activeIdx = prev.findIndex(l => l.id === activeLayerId);
                if (activeIdx !== -1 && prev[activeIdx].parentId) {
                  newLayer.parentId = prev[activeIdx].parentId;
                }
                if (activeIdx !== -1) {
                  const next = [...prev];
                  next.splice(activeIdx + 1, 0, newLayer);
                  return next;
                }
                return [...prev, newLayer];
              });
              setActiveLayerId(id);
            }}
            onAddFolder={() => {
              pushLayerHistory([]);
              const id = `folder-${Date.now()}`;
              setLayers(prev => [...prev, { id, name: 'Group', visible: true, blendMode: 'source-over', alphaLock: false, clippingMask: false, opacity: 100, type: 'folder' as const, collapsed: false }]);
              setActiveLayerId(id);
            }}
            onToggleVisibility={(id) => {
              pushLayerHistory([]);
              setLayers(prev => {
                const target = prev.find(l => l.id === id);
                const isFolder = target?.type === 'folder';
                if (isFolder) {
                  const newVisible = !target!.visible;
                  return prev.map(l => l.id === id ? { ...l, visible: newVisible } : l.parentId === id ? { ...l, visible: newVisible } : l);
                }
                return prev.map(l => l.id === id ? { ...l, visible: !l.visible } : l);
              });
            }}
            onDeleteLayer={(id) => {
              pushLayerHistory([id]);
              setLayers(prev => {
                const layer = prev.find(l => l.id === id);
                if (!layer || layer.isBackground) return prev;
                const next = prev.filter(l => l.id !== id);
                if (activeLayerId === id && next.length > 0) {
                  const newActive = [...next].reverse().find(l => l.type !== 'folder') ?? next[next.length - 1];
                  setActiveLayerId(newActive.id);
                }
                return next;
              });
            }}
            onSelectLayer={setActiveLayerId}
            onUpdateLayer={(id, patch) => {
              pushLayerHistory([]);
              setLayers(prev => {
                const layer = prev.find(l => l.id === id);
                if (layer?.type === 'folder' && 'locked' in patch) {
                  return prev.map(l =>
                    l.id === id ? { ...l, ...patch } :
                    l.parentId === id ? { ...l, locked: patch.locked } :
                    l
                  );
                }
                return prev.map(l => l.id === id ? { ...l, ...patch } : l);
              });
            }}
            onReorderLayers={(newLayers) => { pushLayerHistory([]); setLayers(newLayers); }}
            onClearLayer={clearLayer}
            onDuplicateLayer={(id) => {
              const src = layerCanvasesRef.current[id];
              if (!src) return;
              pushLayerHistory([]);
              const newId = `layer-${Date.now()}`;
              const newCanvas = document.createElement('canvas');
              newCanvas.width = config.width; newCanvas.height = config.height;
              newCanvas.getContext('2d')!.drawImage(src, 0, 0);
              layerCanvasesRef.current[newId] = newCanvas;
              setLayers(prev => {
                const idx = prev.findIndex(l => l.id === id);
                const src = prev[idx];
                const next = [...prev];
                next.splice(idx + 1, 0, { ...src, id: newId, name: `${src.name} Copy` });
                return next;
              });
              setActiveLayerId(newId);
            }}
            onMergeDown={(id) => {
              // Snapshot both canvases before the merge so undo can restore them
              const belowIdx = layers.findIndex(l => l.id === id) - 1;
              const belowId = belowIdx >= 0 ? layers[belowIdx]?.id : undefined;
              pushLayerHistory([id, ...(belowId ? [belowId] : [])]);
              setLayers(prev => {
                const idx = prev.findIndex(l => l.id === id);
                if (idx <= 0) return prev;
                const upper = prev[idx];
                const below = prev[idx - 1];
                const srcCanvas = layerCanvasesRef.current[upper.id];
                const dstCanvas = layerCanvasesRef.current[below.id];
                if (srcCanvas && dstCanvas) {
                  const dstCtx = dstCanvas.getContext('2d')!;
                  dstCtx.save();
                  dstCtx.globalCompositeOperation = upper.blendMode as GlobalCompositeOperation;
                  dstCtx.globalAlpha = upper.opacity / 100;
                  dstCtx.drawImage(srcCanvas, 0, 0);
                  dstCtx.restore();
                  delete layerCanvasesRef.current[upper.id];
                }
                const next = prev.filter(l => l.id !== upper.id);
                setActiveLayerId(below.id);
                setTimeout(() => updateThumbnails(), 0);
                return next;
              });
            }}
          />
          </div>
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          settings={appSettings}
          onSave={(s) => {
            setAppSettings(s);
            saveSettings({ ...s, toolbarTools });
            applySettings(s);
            setPinnedTools(s.pinnedTools);
            setSettingsOpen(false);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {paletteOpen && (
        <CustomPalettePanel
          categories={paletteCategories}
          onCategoriesChange={setPaletteCategories}
          position={palettePos}
          onPositionChange={setPalettePos}
          locked={paletteLocked}
          onLockedChange={setPaletteLocked}
          onClose={() => setPaletteOpen(false)}
          currentColor={currentColor}
          onSelectColor={(hex) => { setCurrentColor(hex); addRecentColor(hex); }}
          editMode={paletteEditMode}
          onEditModeChange={setPaletteEditMode}
          onLimitReached={() => toast({ title: "Palette is full", description: "You can store a maximum of 100 colors.", variant: "destructive" })}
        />
      )}

      {effectsDockOpen && (
        <EffectsFiltersDock
          getActiveCanvas={() => layerCanvasesRef.current[activeLayerIdRef.current] ?? null}
          onApplied={() => { updateThumbnails(); scheduleAutosave(); }}
          onClose={() => setEffectsDockOpen(false)}
        />
      )}

      {isAnimationMode && (
        <AnimationDock
          frames={animFrames}
          currentIdx={currentAnimFrameIdx}
          thumbnails={animFrameThumbs}
          fps={animFps}
          playing={animPlaying}
          music={animMusic}
          musicOffset={animMusicOffset}
          onionSkinEnabled={onionSkinEnabled}
          onionSkinOpacity={onionSkinOpacity}
          onSelectFrame={switchAnimFrame}
          onAddFrame={addAnimFrame}
          onDuplicateFrame={duplicateAnimFrame}
          onDeleteFrame={deleteAnimFrame}
          onSetFps={setAnimFps}
          onTogglePlay={() => animPlaying ? stopAnimPlay() : startAnimPlay()}
          onSetMusic={(m: { name: string; objectUrl: string } | null) => setAnimMusic(m)}
          onSetMusicOffset={setAnimMusicOffset}
          onSetOnionSkin={(enabled, opacity) => { setOnionSkinEnabled(enabled); setOnionSkinOpacity(opacity); }}
        />
      )}
    </div>
  );
}

function ToolBtn({ id, icon, current, onClick, disabled }: { id: string; icon: React.ReactNode; current: string; onClick: (id: ToolId) => void; disabled?: boolean }) {
  return (
    <Button variant="ghost" size="icon" disabled={disabled}
      className={cn("w-8 h-8 rounded-md transition-all", current === id && "bg-primary/20 text-primary ring-1 ring-primary/40 hover:bg-primary/30 hover:text-primary")}
      onClick={() => onClick(id as ToolId)} data-testid={`button-tool-${id}`}>
      {icon}
    </Button>
  );
}

function LayerCanvas({
  layer, isActive, config, tool, color, brushSize, opacity, brushType,
  customBrushTexture, customBrushSpacing, brushSettings, alphaLock, isPinching,
  coordTransform, onRef, onGetLassoPoints, onBeforeStroke, onStrokeEnd,
  cancelStrokeRef, onUndoRef, onRedoRef,
  bucketSubTool, bucketStrength, bucketExpansion, bucketGapRecognition, bucketContinuousFilling, bucketUnderLine, bucketEdgeFill,
  onCloneSourceChange, onCloneResetRef,
  symmetryConfig,
}: {
  layer: LayerData; isActive: boolean; config: CanvasConfig; tool: string;
  color: string; brushSize: number; opacity: number; brushType: string;
  customBrushTexture: string | null; customBrushSpacing: number;
  brushSettings: BrushSettings;
  alphaLock: boolean; isPinching: boolean;
  cancelStrokeRef?: React.MutableRefObject<(() => void) | null>;
  onUndoRef?: (fn: (() => void) | null) => void;
  onRedoRef?: (fn: (() => void) | null) => void;
  onCloneSourceChange?: (pos: { x: number; y: number } | null) => void;
  onCloneResetRef?: React.MutableRefObject<(() => void) | null>;
  coordTransform?: (clientX: number, clientY: number) => { x: number; y: number };
  onRef: (canvas: HTMLCanvasElement | null) => void;
  onGetLassoPoints?: () => { x: number; y: number }[] | null;
  onBeforeStroke?: () => void;
  onStrokeEnd: () => void;
  bucketSubTool: string;
  bucketStrength: number;
  bucketExpansion: number;
  bucketGapRecognition: boolean;
  bucketContinuousFilling: boolean;
  bucketUnderLine: boolean;
  bucketEdgeFill: boolean;
  symmetryConfig?: import('../hooks/use-canvas').SymmetryConfig;
}) {
  const { canvasRef, startDrawing, draw, stopDrawing, cancelStroke, updateState, saveHistoryState, pressureRef, undo, redo, cloneSourceRef, resetCloneSource } = useCanvas(
    config.width, config.height, undefined, alphaLock, coordTransform, isActive, symmetryConfig
  );

  useEffect(() => {
    if (!isActive) { onUndoRef?.(null); onRedoRef?.(null); return; }
    onUndoRef?.(undo);
    onRedoRef?.(redo);
    return () => { onUndoRef?.(null); onRedoRef?.(null); };
  }, [isActive, undo, redo, onUndoRef, onRedoRef]);

  // Sync clone source position to parent for overlay rendering
  useEffect(() => {
    if (!isActive) return;
    const id = setInterval(() => {
      onCloneSourceChange?.(cloneSourceRef.current);
    }, 100);
    return () => clearInterval(id);
  }, [isActive, onCloneSourceChange, cloneSourceRef]);

  // Expose resetCloneSource to parent
  useEffect(() => {
    if (!onCloneResetRef || !isActive) return;
    onCloneResetRef.current = resetCloneSource;
    return () => { if (onCloneResetRef.current === resetCloneSource) onCloneResetRef.current = null; };
  }, [onCloneResetRef, isActive, resetCloneSource]);

  // Register cancelStroke with the parent so it can be called synchronously
  // from the native pinch handler before React has a chance to re-render.
  useEffect(() => {
    if (!cancelStrokeRef || !isActive) return;
    cancelStrokeRef.current = cancelStroke;
    return () => { if (cancelStrokeRef.current === cancelStroke) cancelStrokeRef.current = null; };
  }, [cancelStroke, cancelStrokeRef, isActive]);
  const clipActiveRef = useRef(false);

  useEffect(() => { onRef(canvasRef.current); return () => onRef(null); }, [canvasRef, onRef]);

  useEffect(() => {
    let mappedTool = tool;
    if (tool === 'brush') mappedTool = 'pen';
    if (tool === 'bucket') mappedTool = 'fill';
    if (tool === 'square') mappedTool = 'rectangle';
    if (tool === 'symmetry') mappedTool = 'pen';

    if (['pen', 'eraser', 'fill', 'rectangle', 'circle', 'line', 'smudge', 'blur', 'gradient', 'liquify', 'clone'].includes(mappedTool)) {
      updateState({
        tool: mappedTool as any,
        color,
        brushSize,
        opacity,
        brushType,
        customBrushTexture,
        customBrushSpacing,
        brushSettings,
        bucketSubTool,
        bucketStrength,
        bucketExpansion,
        bucketGapRecognition,
        bucketContinuousFilling,
        bucketUnderLine,
        bucketEdgeFill,
      });
    }
  }, [tool, color, brushSize, opacity, brushType, customBrushTexture, customBrushSpacing, brushSettings, updateState,
      bucketSubTool, bucketStrength, bucketExpansion, bucketGapRecognition, bucketContinuousFilling, bucketUnderLine, bucketEdgeFill]);

  const handleStartDrawing = useCallback((e: any) => {
    onBeforeStroke?.();
    const pts = onGetLassoPoints?.();
    if (pts && pts.length >= 3 && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d')!;
      ctx.save();
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.clip();
      clipActiveRef.current = true;
    } else {
      clipActiveRef.current = false;
    }
    startDrawing(e);
  }, [startDrawing, onGetLassoPoints, onBeforeStroke, canvasRef]);

  const handleStopDrawing = useCallback((e: any) => {
    const hasLasso = (onGetLassoPoints?.()?.length ?? 0) >= 3;
    stopDrawing(e, hasLasso);
    if (clipActiveRef.current && canvasRef.current) {
      canvasRef.current.getContext('2d')!.restore();
      clipActiveRef.current = false;
    }
    onStrokeEnd();
    if (hasLasso && canvasRef.current) {
      saveHistoryState(canvasRef.current);
    }
  }, [stopDrawing, onStrokeEnd, onGetLassoPoints, saveHistoryState, canvasRef]);

  const isDrawTool = !['lasso', 'transform'].includes(tool);
  const canReceiveEvents = isActive && isDrawTool && !isPinching;

  return (
    <canvas ref={canvasRef} data-testid="canvas-draw"
      className="absolute inset-0 touch-none"
      style={{
        opacity: 0,
        display: layer.visible ? 'block' : 'none',
        pointerEvents: canReceiveEvents ? 'auto' : 'none',
        cursor: canReceiveEvents && ['brush', 'eraser', 'square', 'circle', 'line', 'bucket', 'smudge', 'blur', 'gradient', 'liquify', 'clone', 'symmetry'].includes(tool) ? 'crosshair' : 'default',
        zIndex: isActive ? 25 : 1,
      }}
      onPointerMove={isActive ? (e) => {
        if (isPinching) return; // don't draw during pinch-to-zoom
        pressureRef.current = e.pressure > 0 ? e.pressure : 0.5;
        (draw as unknown as (e: React.PointerEvent<HTMLCanvasElement>) => void)(e);
      } : undefined}
      onMouseDown={isActive ? handleStartDrawing : undefined}
      onMouseUp={isActive ? handleStopDrawing : undefined}
      onMouseLeave={isActive ? handleStopDrawing : undefined}
      onTouchStart={isActive && !isPinching ? handleStartDrawing : undefined}
      onTouchEnd={isActive && !isPinching ? handleStopDrawing : undefined}
    />
  );
}
