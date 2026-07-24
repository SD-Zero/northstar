import { useState, useEffect, useRef, useCallback } from "react";

export type ToolType = "pen" | "eraser" | "rectangle" | "circle" | "line" | "fill" | "smudge" | "blur" | "gradient" | "liquify" | "clone";

export interface SymmetryConfig {
  enabledRef: React.MutableRefObject<boolean>;
  verticalRef: React.MutableRefObject<boolean>;
  horizontalRef: React.MutableRefObject<boolean>;
  axisXRef: React.MutableRefObject<number>;
  axisYRef: React.MutableRefObject<number>;
}

export interface BrushSettings {
  // Basic
  antiAliasing: boolean;
  // Fade
  thicknessStart: number;    // 0-200, default 100
  thicknessEnd: number;      // 0-200, default 100
  opacityStart: number;      // 0-100, default 100
  opacityEnd: number;        // 0-100, default 100
  blurringDegree: number;    // 0-100, default 0
  blurringStart: number;     // 0-100, default 0
  blurringEnd: number;       // 0-100, default 0
  jitterBlurring: number;    // 0-100, default 0
  // Shape
  spacing: number;            // 1-400 (percentage of brushSize), default 20
  patternOpacity: number;    // 0.5-100, default 100
  initialAngle: number;      // 0-360, default 0
  followingRotation: boolean;
  aspect: number;             // -99 to 99, default 0
  dot: number;                // 0-100 (0=stroke, 100=dots), default 0
  addOpacity: boolean;
  constantOpacity: boolean;
  fixedThickness: boolean;
  // Jitter
  jitterPosition: number;          // 0-100, default 0
  jitterPositionVertical: boolean; // restrict jitter to vertical only
  jitterThickness: number;         // 0-100, default 0
  jitterOpacity: number;           // 0-100, default 0
  jitterAngle: number;             // 0-100, default 0
  // Dynamics — Speed
  speedThickness: number;          // 0-100, default 0
  speedOpacity: number;            // 0-100, default 0
  speedBlurring: number;           // 0-100, default 0
  // Dynamics — Pressure
  pressureThickness: number;       // 0-100, default 0
  pressureOpacity: number;         // 0-100, default 0
  pressureBlurring: number;        // 0-100, default 0
  // Pressure curve (cubic bezier P1/P2, 0-1)
  pressureCurveX1: number;
  pressureCurveY1: number;
  pressureCurveX2: number;
  pressureCurveY2: number;
}

export const DEFAULT_BRUSH_SETTINGS: BrushSettings = {
  antiAliasing: true,
  thicknessStart: 100,
  thicknessEnd: 100,
  opacityStart: 100,
  opacityEnd: 100,
  blurringDegree: 0,
  blurringStart: 0,
  blurringEnd: 0,
  jitterBlurring: 0,
  spacing: 20,
  patternOpacity: 100,
  initialAngle: 0,
  followingRotation: false,
  aspect: 0,
  dot: 0,
  addOpacity: false,
  constantOpacity: false,
  fixedThickness: false,
  jitterPosition: 0,
  jitterPositionVertical: false,
  jitterThickness: 0,
  jitterOpacity: 0,
  jitterAngle: 0,
  speedThickness: 0,
  speedOpacity: 0,
  speedBlurring: 0,
  pressureThickness: 0,
  pressureOpacity: 0,
  pressureBlurring: 0,
  pressureCurveX1: 0.25,
  pressureCurveY1: 0.25,
  pressureCurveX2: 0.75,
  pressureCurveY2: 0.75,
};

export interface CanvasState {
  tool: ToolType;
  color: string;
  brushSize: number;
  opacity: number;
  brushType: string;
  customBrushTexture: string | null;
  customBrushSpacing: number;
  brushSettings: BrushSettings;
  bucketSubTool: string;
  bucketStrength: number;
  bucketExpansion: number;
  bucketGapRecognition: boolean;
  bucketContinuousFilling: boolean;
  bucketUnderLine: boolean;
  bucketEdgeFill: boolean;
  gradientType: 'linear' | 'radial';
}

interface BrushConfig {
  lineCap: CanvasLineCap;
  lineJoin: CanvasLineJoin;
  opacityMod: number;
  sizeMod: number;
}

const BRUSH_CONFIGS: Record<string, BrushConfig> = {
  // Simple category — texture-stamped brushes
  'Felt tip pen (soft)':         { lineCap: 'round', lineJoin: 'round', opacityMod: 0.82, sizeMod: 1.6 },
  'Felt tip pen (hard)':         { lineCap: 'round', lineJoin: 'round', opacityMod: 0.95, sizeMod: 1.3 },
  'Pen (fade)':                  { lineCap: 'round', lineJoin: 'round', opacityMod: 0.90, sizeMod: 1.2 },
  'Impasto brush - flat':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.50, sizeMod: 1.4 },
  'Technical pen':               { lineCap: 'butt',  lineJoin: 'miter', opacityMod: 1.0,  sizeMod: 0.9 },
  'Ruling pen':                  { lineCap: 'square', lineJoin: 'miter', opacityMod: 1.0,  sizeMod: 0.9 },
  'Drawing pen':                 { lineCap: 'round', lineJoin: 'round', opacityMod: 0.95, sizeMod: 1.0 },
  'Ballpoint pen':               { lineCap: 'round', lineJoin: 'round', opacityMod: 0.88, sizeMod: 0.9 },
  'Water-based ballpoint pen':   { lineCap: 'round', lineJoin: 'round', opacityMod: 0.80, sizeMod: 1.0 },
  'Glass pen':                   { lineCap: 'round', lineJoin: 'round', opacityMod: 0.90, sizeMod: 0.85 },
  // Existing brushes
  'Technical Pen':    { lineCap: 'round',  lineJoin: 'round', opacityMod: 1.0,  sizeMod: 1.0  },
  'Ink Bleed':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.7,  sizeMod: 1.8  },
  'Studio Pen':       { lineCap: 'round',  lineJoin: 'round', opacityMod: 1.0,  sizeMod: 1.3  },
  'Fine Tip':         { lineCap: 'butt',   lineJoin: 'miter', opacityMod: 1.0,  sizeMod: 0.6  },
  'Gesinski Ink':     { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.85, sizeMod: 1.5  },
  'Syrup':            { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.9,  sizeMod: 2.0  },
  '6B Pencil':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.55, sizeMod: 2.0  },
  'HB Pencil':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.72, sizeMod: 1.0  },
  'Narinder Pencil':  { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.65, sizeMod: 1.4  },
  'Procreate Pencil': { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.6,  sizeMod: 1.6  },
  'Bonobo Chalk':     { lineCap: 'square', lineJoin: 'bevel', opacityMod: 0.5,  sizeMod: 2.5  },
  'Marker':           { lineCap: 'square', lineJoin: 'miter', opacityMod: 0.92, sizeMod: 2.5  },
  'Felt Tip Pen':     { lineCap: 'butt',   lineJoin: 'miter', opacityMod: 0.95, sizeMod: 1.8  },
  'Fine Marker':      { lineCap: 'butt',   lineJoin: 'miter', opacityMod: 1.0,  sizeMod: 1.2  },
  'Studio Marker':    { lineCap: 'square', lineJoin: 'miter', opacityMod: 0.88, sizeMod: 3.0  },
  'Brush Pen':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.9,  sizeMod: 2.0  },
  'Ballpoint Pen':    { lineCap: 'round',  lineJoin: 'round', opacityMod: 1.0,  sizeMod: 0.8  },
  'Gel Pen':          { lineCap: 'round',  lineJoin: 'round', opacityMod: 1.0,  sizeMod: 0.9  },
  'Calligraphy':      { lineCap: 'butt',   lineJoin: 'bevel', opacityMod: 1.0,  sizeMod: 1.5  },
  'Fine Point':       { lineCap: 'butt',   lineJoin: 'miter', opacityMod: 1.0,  sizeMod: 0.7  },
  'Medium Point':     { lineCap: 'round',  lineJoin: 'round', opacityMod: 1.0,  sizeMod: 1.2  },
  'Acrylic':          { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.85, sizeMod: 2.2  },
  'Oil Paint':        { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.75, sizeMod: 2.5  },
  'Gouache':          { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.95, sizeMod: 2.0  },
  'Impasto':          { lineCap: 'square', lineJoin: 'bevel', opacityMod: 0.8,  sizeMod: 3.0  },
  'Thick Heavy':      { lineCap: 'square', lineJoin: 'miter', opacityMod: 0.9,  sizeMod: 3.5  },
  'Wet Watercolor':   { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.22, sizeMod: 4.0  },
  'Old Watercolor':   { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.3,  sizeMod: 3.0  },
  'Bleeding Tissue':  { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.18, sizeMod: 5.0  },
  'Hard Watercolor':  { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.5,  sizeMod: 2.0  },
  'Soft Pastel':      { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.45, sizeMod: 3.0  },
  'Hard Pastel':      { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.6,  sizeMod: 2.0  },
  'Oil Pastel':       { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.7,  sizeMod: 2.5  },
  'Charcoal':         { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.4,  sizeMod: 3.5  },
  'Chalk':            { lineCap: 'round',  lineJoin: 'round', opacityMod: 0.5,  sizeMod: 2.8  },
};


function getBrushConfig(brushType: string): BrushConfig {
  return BRUSH_CONFIGS[brushType] ?? { lineCap: 'round', lineJoin: 'round', opacityMod: 1, sizeMod: 1 };
}

export function useCanvas(
  width = 1200, height = 800, initialDataUrl?: string, alphaLock = false,
  coordTransform?: (clientX: number, clientY: number) => { x: number; y: number },
  isActive = false,
  symmetryConfig?: SymmetryConfig
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const coordTransformRef = useRef(coordTransform);
  useEffect(() => { coordTransformRef.current = coordTransform; }, [coordTransform]);

  // Track isActive in a ref so the keyboard handler closure always reads the
  // current value without needing to be recreated on every isActive change.
  const isActiveRef = useRef(isActive);
  useEffect(() => { isActiveRef.current = isActive; }, [isActive]);

  const [state, setState] = useState<CanvasState>({
    tool: "pen",
    color: "#000000",
    brushSize: 5,
    opacity: 100,
    brushType: "Felt tip pen (soft)",
    customBrushTexture: null,
    customBrushSpacing: 0.12,
    brushSettings: DEFAULT_BRUSH_SETTINGS,
    bucketSubTool: 'bucket',
    bucketStrength: 0,
    bucketExpansion: 0,
    bucketGapRecognition: false,
    bucketContinuousFilling: false,
    bucketUnderLine: false,
    bucketEdgeFill: false,
    gradientType: 'linear',
  });

  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const [isDrawing, setIsDrawing] = useState(false);
  // Synchronous guard — updated before setIsDrawing so the second call from
  // onMouseLeave (fired right after onMouseUp) is rejected without waiting for
  // a React re-render to flip the isDrawing state.
  const isDrawingRef = useRef(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const startPosRef = useRef({ x: 0, y: 0 });
  // Clone tool state
  const cloneSourceRef = useRef<{ x: number; y: number } | null>(null);
  const cloneSnapRef = useRef<ImageData | null>(null);

  // History stored in refs to avoid stale-closure bugs with async React state.
  // historyRef holds the actual ImageData snapshots; historyStepRef is the
  // current index. Neither is stored in useState because saveHistoryState /
  // undo / redo must always read the *current* value, not a snapshot captured
  // at callback-creation time.
  const historyRef = useRef<ImageData[]>([]);
  const historyStepRef = useRef(-1);

  // Custom brush stamping
  const customImgRef = useRef<HTMLImageElement | null>(null);
  const customImgUrlRef = useRef<string | null>(null);
  const prevStampPosRef = useRef<{ x: number; y: number } | null>(null);
  const stampAccRef = useRef(0);
  const pressureRef = useRef(0.5); // Current stylus/pointer pressure (0-1)

  // Midpoint-bezier smoothing: last two raw input points.
  const smoothP0Ref = useRef<{ x: number; y: number } | null>(null);
  const smoothP1Ref = useRef<{ x: number; y: number } | null>(null);

  // Catmull-Rom smoothing buffer: last 4 raw input points (newest last).
  // We stamp the segment crBuf[n-2]→crBuf[n-1] on every draw event, using
  // crBuf[n-3] as the backward tangent context and a forward phantom point
  // (extrapolated from the last two points) as the ahead tangent context.
  // This gives C1-continuous cubic CR curves with no input lag.
  const crBufferRef = useRef<Array<{ x: number; y: number }>>([]);

  // Tinted stamp cache: recreated only when color or base size changes
  const tintedStampCacheRef = useRef<{ color: string; size: number; canvas: HTMLCanvasElement } | null>(null);

  // Symmetry config ref — updated when prop changes so closures always see current value
  const symmetryConfigRef = useRef(symmetryConfig);
  useEffect(() => { symmetryConfigRef.current = symmetryConfig; }, [symmetryConfig]);

  // ctx.filter cache — setting ctx.filter forces a GPU pipeline flush even for 'none'.
  // Cache the last value and skip the assignment when unchanged.
  const lastFilterRef = useRef<string>('');

  // RAF batching: pen/eraser moves are queued here and flushed once per
  // animation frame so input events never pile up and cause "catch-up" lag.
  const pendingPtsRef = useRef<Array<{x:number;y:number;pressure:number;time:number}>>([]);
  const rafIdRef = useRef<number|null>(null);

  // Speed-based simulated pressure for mouse/touch (no real stylus)
  const hasPressureRef = useRef(false);        // true once real tablet pressure detected
  const simulatedPressureRef = useRef(0.8);    // EMA-smoothed simulated pressure
  const lastMoveTimeRef = useRef(0);           // performance.now() of last draw() call

  // Stroke tracking for fade
  const strokeLengthRef = useRef(0);   // accumulated pixel length of current stroke
  const prevPointRef = useRef<{ x: number; y: number } | null>(null);

  // End-fade support: save the canvas state before each stroke and record every
  // point so we can re-render the stroke with end-fade at pen-up.
  interface StrokePoint { x: number; y: number; sl: number; pressure: number; speed: number; }
  const preStrokeImageRef = useRef<ImageData | null>(null);
  const strokePointsRef = useRef<StrokePoint[]>([]);

  // Load custom brush image when texture changes
  useEffect(() => {
    const tex = state.customBrushTexture;
    if (!tex) { customImgRef.current = null; customImgUrlRef.current = null; return; }
    if (tex === customImgUrlRef.current) return;
    const img = new Image();
    img.onload = () => { customImgRef.current = img; customImgUrlRef.current = tex; };
    img.src = tex;
  }, [state.customBrushTexture]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    // willReadFrequently is required for getImageData reliability across browsers.
    // Without it, hardware-accelerated contexts throw "invalid state" on pixel reads.
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    contextRef.current = ctx;
    if (initialDataUrl) {
      const img = new Image();
      img.onload = () => { ctx.clearRect(0, 0, width, height); ctx.drawImage(img, 0, 0); saveHistoryState(canvas); };
      img.src = initialDataUrl;
    } else {
      ctx.clearRect(0, 0, width, height);
      saveHistoryState(canvas);
    }
  }, [width, height, initialDataUrl]);

  const saveHistoryState = useCallback((canvas: HTMLCanvasElement) => {
    // Compute max history depth based on canvas size to prevent memory exhaustion.
    // Budget: 200 MB total for history. Each state = width*height*4 bytes.
    const bytesPerState = canvas.width * canvas.height * 4;
    const maxHistory = Math.max(5, Math.min(50, Math.floor(200_000_000 / bytesPerState)));

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

    // Truncate any redo states that come after the current step, then append.
    // Uses refs (not state) so there is never a stale-closure mismatch between
    // the step written here and the step read by undo/redo.
    historyRef.current = historyRef.current.slice(0, historyStepRef.current + 1);
    historyRef.current.push(imageData);
    if (historyRef.current.length > maxHistory) {
      historyRef.current = historyRef.current.slice(historyRef.current.length - maxHistory);
    }
    historyStepRef.current = historyRef.current.length - 1;
  }, []);

  const undo = useCallback(() => {
    if (historyStepRef.current > 0) {
      historyStepRef.current -= 1;
      contextRef.current?.putImageData(historyRef.current[historyStepRef.current], 0, 0);
    }
  }, []);

  const redo = useCallback(() => {
    if (historyStepRef.current < historyRef.current.length - 1) {
      historyStepRef.current += 1;
      contextRef.current?.putImageData(historyRef.current[historyStepRef.current], 0, 0);
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle undo/redo for the ACTIVE layer canvas.  Every LayerCanvas
      // mounts its own useCanvas instance and all of them add this listener.
      // Without the isActive guard, every Ctrl+Z would undo on ALL layers at
      // once — which is the "multiple strokes undone" bug.
      if (!isActiveRef.current) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        if (e.shiftKey) redo(); else undo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);

  const updateState = useCallback((updates: Partial<CanvasState>) => {
    setState((prev) => ({ ...prev, ...updates }));
  }, []);

  const clear = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !contextRef.current) return;
    contextRef.current.clearRect(0, 0, canvas.width, canvas.height);
    saveHistoryState(canvas);
  }, [saveHistoryState]);

  const hexToRgba = (hex: string, alpha: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha / 100})`;
  };

  const floodFill = (startX: number, startY: number, fillColorStr: string) => {
    const canvas = canvasRef.current;
    const ctx = contextRef.current;
    if (!canvas || !ctx) return;

    const s = stateRef.current;
    const {
      bucketSubTool = 'bucket',
      bucketStrength = 100,
      bucketExpansion = 0,
      bucketGapRecognition = false,
      bucketContinuousFilling = false,
      bucketUnderLine = false,
      bucketEdgeFill = false,
    } = s;

    const isEraserMode = bucketSubTool === 'eraser-bucket' || bucketSubTool === 'surrounding-eraser';
    const isSurroundingMode = bucketSubTool === 'surrounding-fill' || bucketSubTool === 'surrounding-eraser';

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = imageData.data;
    const W = canvas.width;
    const H = canvas.height;

    // Parse fill color
    let fillR = 0, fillG = 0, fillB = 0;
    if (fillColorStr.startsWith('#')) {
      fillR = parseInt(fillColorStr.slice(1, 3), 16);
      fillG = parseInt(fillColorStr.slice(3, 5), 16);
      fillB = parseInt(fillColorStr.slice(5, 7), 16);
    }

    // Read target color directly from pixel buffer (no heap allocation)
    const to = (startY * W + startX) * 4;
    const tR = pixels[to], tG = pixels[to + 1], tB = pixels[to + 2], tA = pixels[to + 3];

    // Strength = color tolerance: RGBA Manhattan distance threshold for matchAt.
    // Strength 0 = exact color match only; Strength 100 = any pixel matches.
    // Max possible RGBA Manhattan distance = 255*4 = 1020.
    // Gap recognition adds a minimum tolerance of 80 to bridge hairline gaps in linework.
    const strengthTolerance = Math.round((bucketStrength / 100) * 1020);
    const matchTolerance = Math.max(strengthTolerance, bucketGapRecognition ? 80 : 0);

    // Inline pixel match — no array allocation per pixel
    // Declared as `let` so Edge Fill can replace it with a gap-aware version below.
    let matchAt = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const o = (y * W + x) * 4;
      if (matchTolerance > 0) {
        return (Math.abs(pixels[o] - tR) + Math.abs(pixels[o + 1] - tG) +
                Math.abs(pixels[o + 2] - tB) + Math.abs(pixels[o + 3] - tA)) <= matchTolerance;
      }
      return pixels[o] === tR && pixels[o + 1] === tG && pixels[o + 2] === tB && pixels[o + 3] === tA;
    };

    // Opacity controls how transparent the applied paint is — fully independent of tolerance.
    const fillAlpha = s.opacity / 100;
    const eraseAmount = Math.round((s.opacity / 100) * 255);
    const fullyOpaque = fillAlpha >= 1;

    // Early-exit: bail out when paintAt would be a no-op for every matching pixel.
    // Without this guard, paint-during-traversal leaves pixels unchanged so matchAt
    // keeps returning true, causing the scanline to traverse the entire canvas for nothing.
    // Skip for surrounding modes: the target pixel is only the seed for flood-fill selection;
    // the actual painting targets the *inverse* region, so target-pixel checks don't apply.
    if (!isSurroundingMode) {
      if (isEraserMode) {
        if (tA === 0) return; // target is already transparent — erasing does nothing
      } else {
        if (fillAlpha <= 0) return; // zero-opacity fill doesn't change any pixel
        // Same opaque color fill on an opaque pixel — no visible change
        if (fullyOpaque && fillR === tR && fillG === tG && fillB === tB && tA === 255) return;
      }
    }

    // Paint a single pixel at flat index idx
    const paintAt = (idx: number) => {
      const o = idx * 4;
      if (bucketUnderLine && !isEraserMode && pixels[o + 3] >= 128) {
        const br = (pixels[o] * 299 + pixels[o + 1] * 587 + pixels[o + 2] * 114) / 1000;
        if (br < 80) return;
      }
      if (isEraserMode) {
        pixels[o + 3] = Math.max(0, pixels[o + 3] - eraseAmount);
      } else if (fullyOpaque) {
        pixels[o] = fillR; pixels[o + 1] = fillG; pixels[o + 2] = fillB; pixels[o + 3] = 255;
      } else {
        const dstA = pixels[o + 3] / 255;
        const outA = fillAlpha + dstA * (1 - fillAlpha);
        if (outA <= 0) return;
        const inv = 1 / outA;
        const sw = fillAlpha * inv;
        const dw = dstA * (1 - fillAlpha) * inv;
        pixels[o]     = (fillR * sw + pixels[o]     * dw + 0.5) | 0;
        pixels[o + 1] = (fillG * sw + pixels[o + 1] * dw + 0.5) | 0;
        pixels[o + 2] = (fillB * sw + pixels[o + 2] * dw + 0.5) | 0;
        pixels[o + 3] = (outA * 255 + 0.5) | 0;
      }
    };

    // O(W·H) separable dilation: two 1-D passes (horizontal then vertical)
    const dilate = (mask: Uint8Array<ArrayBufferLike>, radius: number): Uint8Array => {
      const tmp = new Uint8Array(W * H);
      for (let y = 0; y < H; y++) {
        let last = -1 - radius;
        for (let x = 0; x < W; x++) { if (mask[y * W + x]) last = x; if (x - last <= radius) tmp[y * W + x] = 1; }
        last = W + radius;
        for (let x = W - 1; x >= 0; x--) { if (mask[y * W + x]) last = x; if (last - x <= radius) tmp[y * W + x] = 1; }
      }
      const result = new Uint8Array(W * H);
      for (let x = 0; x < W; x++) {
        let last = -1 - radius;
        for (let y = 0; y < H; y++) { if (tmp[y * W + x]) last = y; if (y - last <= radius) result[y * W + x] = 1; }
        last = H + radius;
        for (let y = H - 1; y >= 0; y--) { if (tmp[y * W + x]) last = y; if (last - y <= radius) result[y * W + x] = 1; }
      }
      return result;
    };

    const erode = (mask: Uint8Array<ArrayBufferLike>, radius: number): Uint8Array => {
      const comp = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) comp[i] = mask[i] ? 0 : 1;
      const d = dilate(comp, radius);
      const result = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) result[i] = d[i] ? 0 : 1;
      return result;
    };

    // ── Edge Fill: dilate non-matching pixels to virtually close gaps in linework ──
    // Builds a mask of every pixel that does NOT match the seed color (drawn lines /
    // edges), then dilates it by GAP_RADIUS. The dilation makes each line "thicker" on
    // both sides, so gaps narrower than 2×GAP_RADIUS are bridged — the two dilated walls
    // meet in the middle and the fill cannot cross. Gaps wider than 2×GAP_RADIUS remain
    // open, giving graceful degradation (normal fill behavior at those openings).
    //
    // GAP_RADIUS = 6 → bridges gaps up to ~12 px; halos shrink the fillable zone by ~6 px
    // near each line edge (acceptable for typical interiors > 20 px across).
    // rawEdge is built with a flat-index loop — ~3× faster than calling baseMatchAt(x,y)
    // per pixel because it avoids per-call overhead and bounds checks.
    // EDGE_FILL_GAP_RADIUS bridges gaps up to 2× this value wide.
    // After the flood fill, we expand the mask back by this radius so the fill
    // reaches right up to the actual rawEdge pixels (no halo).
    const EDGE_FILL_GAP_RADIUS = 6;
    let edgeFillClosedEdge: Uint8Array | null = null;
    let edgeFillRawEdge: Uint8Array | null = null;
    if (bucketEdgeFill) {
      const baseMatchAt = matchAt;
      const rawEdge = new Uint8Array(W * H);
      if (matchTolerance > 0) {
        for (let i = 0; i < W * H; i++) {
          const o = i * 4;
          if ((Math.abs(pixels[o] - tR) + Math.abs(pixels[o + 1] - tG) +
               Math.abs(pixels[o + 2] - tB) + Math.abs(pixels[o + 3] - tA)) > matchTolerance) {
            rawEdge[i] = 1;
          }
        }
      } else {
        for (let i = 0; i < W * H; i++) {
          const o = i * 4;
          if (pixels[o] !== tR || pixels[o + 1] !== tG || pixels[o + 2] !== tB || pixels[o + 3] !== tA) {
            rawEdge[i] = 1;
          }
        }
      }
      const closedEdge = dilate(rawEdge, EDGE_FILL_GAP_RADIUS);
      edgeFillClosedEdge = closedEdge;
      edgeFillRawEdge = rawEdge;
      matchAt = (x: number, y: number): boolean => {
        if (x < 0 || y < 0 || x >= W || y >= H) return false;
        // Always allow the exact seed pixel so the fill has a starting point
        if (x === startX && y === startY) return baseMatchAt(x, y);
        return baseMatchAt(x, y) && closedEdge[y * W + x] === 0;
      };
    }

    // Span-based flood fill that marks pixels in `selected` (Uint8Array mask).
    // Row-major traversal: each span is a contiguous horizontal run — sequential memory
    // access is cache-friendly (stride=1 vs stride=W for column-based fills).
    // `selected` doubles as the visited marker — no separate visited array needed.
    // Stack depth is O(H) instead of O(W·H), drastically reducing JS array overhead.
    const runFloodFillMask = (selected: Uint8Array) => {
      if (!matchAt(startX, startY)) return;
      // Stack stores [y, x1, x2, dy] tuples (4 ints per entry)
      const stack: number[] = [];

      // Seed: expand the initial span horizontally from startX along startY
      let sx1 = startX, sx2 = startX;
      while (sx1 > 0 && matchAt(sx1 - 1, startY)) sx1--;
      while (sx2 < W - 1 && matchAt(sx2 + 1, startY)) sx2++;
      const seedBase = startY * W;
      for (let x = sx1; x <= sx2; x++) selected[seedBase + x] = 1;
      // Push scan upward and downward from the seed span
      stack.push(startY, sx1, sx2, -1, startY, sx1, sx2, 1);

      while (stack.length > 0) {
        const dy = stack.pop()!;
        const x2 = stack.pop()!;
        const x1 = stack.pop()!;
        const y  = stack.pop()!;
        const ny = y + dy;
        if (ny < 0 || ny >= H) continue;
        const base = ny * W;

        let x = x1;
        while (x <= x2) {
          // Skip pixels already visited or not matching
          if (selected[base + x] || !matchAt(x, ny)) { x++; continue; }
          // Expand the new span left and right from this pixel
          let nx1 = x, nx2 = x;
          while (nx1 > 0 && !selected[base + nx1 - 1] && matchAt(nx1 - 1, ny)) nx1--;
          while (nx2 < W - 1 && !selected[base + nx2 + 1] && matchAt(nx2 + 1, ny)) nx2++;
          // Mark entire span as selected (visited)
          for (let xi = nx1; xi <= nx2; xi++) selected[base + xi] = 1;
          // Continue in the same direction for the next row
          stack.push(ny, nx1, nx2, dy);
          // Parts extending beyond the parent span need a reverse-direction scan
          if (nx1 < x1) stack.push(ny, nx1, x1 - 1, -dy);
          if (nx2 > x2) stack.push(ny, x2 + 1, nx2, -dy);
          x = nx2 + 1;
        }
      }
    };

    // Edge fill always uses the mask path so we can apply the expand-back step below.
    const needsMask = bucketExpansion !== 0 || isSurroundingMode || bucketEdgeFill;

    if (!needsMask && !bucketContinuousFilling) {
      // ── ULTRA-FAST PATH (default bucket): Uint32 pixel ops, no visited array ──
      // Conditions: exact-match tolerance (0), opaque fill, not eraser, not underLine mode.
      // Key insight: painting a pixel changes its Uint32 value from targetPx → fillPx, so the
      // span scanner naturally won't re-enter it — no separate 2 MB visited array needed.
      // Uint32Array collapses 4 Uint8 channel reads/writes into 1 op, cutting per-pixel
      // memory accesses by ~5× compared to the generic span path below.
      const useUltraFast = matchTolerance === 0 && fullyOpaque && !isEraserMode && !bucketUnderLine && !bucketEdgeFill;

      if (useUltraFast) {
        const px32 = new Uint32Array(imageData.data.buffer);
        // Little-endian RGBA → Uint32: 0xAABBGGRR
        const targetPx = ((tA << 24) | (tB << 16) | (tG << 8) | tR) >>> 0;
        const fillPx   = ((255  << 24) | (fillB << 16) | (fillG << 8) | fillR) >>> 0;

        if (px32[startY * W + startX] !== targetPx) { ctx.putImageData(imageData, 0, 0); return; }

        // Seed: full horizontal span on startY
        let sx1 = startX, sx2 = startX;
        const seedRow = startY * W;
        while (sx1 > 0 && px32[seedRow + sx1 - 1] === targetPx) sx1--;
        while (sx2 < W - 1 && px32[seedRow + sx2 + 1] === targetPx) sx2++;
        for (let x = sx1; x <= sx2; x++) px32[seedRow + x] = fillPx;

        const stack: number[] = [startY, sx1, sx2, -1, startY, sx1, sx2, 1];
        while (stack.length > 0) {
          const dy = stack.pop()!;
          const x2 = stack.pop()!;
          const x1 = stack.pop()!;
          const y  = stack.pop()!;
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const base = ny * W;
          let x = x1;
          while (x <= x2) {
            if (px32[base + x] !== targetPx) { x++; continue; }
            let nx1 = x, nx2 = x;
            while (nx1 > 0 && px32[base + nx1 - 1] === targetPx) nx1--;
            while (nx2 < W - 1 && px32[base + nx2 + 1] === targetPx) nx2++;
            for (let xi = nx1; xi <= nx2; xi++) px32[base + xi] = fillPx;
            stack.push(ny, nx1, nx2, dy);
            if (nx1 < x1) stack.push(ny, nx1, x1 - 1, -dy);
            if (nx2 > x2) stack.push(ny, x2 + 1, nx2, -dy);
            x = nx2 + 1;
          }
        }
      } else {
        // ── SPAN PATH: tolerance / semi-opacity / eraser / underLine modes ──
        // Uses a visited mask because painting may not change the Uint8 match condition.
        const visited = new Uint8Array(W * H);

        if (!matchAt(startX, startY)) { ctx.putImageData(imageData, 0, 0); return; }
        let sx1 = startX, sx2 = startX;
        while (sx1 > 0 && matchAt(sx1 - 1, startY)) sx1--;
        while (sx2 < W - 1 && matchAt(sx2 + 1, startY)) sx2++;
        const seedBase = startY * W;
        for (let x = sx1; x <= sx2; x++) { paintAt(seedBase + x); visited[seedBase + x] = 1; }

        const stack: number[] = [startY, sx1, sx2, -1, startY, sx1, sx2, 1];
        while (stack.length > 0) {
          const dy = stack.pop()!;
          const x2 = stack.pop()!;
          const x1 = stack.pop()!;
          const y  = stack.pop()!;
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          const base = ny * W;
          let x = x1;
          while (x <= x2) {
            if (visited[base + x] || !matchAt(x, ny)) { x++; continue; }
            let nx1 = x, nx2 = x;
            while (nx1 > 0 && !visited[base + nx1 - 1] && matchAt(nx1 - 1, ny)) nx1--;
            while (nx2 < W - 1 && !visited[base + nx2 + 1] && matchAt(nx2 + 1, ny)) nx2++;
            for (let xi = nx1; xi <= nx2; xi++) { paintAt(base + xi); visited[base + xi] = 1; }
            stack.push(ny, nx1, nx2, dy);
            if (nx1 < x1) stack.push(ny, nx1, x1 - 1, -dy);
            if (nx2 > x2) stack.push(ny, x2 + 1, nx2, -dy);
            x = nx2 + 1;
          }
        }
      }
    } else {
      // ── MASK PATH: build selection mask for expansion / surrounding / global fill ──
      const selected = new Uint8Array(W * H);

      if (bucketContinuousFilling) {
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++)
            if (matchAt(x, y)) selected[y * W + x] = 1;
      } else {
        runFloodFillMask(selected);
      }

      // ── Edge Fill expand-back ─────────────────────────────────────────────
      // The flood fill above stopped EDGE_FILL_GAP_RADIUS pixels short of the
      // actual drawn lines (the virtual walls create a narrow halo). We now
      // expand the selection by that same radius, then mask against rawEdge so
      // we reach right up to the line boundary without crossing it.
      // The expansion does NOT leak through gaps because the gap pixels sit on
      // the far side of rawEdge — the expansion by GAP_RADIUS only reaches the
      // rawEdge pixels on the near side, which are then masked out.
      if (bucketEdgeFill && edgeFillRawEdge && !isSurroundingMode && !bucketContinuousFilling) {
        const expanded = dilate(selected, EDGE_FILL_GAP_RADIUS);
        for (let i = 0; i < W * H; i++) {
          selected[i] = edgeFillRawEdge[i] ? 0 : expanded[i];
        }
      }

      let finalMask: Uint8Array<ArrayBufferLike> = selected;

      if (isSurroundingMode && bucketExpansion === 0) {
        // ── SURROUNDING FAST PATH: paint inverse region without allocating an inv array ──
        // Saves one O(W·H) Uint8Array allocation by painting !selected[i] inline.
        for (let i = 0; i < W * H; i++) {
          if (!selected[i]) paintAt(i);
        }
      } else {
        if (isSurroundingMode) {
          const inv = new Uint8Array(W * H);
          for (let i = 0; i < W * H; i++) inv[i] = selected[i] ? 0 : 1;
          finalMask = inv;
        }

        if (bucketExpansion !== 0) {
          const radius = Math.abs(bucketExpansion);
          finalMask = bucketExpansion > 0 ? dilate(finalMask, radius) : erode(finalMask, radius);
        }

        for (let i = 0; i < W * H; i++) {
          if (finalMask[i]) paintAt(i);
        }
      }
    }

    ctx.putImageData(imageData, 0, 0);
  };

  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    let clientX, clientY;
    if ('touches' in e) {
      // touchend / touchcancel have an empty `touches` list — use `changedTouches`
      // which always contains the last known position of the released finger.
      const list = e.touches.length > 0 ? e.touches : e.changedTouches;
      if (list.length === 0) return { x: 0, y: 0 };
      clientX = list[0].clientX; clientY = list[0].clientY;
    } else {
      clientX = e.clientX; clientY = e.clientY;
    }
    if (coordTransformRef.current) {
      return coordTransformRef.current(clientX, clientY);
    }
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.round((clientX - rect.left) * scaleX),
      y: Math.round((clientY - rect.top) * scaleY)
    };
  };

  // ── Pressure curve: map raw pressure through cubic bezier (P0=0,0 P3=1,1) ─────
  const applyCurve = (t: number, x1: number, y1: number, x2: number, y2: number): number => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0, hi = 1, u = t;
    for (let i = 0; i < 10; i++) {
      const bx = 3 * x1 * u * (1 - u) * (1 - u) + 3 * x2 * u * u * (1 - u) + u * u * u;
      if (Math.abs(bx - t) < 0.0005) break;
      if (bx < t) lo = u; else hi = u;
      u = (lo + hi) / 2;
    }
    return 3 * y1 * u * (1 - u) * (1 - u) + 3 * y2 * u * u * (1 - u) + u * u * u;
  };

  // ── Helper: apply brush context settings ──────────────────────────────────────
  const applyBrushFilter = (
    ctx: CanvasRenderingContext2D, s: BrushSettings, progress: number,
    mappedPressure: number = 1, speedNorm: number = 0
  ) => {
    const blur = s.blurringDegree > 0
      ? s.blurringStart + (s.blurringEnd - s.blurringStart) * progress
      : 0;
    const jBlur = s.jitterBlurring > 0 ? Math.random() * s.jitterBlurring * 0.3 : 0;
    const pBlur = s.pressureBlurring > 0 ? (1 - mappedPressure) * s.pressureBlurring * 0.3 : 0;
    const sBlur = s.speedBlurring > 0 ? speedNorm * s.speedBlurring * 0.3 : 0;
    const totalBlur = (blur + jBlur) * s.blurringDegree / 100 + pBlur + sBlur;
    // Avoid redundant filter assignments — ctx.filter forces a GPU state flush every time.
    const newFilter = totalBlur > 0.3 ? `blur(${totalBlur.toFixed(1)}px)` : 'none';
    if (newFilter !== lastFilterRef.current) {
      ctx.filter = newFilter;
      lastFilterRef.current = newFilter;
    }
  };

  // Start fade: ramps from startValue → 100% over a brush-proportional zone.
  // Uses t² so the very tip tapers to a sharper, finer point.
  const getStartFadeMult = (s: BrushSettings, strokeLength: number, brushSize: number) => {
    const fadeZone = Math.max(20, brushSize * 6);
    const t = Math.min(1, strokeLength / fadeZone);
    const tc = t; // linear ramp — quadratic caused sub-pixel dots at the stroke tip
    const thicknessMod = (s.thicknessStart / 100) + (1 - s.thicknessStart / 100) * tc;
    const opacityMod   = (s.opacityStart   / 100) + (1 - s.opacityStart   / 100) * tc;
    return { thicknessMod, opacityMod };
  };

  // End fade: ramps from 100% → endValue over a brush-proportional zone at the
  // end of the stroke.  Requires the total stroke length (known only at pen-up).
  const getEndFadeMult = (s: BrushSettings, strokeLength: number, totalLength: number, brushSize: number) => {
    const fadeZone = Math.max(20, brushSize * 6);
    const distFromEnd = totalLength - strokeLength;
    const t = Math.min(1, distFromEnd / fadeZone);
    const tc = t; // linear ramp — matches the start-fade curve
    const thicknessMod = (s.thicknessEnd / 100) + (1 - s.thicknessEnd / 100) * tc;
    const opacityMod   = (s.opacityEnd   / 100) + (1 - s.opacityEnd   / 100) * tc;
    return { thicknessMod, opacityMod };
  };

  // Combined start + end fade (used when re-rendering with known total length).
  const getCombinedFadeMult = (s: BrushSettings, strokeLength: number, totalLength: number, brushSize: number) => {
    const start = getStartFadeMult(s, strokeLength, brushSize);
    const end   = getEndFadeMult(s, strokeLength, totalLength, brushSize);
    return {
      thicknessMod: start.thicknessMod * end.thicknessMod,
      opacityMod:   start.opacityMod   * end.opacityMod,
    };
  };

  // Apply jitter offset to a point.
  // When strokeAngle is supplied, scatter is applied perpendicular to the stroke direction.
  const applyJitter = (x: number, y: number, s: BrushSettings, size: number, strokeAngle?: number) => {
    if (s.jitterPosition === 0) return { x, y };
    const jitterRange = size * (s.jitterPosition / 100) * 2;
    const amt = (Math.random() - 0.5) * jitterRange;
    if (s.jitterPositionVertical) {
      return { x, y: y + (Math.random() - 0.5) * jitterRange };
    }
    if (strokeAngle !== undefined) {
      // Perpendicular to stroke direction
      const perpAngle = strokeAngle + Math.PI / 2;
      return { x: x + Math.cos(perpAngle) * amt, y: y + Math.sin(perpAngle) * amt };
    }
    const jx = (Math.random() - 0.5) * jitterRange;
    const jy = (Math.random() - 0.5) * jitterRange;
    return { x: x + jx, y: y + jy };
  };

  // ── Catmull-Rom sub-sampling ───────────────────────────────────────────────
  // Samples evenly-distributed points along the CR segment from p1 → p2.
  // p0 and p3 are tangent-context points (not endpoints of the sampled region).
  // Uses the standard uniform-parameterisation CR cubic formula:
  //   q(t) = 0.5 * [2p1 + (-p0+p2)t + (2p0-5p1+4p2-p3)t² + (-p0+3p1-3p2+p3)t³]
  const sampleCatmullRom = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    p3: { x: number; y: number },
    minStep: number
  ): Array<{ x: number; y: number }> => {
    const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(2, Math.ceil(chord / minStep));
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t  = i / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      pts.push({
        x: 0.5 * (
          2 * p1.x +
          (-p0.x + p2.x) * t +
          ( 2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
        ),
        y: 0.5 * (
          2 * p1.y +
          (-p0.y + p2.y) * t +
          ( 2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
        ),
      });
    }
    return pts;
  };

  // ── Quadratic Bezier sub-sampling ─────────────────────────────────────────
  // Samples evenly-distributed points along a quadratic bezier from p0→p2
  // with p1 as the control point.  minStep is the maximum distance between
  // consecutive samples (smaller = finer).
  const sampleBezier = (
    p0: { x: number; y: number },
    p1: { x: number; y: number },
    p2: { x: number; y: number },
    minStep: number
  ): Array<{ x: number; y: number }> => {
    const chord = Math.hypot(p2.x - p0.x, p2.y - p0.y);
    const steps = Math.max(2, Math.ceil(chord / minStep));
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const t  = i / steps;
      const mt = 1 - t;
      pts.push({
        x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
        y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
      });
    }
    return pts;
  };

  // ── Custom brush: stamp texture image along stroke ────────────────────────────
  // Performance: the tinted stamp canvas is cached per (color, base-size) so it
  // is only recreated when the user changes color or brush size — not every stamp.
  const stampCustomBrush = (
    fromX: number, fromY: number, toX: number, toY: number,
    img: HTMLImageElement, stampSize: number, alpha: number,
    s: BrushSettings, strokeLengthAtSegStart: number, pressure: number, brushBaseSize: number,
    totalStrokeLength?: number, speedNorm: number = 0
  ) => {
    const ctx = contextRef.current;
    if (!ctx) return;

    // Spacing factor: percentage of effective stamp size, accounting for dot setting.
    // Spacing is computed dynamically per stamp so that tapered (small) sections
    // produce proportionally closer stamps and always remain visually continuous.
    const dotExtra = 1 + s.dot / 100 * 5;
    const spacingFactor = Math.max(0.01, (s.spacing / 100) * dotExtra);

    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;

    const strokeAngle = Math.atan2(dy, dx);

    const mappedPressure = applyCurve(pressure, s.pressureCurveX1, s.pressureCurveY1, s.pressureCurveX2, s.pressureCurveY2);
    const pressureThickMult = s.pressureThickness > 0 ? 1 - (1 - mappedPressure) * (s.pressureThickness / 100) : 1;
    const pressureOpacMult  = s.pressureOpacity  > 0 ? 1 - (1 - mappedPressure) * (s.pressureOpacity  / 100) : 1;
    const speedThickMult = s.speedThickness > 0 ? 1 - speedNorm * (s.speedThickness / 100) : 1;
    const speedOpacMult  = s.speedOpacity  > 0 ? 1 - speedNorm * (s.speedOpacity  / 100) : 1;

    // Build/reuse the tinted stamp canvas (tinted at base size, scaled when drawn).
    // Cache key includes the texture src so a mid-session texture swap is caught.
    const baseStampPx = Math.max(1, Math.ceil(stampSize));
    const color = stateRef.current.color;
    const imgSrc = img.src;
    const cache = tintedStampCacheRef.current;
    let tintedCanvas: HTMLCanvasElement;
    if (cache && cache.color === color && cache.size === baseStampPx && (cache as any).src === imgSrc) {
      tintedCanvas = cache.canvas;
    } else {
      const tc = document.createElement('canvas');
      tc.width = baseStampPx; tc.height = baseStampPx;
      const tmpCtx = tc.getContext('2d')!;
      tmpCtx.drawImage(img, 0, 0, baseStampPx, baseStampPx);
      tmpCtx.globalCompositeOperation = 'source-in';
      tmpCtx.fillStyle = hexToRgba(color, 100);
      tmpCtx.fillRect(0, 0, baseStampPx, baseStampPx);
      const newCache = { color, size: baseStampPx, canvas: tc } as any;
      newCache.src = imgSrc;
      tintedStampCacheRef.current = newCache;
      tintedCanvas = tc;
    }

    // Aspect scale
    const aspectScaleX = s.aspect >= 0 ? 1 + (s.aspect / 99) : 1;
    const aspectScaleY = s.aspect < 0 ? 1 + (-s.aspect / 99) : 1;

    // stampAccRef stores remaining distance to the next stamp (carried over from the
    // previous segment). Starting at 0 means stamp at the very beginning of the stroke.
    let d = stampAccRef.current;

    while (d <= dist) {
      const t = d / dist;
      const stampSL = strokeLengthAtSegStart + d;
      const { thicknessMod, opacityMod } = totalStrokeLength !== undefined
        ? getCombinedFadeMult(s, stampSL, totalStrokeLength, brushBaseSize)
        : getStartFadeMult(s, stampSL, brushBaseSize);
      const baseSize = stampSize * pressureThickMult * speedThickMult;
      const baseAlpha = alpha * (s.patternOpacity / 100) * pressureOpacMult * speedOpacMult;
      const effSize = s.fixedThickness ? baseSize : baseSize * thicknessMod;
      // Dynamic spacing: proportional to the actual rendered size at this point so
      // tapered sections receive denser stamps and never produce visible gaps.
      const dynamicSpacing = Math.max(0.5, effSize * spacingFactor);
      const effAlpha = baseAlpha * opacityMod;
      const effAlphaFinal = Math.min(1, Math.max(0,
        s.jitterOpacity > 0 ? effAlpha * (1 - Math.random() * s.jitterOpacity / 100) : effAlpha
      ));

      const sx = fromX + dx * t;
      const sy = fromY + dy * t;
      // Scatter perpendicular to stroke direction
      const { x: jx, y: jy } = applyJitter(sx, sy, s, effSize, strokeAngle);

      // Rotation
      let angle = (s.initialAngle * Math.PI) / 180;
      if (s.followingRotation) angle += strokeAngle;
      if (s.jitterAngle > 0) angle += (Math.random() - 0.5) * s.jitterAngle * 0.035 * Math.PI * 2;

      applyBrushFilter(ctx, s, stampSL / Math.max(1, strokeLengthRef.current), mappedPressure, speedNorm);

      ctx.save();
      ctx.translate(jx, jy);
      ctx.rotate(angle);
      ctx.scale(aspectScaleX, aspectScaleY);
      ctx.globalAlpha = effAlphaFinal;
      // Draw the pre-tinted canvas scaled to effSize (avoids per-stamp canvas creation)
      ctx.drawImage(tintedCanvas, -effSize / 2, -effSize / 2, effSize, effSize);
      ctx.restore();

      d += dynamicSpacing;
    }
    // Carry remaining distance to next stamp into the next segment.
    stampAccRef.current = d - dist;
  };

  // ── Regular brush: stamp circles along stroke (replaces ctx.lineTo for pen/eraser) ──
  // Uses the same spacing/accumulator logic as stampCustomBrush so all brushes
  // share consistent, evenly-spaced stamps with full pressure and jitter support.
  const stampRegularBrush = (
    fromX: number, fromY: number, toX: number, toY: number,
    stampSize: number, alpha: number, s: BrushSettings,
    strokeLengthAtSegStart: number, pressure: number, brushBaseSize: number,
    fillStyle: string, totalStrokeLength?: number, speedNorm: number = 0
  ) => {
    const ctx = contextRef.current;
    if (!ctx) return;

    // Spacing factor: percentage of effective stamp size, accounting for dot setting.
    // Computed dynamically per stamp so tapered sections remain visually continuous.
    const dotExtra = 1 + s.dot / 100 * 5;
    const spacingFactor = Math.max(0.01, (s.spacing / 100) * dotExtra);

    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return;

    const strokeAngle = Math.atan2(dy, dx);

    const mappedPressure = applyCurve(pressure, s.pressureCurveX1, s.pressureCurveY1, s.pressureCurveX2, s.pressureCurveY2);
    const pressureThickMult = s.pressureThickness > 0 ? 1 - (1 - mappedPressure) * (s.pressureThickness / 100) : 1;
    const pressureOpacMult  = s.pressureOpacity  > 0 ? 1 - (1 - mappedPressure) * (s.pressureOpacity  / 100) : 1;
    const speedThickMult = s.speedThickness > 0 ? 1 - speedNorm * (s.speedThickness / 100) : 1;
    const speedOpacMult  = s.speedOpacity  > 0 ? 1 - speedNorm * (s.speedOpacity  / 100) : 1;

    // Aspect scale
    const aspectScaleX = s.aspect >= 0 ? 1 + (s.aspect / 99) : 1;
    const aspectScaleY = s.aspect < 0 ? 1 + (-s.aspect / 99) : 1;
    const hasTransform = s.initialAngle !== 0 || aspectScaleX !== 1 || aspectScaleY !== 1;

    // stampAccRef stores remaining distance to next stamp (carried over between segments).
    let d = stampAccRef.current;

    ctx.fillStyle = fillStyle;

    // ── Fast-batch path ────────────────────────────────────────────────────────
    // When there is no per-stamp size/alpha variation (the common case: default brushes,
    // no jitter, no fade, no blur), ALL stamps in this segment share the same globalAlpha
    // and radius.  Batching every arc into one beginPath()/fill() call eliminates N-1
    // costly GPU rasterisation flushes and is the single biggest render speed-up.
    const canBatch = !hasTransform
      && s.jitterOpacity === 0 && s.jitterThickness === 0 && s.jitterPosition === 0
      && s.blurringDegree === 0 && s.pressureBlurring === 0 && s.speedBlurring === 0
      && totalStrokeLength === undefined
      && s.thicknessStart >= 100 && s.opacityStart >= 100;

    if (canBatch && dist > 0) {
      const effSize = stampSize * pressureThickMult * speedThickMult;
      const dynSpacing = Math.max(0.5, effSize * spacingFactor);
      const radius = Math.max(0.5, effSize / 2);
      const batchAlpha = Math.min(1, Math.max(0,
        alpha * (s.patternOpacity / 100) * pressureOpacMult * speedOpacMult
      ));
      applyBrushFilter(ctx, s, 0, mappedPressure, speedNorm);
      ctx.globalAlpha = batchAlpha;
      ctx.beginPath();
      while (d <= dist) {
        const t = d / dist;
        const sx = fromX + dx * t;
        const sy = fromY + dy * t;
        // moveTo start-of-arc so consecutive arcs aren't connected by implicit lines
        ctx.moveTo(sx + radius, sy);
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        d += dynSpacing;
      }
      ctx.fill();
      stampAccRef.current = d - dist;
      return;
    }

    while (d <= dist) {
      const t = d / dist;
      const stampSL = strokeLengthAtSegStart + d;
      const { thicknessMod, opacityMod } = totalStrokeLength !== undefined
        ? getCombinedFadeMult(s, stampSL, totalStrokeLength, brushBaseSize)
        : getStartFadeMult(s, stampSL, brushBaseSize);
      const thickJitter = s.jitterThickness > 0 ? 1 - Math.random() * s.jitterThickness / 100 : 1;
      const baseSize = stampSize * pressureThickMult * thickJitter * speedThickMult;
      const effSize = s.fixedThickness ? baseSize : baseSize * thicknessMod;
      // Dynamic spacing: proportional to effSize so tapered tips get denser stamps
      // and large brush sections maintain correct overlap without creating gaps.
      const dynamicSpacing = Math.max(0.5, effSize * spacingFactor);
      const baseAlpha = alpha * (s.patternOpacity / 100) * pressureOpacMult * speedOpacMult;
      const effAlpha = baseAlpha * opacityMod;
      const effAlphaFinal = Math.min(1, Math.max(0,
        s.jitterOpacity > 0 ? effAlpha * (1 - Math.random() * s.jitterOpacity / 100) : effAlpha
      ));

      const sx = fromX + dx * t;
      const sy = fromY + dy * t;
      // Scatter perpendicular to stroke direction
      const { x: jx, y: jy } = applyJitter(sx, sy, s, effSize, strokeAngle);

      applyBrushFilter(ctx, s, stampSL / Math.max(1, strokeLengthRef.current), mappedPressure, speedNorm);
      ctx.globalAlpha = effAlphaFinal;

      if (hasTransform) {
        ctx.save();
        ctx.translate(jx, jy);
        ctx.rotate((s.initialAngle * Math.PI) / 180);
        ctx.scale(aspectScaleX, aspectScaleY);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(0.5, effSize / 2), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(jx, jy, Math.max(0.5, effSize / 2), 0, Math.PI * 2);
        ctx.fill();
      }

      d += dynamicSpacing;
    }
    // Carry remaining distance to next stamp into the next segment.
    stampAccRef.current = d - dist;
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!contextRef.current || !canvasRef.current) return;
    if ('touches' in e && e.touches.length > 1) return;
    const { x, y } = getCoordinates(e);
    const s = stateRef.current;

    if (s.tool === "fill") {
      floodFill(x, y, s.color);
      saveHistoryState(canvasRef.current);
      return;
    }

    // Reset stroke tracking
    strokeLengthRef.current = 0;
    prevPointRef.current = { x, y };
    stampAccRef.current = 0;
    prevStampPosRef.current = { x, y };
    // Cancel any stale RAF queue from a previous stroke
    if (rafIdRef.current !== null) { cancelAnimationFrame(rafIdRef.current); rafIdRef.current = null; }
    pendingPtsRef.current = [];
    smoothP0Ref.current = null;
    smoothP1Ref.current = { x, y };
    tintedStampCacheRef.current = null; // invalidate stamp cache on new stroke
    lastMoveTimeRef.current = performance.now();
    simulatedPressureRef.current = 0.8;

    // Capture pre-stroke snapshot — only when the tool actually needs it.
    // getImageData on a full canvas is expensive (full GPU→CPU readback), so skip it
    // for simple pen/eraser strokes that have no end-fade configured.
    const canvas = canvasRef.current!;
    const _bs = s.brushSettings;
    const needsPreStroke = ['rectangle', 'circle', 'line', 'gradient'].includes(s.tool)
      || _bs.thicknessEnd < 100 || _bs.opacityEnd < 100;
    if (needsPreStroke) {
      const ctxSnap = canvas.getContext('2d', { willReadFrequently: true });
      preStrokeImageRef.current = ctxSnap ? ctxSnap.getImageData(0, 0, canvas.width, canvas.height) : null;
    } else {
      preStrokeImageRef.current = null;
    }
    strokePointsRef.current = [{ x, y, sl: 0, pressure: pressureRef.current, speed: 0 }];

    const ctx = contextRef.current;
    const bc = getBrushConfig(s.brushType);
    const bs = s.brushSettings;

    // Anti-aliasing
    ctx.imageSmoothingEnabled = bs.antiAliasing;

    // Composite mode
    if (s.tool === 'eraser') {
      ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'destination-out';
    } else if (bs.addOpacity) {
      ctx.globalCompositeOperation = 'lighter';
    } else if (bs.constantOpacity) {
      ctx.globalCompositeOperation = 'copy';
    } else {
      ctx.globalCompositeOperation = 'source-over';
    }
    if (alphaLock && s.tool !== 'eraser') ctx.globalCompositeOperation = 'source-atop';

    // Initial blur
    applyBrushFilter(ctx, bs, 0);

    const { thicknessMod, opacityMod } = getStartFadeMult(bs, 0, s.brushSize * bc.sizeMod * 10);
    const effSize = s.brushSize * bc.sizeMod * thicknessMod * 10;
    const effOpacity = (s.opacity / 100) * bc.opacityMod * opacityMod;

    ctx.lineWidth = effSize;
    ctx.lineCap = bc.lineCap;
    ctx.lineJoin = bc.lineJoin;
    ctx.strokeStyle = s.tool === 'eraser' ? 'rgba(0,0,0,1)' : hexToRgba(s.color, 100);
    ctx.globalAlpha = effOpacity;

    startPosRef.current = { x, y };
    setStartPos({ x, y });

    // Clone: first tap sets the source; subsequent taps begin cloning.
    if (s.tool === "clone") {
      if (!cloneSourceRef.current) {
        cloneSourceRef.current = { x, y };
        return;
      }
      // Snapshot current canvas so clone samples unmodified pixels.
      const ctxClone = canvas.getContext('2d', { willReadFrequently: true });
      cloneSnapRef.current = ctxClone ? ctxClone.getImageData(0, 0, canvas.width, canvas.height) : null;
    }

    isDrawingRef.current = true;
    setIsDrawing(true);
    lastFilterRef.current = ''; // force filter re-apply at start of every stroke

    if ((s.tool === "pen" || s.tool === "eraser") && !s.customBrushTexture) {
      // Place initial dot (skip for custom brush — stamping starts on move)
      const dotFill = s.tool === 'eraser' ? 'rgba(0,0,0,1)' : hexToRgba(s.color, 100);
      ctx.fillStyle = dotFill;
      const { x: jx, y: jy } = applyJitter(x, y, bs, effSize);
      ctx.beginPath();
      ctx.arc(jx, jy, Math.max(0.5, effSize / 2), 0, Math.PI * 2);
      ctx.fill();

      // ── Live symmetry: mirror initial dot ───────────────────────────────
      const sym = symmetryConfigRef.current;
      if (sym?.enabledRef.current) {
        const axX = sym.axisXRef.current, axY = sym.axisYRef.current;
        const mirrorDot = (mx: number, my: number) => {
          const { x: jmx, y: jmy } = applyJitter(mx, my, bs, effSize);
          ctx.beginPath(); ctx.arc(jmx, jmy, Math.max(0.5, effSize / 2), 0, Math.PI * 2); ctx.fill();
        };
        if (sym.verticalRef.current) mirrorDot(2 * axX - x, y);
        if (sym.horizontalRef.current) mirrorDot(x, 2 * axY - y);
        if (sym.verticalRef.current && sym.horizontalRef.current) mirrorDot(2 * axX - x, 2 * axY - y);
      }
    }
  };

  // ── Core pen/eraser stamp: called per queued pointer position ───────────────
  // Extracted from draw() so the RAF flush can replay queued events one-by-one.
  const _doPenMove = (x: number, y: number, rawPressure: number, time: number) => {
    const s = stateRef.current;
    const ctx = contextRef.current;
    if (!ctx || !canvasRef.current) return;
    const bc = getBrushConfig(s.brushType);
    const bs = s.brushSettings;

    // segDist0 must be computed BEFORE updating prevPoint (speed basis for pressure sim)
    const segDist0 = prevPointRef.current
      ? Math.hypot(x - prevPointRef.current.x, y - prevPointRef.current.y) : 0;
    strokeLengthRef.current += segDist0;
    prevPointRef.current = { x, y };

    const brushBaseSize = s.brushSize * 10; // 0.1 brushSize = exactly 1 canvas px
    const stampSize = brushBaseSize; // size is absolute: 0.1 brushSize = exactly 1 canvas px

    // ── Effective pressure ──────────────────────────────────────────────────
    if (rawPressure !== 0.5) hasPressureRef.current = true;
    const dt = Math.max(1, time - lastMoveTimeRef.current);
    lastMoveTimeRef.current = time;
    // segDist0 was computed before prevPoint was updated — correct speed basis.
    const speed = segDist0 / dt;
    const speedNorm = Math.min(1, speed / 1.5);

    let effectivePressure: number;
    if (hasPressureRef.current) {
      effectivePressure = rawPressure;
    } else {
      // fast strokes → lighter; slow strokes → heavier
      const target = 1 - speedNorm * 0.5; // 0.5 … 1.0
      simulatedPressureRef.current = simulatedPressureRef.current * 0.75 + target * 0.25;
      effectivePressure = simulatedPressureRef.current;
    }

    // Record point for end-fade re-render at pen-up (uses effectivePressure, not raw)
    strokePointsRef.current.push({ x, y, sl: strokeLengthRef.current, pressure: effectivePressure, speed: speedNorm });

    const fillStyle = s.tool === 'eraser' ? 'rgba(0,0,0,1)' : hexToRgba(s.color, 100);
    ctx.fillStyle = fillStyle;

    // ── Midpoint-bezier smoothing ───────────────────────────────────────────
    const rawPt = { x, y };
    const p0 = smoothP0Ref.current;
    const p1 = smoothP1Ref.current ?? rawPt;

    type Seg = { fx: number; fy: number; tx: number; ty: number };
    const segments: Seg[] = [];

    if (p0) {
      const prevMid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
      const currMid = { x: (p1.x + rawPt.x) / 2, y: (p1.y + rawPt.y) / 2 };
      const minStep = Math.max(0.5, stampSize * 0.05);
      const pts = sampleBezier(prevMid, p1, currMid, minStep);
      for (let i = 1; i < pts.length; i++) {
        segments.push({ fx: pts[i - 1].x, fy: pts[i - 1].y, tx: pts[i].x, ty: pts[i].y });
      }
    } else {
      const prev = prevStampPosRef.current ?? rawPt;
      segments.push({ fx: prev.x, fy: prev.y, tx: rawPt.x, ty: rawPt.y });
    }

    smoothP0Ref.current = p1;
    smoothP1Ref.current = rawPt;

    // ── Stamp each sub-segment ─────────────────────────────────────────────
    const isCustom = !!(s.customBrushTexture && customImgRef.current);
    const totalBezierLen = segments.reduce(
      (sum, seg) => sum + Math.hypot(seg.tx - seg.fx, seg.ty - seg.fy), 0
    );
    const initialSlCursor = Math.max(0, strokeLengthRef.current - totalBezierLen);
    let slCursor = initialSlCursor;
    const preLoopAcc = stampAccRef.current;

    // ── Mega-batch path: ONE ctx.beginPath/fill across ALL segments ────────
    // For default brushes (no jitter/fade/blur/transform), the old per-segment
    // loop issued N separate ctx.fill() GPU calls — one per bezier sub-segment.
    // Fast strokes create many segments (a 50px move at minStep=1 = 50 segments),
    // making N proportional to speed.  This single mega-batch eliminates all N-1
    // redundant GPU flushes and is the primary fix for fast-stroke lag.
    const hasTransformOrJitter = bs.initialAngle !== 0 || bs.aspect !== 0
      || bs.jitterOpacity > 0 || bs.jitterThickness > 0 || bs.jitterPosition > 0;
    const hasFadeOrBlur = bs.blurringDegree > 0 || bs.pressureBlurring > 0
      || bs.speedBlurring > 0 || bs.thicknessStart < 100 || bs.opacityStart < 100;
    const canMegaBatch = !isCustom && !hasTransformOrJitter && !hasFadeOrBlur;

    if (canMegaBatch && segments.length > 0) {
      const mappedP  = applyCurve(effectivePressure, bs.pressureCurveX1, bs.pressureCurveY1, bs.pressureCurveX2, bs.pressureCurveY2);
      const pThick   = bs.pressureThickness > 0 ? 1 - (1 - mappedP)   * (bs.pressureThickness / 100) : 1;
      const pOpac    = bs.pressureOpacity   > 0 ? 1 - (1 - mappedP)   * (bs.pressureOpacity   / 100) : 1;
      const sThick   = bs.speedThickness    > 0 ? 1 - speedNorm        * (bs.speedThickness    / 100) : 1;
      const sOpac    = bs.speedOpacity      > 0 ? 1 - speedNorm        * (bs.speedOpacity      / 100) : 1;
      const dotExtra = 1 + bs.dot / 100 * 5;
      const spacingF = Math.max(0.01, (bs.spacing / 100) * dotExtra);
      const effSize  = stampSize * pThick * sThick;
      const spacing  = Math.max(0.5, effSize * spacingF);
      const radius   = Math.max(0.5, effSize / 2);
      const alpha    = Math.min(1, (s.opacity / 100) * bc.opacityMod * (bs.patternOpacity / 100) * pOpac * sOpac);

      // Draw one pass of all stamps across all bezier segments into a single path.
      const drawMegaBatch = (segs: typeof segments, startAcc: number): number => {
        applyBrushFilter(ctx, bs, 0, mappedP, speedNorm);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        let d = startAcc;
        for (const seg of segs) {
          const dx = seg.tx - seg.fx, dy = seg.ty - seg.fy;
          const dist = Math.hypot(dx, dy);
          if (dist === 0) continue;
          while (d <= dist) {
            const t = d / dist;
            const sx = seg.fx + dx * t, sy = seg.fy + dy * t;
            ctx.moveTo(sx + radius, sy);
            ctx.arc(sx, sy, radius, 0, Math.PI * 2);
            d += spacing;
          }
          d -= dist;
        }
        ctx.fill();
        return d; // remaining distance from end of last segment
      };

      const postLoopAcc = drawMegaBatch(segments, preLoopAcc);
      stampAccRef.current = postLoopAcc;

      // Symmetry mirrors — same mega-batch logic, mirrored coordinates
      const sym = symmetryConfigRef.current;
      if (sym?.enabledRef.current) {
        const axX = sym.axisXRef.current, axY = sym.axisYRef.current;
        if (sym.verticalRef.current)
          drawMegaBatch(segments.map(sg => ({ fx: 2*axX-sg.fx, fy: sg.fy,    tx: 2*axX-sg.tx, ty: sg.ty    })), preLoopAcc);
        if (sym.horizontalRef.current)
          drawMegaBatch(segments.map(sg => ({ fx: sg.fx,    fy: 2*axY-sg.fy, tx: sg.tx,    ty: 2*axY-sg.ty })), preLoopAcc);
        if (sym.verticalRef.current && sym.horizontalRef.current)
          drawMegaBatch(segments.map(sg => ({ fx: 2*axX-sg.fx, fy: 2*axY-sg.fy, tx: 2*axX-sg.tx, ty: 2*axY-sg.ty })), preLoopAcc);
        stampAccRef.current = postLoopAcc;
      }
    } else {
      // ── Per-segment fallback for complex brushes (jitter/fade/blur/transform) ─
      for (const seg of segments) {
        const slAtStart = slCursor;
        slCursor += Math.hypot(seg.tx - seg.fx, seg.ty - seg.fy);

        if (isCustom) {
          stampCustomBrush(
            seg.fx, seg.fy, seg.tx, seg.ty,
            customImgRef.current!, stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, slAtStart, effectivePressure, brushBaseSize,
            undefined, speedNorm
          );
        } else {
          stampRegularBrush(
            seg.fx, seg.fy, seg.tx, seg.ty,
            stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, slAtStart, effectivePressure, brushBaseSize,
            fillStyle, undefined, speedNorm
          );
        }
      }

      const postLoopAcc = stampAccRef.current;

      // Symmetry mirrors for complex brushes
      const sym = symmetryConfigRef.current;
      if (sym?.enabledRef.current && segments.length > 0) {
        const axX = sym.axisXRef.current, axY = sym.axisYRef.current;
        type MSeg = { fx: number; fy: number; tx: number; ty: number };
        const opacityArg = (s.opacity / 100) * bc.opacityMod;

        const runMirrorPass = (msegs: MSeg[]) => {
          stampAccRef.current = preLoopAcc;
          let mSlC = initialSlCursor;
          for (const mseg of msegs) {
            const mSlAtStart = mSlC;
            mSlC += Math.hypot(mseg.tx - mseg.fx, mseg.ty - mseg.fy);
            if (isCustom) {
              stampCustomBrush(mseg.fx, mseg.fy, mseg.tx, mseg.ty, customImgRef.current!, stampSize, opacityArg, bs, mSlAtStart, effectivePressure, brushBaseSize, undefined, speedNorm);
            } else {
              stampRegularBrush(mseg.fx, mseg.fy, mseg.tx, mseg.ty, stampSize, opacityArg, bs, mSlAtStart, effectivePressure, brushBaseSize, fillStyle, undefined, speedNorm);
            }
          }
        };

        if (sym.verticalRef.current)
          runMirrorPass(segments.map(seg => ({ fx: 2*axX - seg.fx, fy: seg.fy, tx: 2*axX - seg.tx, ty: seg.ty })));
        if (sym.horizontalRef.current)
          runMirrorPass(segments.map(seg => ({ fx: seg.fx, fy: 2*axY - seg.fy, tx: seg.tx, ty: 2*axY - seg.ty })));
        if (sym.verticalRef.current && sym.horizontalRef.current)
          runMirrorPass(segments.map(seg => ({ fx: 2*axX - seg.fx, fy: 2*axY - seg.fy, tx: 2*axX - seg.tx, ty: 2*axY - seg.ty })));
        stampAccRef.current = postLoopAcc;
      }
    }

    const last = segments[segments.length - 1];
    if (last) prevStampPosRef.current = { x: last.tx, y: last.ty };
  };

  // ── RAF flush: drain all queued pen/eraser moves in one animation frame ──────
  const _flushPts = () => {
    rafIdRef.current = null;
    if (!isDrawingRef.current) return;
    const pts = pendingPtsRef.current;
    pendingPtsRef.current = [];
    for (const pt of pts) _doPenMove(pt.x, pt.y, pt.pressure, pt.time);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement> | React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !contextRef.current || !canvasRef.current) return;
    if ('touches' in e && e.touches.length > 1) return;

    const { x, y } = getCoordinates(e as React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>);
    const s = stateRef.current;
    const ctx = contextRef.current;
    const bc = getBrushConfig(s.brushType);
    const bs = s.brushSettings;

    if (s.tool === 'pen' || s.tool === 'eraser') {
      // Use coalesced events to capture every hardware position between frames.
      // Without this, pointermove only fires once per animation frame (once per ~16ms),
      // so fast strokes have large gaps between points — the cause of visible lag.
      const ne = (e as any).nativeEvent as (PointerEvent & { getCoalescedEvents?: () => PointerEvent[] }) | undefined;
      const coalesced = ne?.getCoalescedEvents?.() ?? [];
      if (coalesced.length > 0) {
        for (const ce of coalesced) {
          const coords = coordTransformRef.current
            ? coordTransformRef.current(ce.clientX, ce.clientY)
            : (() => {
                const canvas = canvasRef.current!;
                const rect = canvas.getBoundingClientRect();
                return {
                  x: Math.round((ce.clientX - rect.left) * canvas.width / rect.width),
                  y: Math.round((ce.clientY - rect.top) * canvas.height / rect.height),
                };
              })();
          const cp = ce.pressure > 0 ? ce.pressure : pressureRef.current;
          _doPenMove(coords.x, coords.y, cp, ce.timeStamp);
        }
      } else {
        _doPenMove(x, y, pressureRef.current, performance.now());
      }
      return;
    }

    // ── Shape preview: restore pre-stroke + draw live shape on every move ──────
    if (s.tool === "rectangle" || s.tool === "circle" || s.tool === "line") {
      if (!preStrokeImageRef.current) return;
      ctx.putImageData(preStrokeImageRef.current, 0, 0);
      const bc = getBrushConfig(s.brushType);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = (s.opacity / 100) * bc.opacityMod;
      ctx.strokeStyle = hexToRgba(s.color, 100);
      ctx.lineWidth = s.brushSize * 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.tool === "rectangle") {
        const rx = Math.min(startPosRef.current.x, x);
        const ry = Math.min(startPosRef.current.y, y);
        ctx.strokeRect(rx, ry, Math.abs(x - startPosRef.current.x), Math.abs(y - startPosRef.current.y));
      } else if (s.tool === "circle") {
        const ex = Math.abs(x - startPosRef.current.x) / 2;
        const ey = Math.abs(y - startPosRef.current.y) / 2;
        ctx.beginPath();
        ctx.ellipse((startPosRef.current.x + x) / 2, (startPosRef.current.y + y) / 2, Math.max(0.5, ex), Math.max(0.5, ey), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.tool === "line") {
        ctx.beginPath();
        ctx.moveTo(startPosRef.current.x, startPosRef.current.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    // ── Smudge: directional pixel-push in brush-radius circle ────────────────
    if (s.tool === "smudge") {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const smudgeRadius = Math.max(3, s.brushSize * 5);
      const strength = (s.opacity / 100) * 0.55;
      const px = Math.round(x);
      const py = Math.round(y);
      const r = Math.ceil(smudgeRadius);
      // Use prevStampPosRef so we always have the position from the last smudge step
      const prev = prevStampPosRef.current ?? { x, y };
      const dx = x - prev.x;
      const dy = y - prev.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= 0.5) {
        const ndx = dx / dist;
        const ndy = dy / dist;
        const bx1 = Math.max(0, px - r);
        const by1 = Math.max(0, py - r);
        const bx2 = Math.min(canvas.width - 1, px + r);
        const by2 = Math.min(canvas.height - 1, py + r);
        const bw = bx2 - bx1 + 1;
        const bh = by2 - by1 + 1;
        if (bw > 0 && bh > 0) {
          const imgd = ctx.getImageData(bx1, by1, bw, bh);
          const src = imgd.data;
          const dst = new Uint8ClampedArray(src.length);
          dst.set(src);
          const r2 = smudgeRadius * smudgeRadius;
          for (let iy = 0; iy < bh; iy++) {
            for (let ix = 0; ix < bw; ix++) {
              const lx = (bx1 + ix) - px;
              const ly = (by1 + iy) - py;
              if (lx * lx + ly * ly > r2) continue;
              const falloff = 1 - Math.hypot(lx, ly) / smudgeRadius;
              const blend = strength * falloff;
              const sampleX = Math.max(0, Math.min(bw - 1, Math.round(ix - ndx * smudgeRadius * 0.6)));
              const sampleY = Math.max(0, Math.min(bh - 1, Math.round(iy - ndy * smudgeRadius * 0.6)));
              const di = (iy * bw + ix) * 4;
              const si = (sampleY * bw + sampleX) * 4;
              for (let c = 0; c < 4; c++) {
                dst[di + c] = (src[di + c] * (1 - blend) + src[si + c] * blend + 0.5) | 0;
              }
            }
          }
          imgd.data.set(dst);
          ctx.putImageData(imgd, bx1, by1);
        }
      }
      prevStampPosRef.current = { x, y };
    }

    // ── Blur: box-blur under brush radius ────────────────────────────────────
    if (s.tool === "blur") {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const blurRadius = Math.max(2, s.brushSize * 5);
      const strength = (s.opacity / 100) * 0.8;
      const px = Math.round(x); const py = Math.round(y);
      const r = Math.ceil(blurRadius);
      const bx1 = Math.max(0, px - r); const by1 = Math.max(0, py - r);
      const bx2 = Math.min(canvas.width - 1, px + r); const by2 = Math.min(canvas.height - 1, py + r);
      const bw = bx2 - bx1 + 1; const bh = by2 - by1 + 1;
      if (bw > 0 && bh > 0) {
        const imgd = ctx.getImageData(bx1, by1, bw, bh);
        const src = imgd.data;
        const dst = new Uint8ClampedArray(src.length);
        const r2 = blurRadius * blurRadius;
        const kR = Math.max(1, Math.floor(blurRadius * 0.3));
        for (let iy = 0; iy < bh; iy++) {
          for (let ix = 0; ix < bw; ix++) {
            const lx = (bx1 + ix) - px; const ly = (by1 + iy) - py;
            const di = (iy * bw + ix) * 4;
            if (lx * lx + ly * ly > r2) { dst[di]=src[di]; dst[di+1]=src[di+1]; dst[di+2]=src[di+2]; dst[di+3]=src[di+3]; continue; }
            const falloff = 1 - Math.hypot(lx, ly) / blurRadius;
            let rS=0, gS=0, bS=0, aS=0, cnt=0;
            for (let ky=-kR; ky<=kR; ky++) { for (let kx=-kR; kx<=kR; kx++) {
              const sx=Math.max(0,Math.min(bw-1,ix+kx)); const sy=Math.max(0,Math.min(bh-1,iy+ky));
              const si=(sy*bw+sx)*4; rS+=src[si]; gS+=src[si+1]; bS+=src[si+2]; aS+=src[si+3]; cnt++;
            }}
            const bAmt = strength * falloff;
            dst[di]  =(src[di]  *(1-bAmt)+(rS/cnt)*bAmt+0.5)|0; dst[di+1]=(src[di+1]*(1-bAmt)+(gS/cnt)*bAmt+0.5)|0;
            dst[di+2]=(src[di+2]*(1-bAmt)+(bS/cnt)*bAmt+0.5)|0; dst[di+3]=(src[di+3]*(1-bAmt)+(aS/cnt)*bAmt+0.5)|0;
          }
        }
        imgd.data.set(dst); ctx.putImageData(imgd, bx1, by1);
      }
    }

    // ── Gradient: live preview line ───────────────────────────────────────────
    if (s.tool === "gradient") {
      if (!preStrokeImageRef.current) return;
      ctx.putImageData(preStrokeImageRef.current, 0, 0);
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = hexToRgba(s.color, 100);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.moveTo(startPosRef.current.x, startPosRef.current.y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      return;
    }

    // ── Liquify: push-warp pixels in stroke direction ─────────────────────────
    if (s.tool === "liquify") {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const liqRadius = Math.max(3, s.brushSize * 5);
      const strength = (s.opacity / 100) * 0.6;
      const prev = prevStampPosRef.current ?? { x, y };
      const ddx = x - prev.x; const ddy = y - prev.y;
      const dist2 = Math.hypot(ddx, ddy);
      if (dist2 >= 0.3) {
        const ndx = ddx / dist2; const ndy = ddy / dist2;
        const px = Math.round(x); const py = Math.round(y);
        const r = Math.ceil(liqRadius);
        const readX = Math.max(0, px - r*2); const readY = Math.max(0, py - r*2);
        const readW = Math.min(canvas.width, px + r*2 + 1) - readX;
        const readH = Math.min(canvas.height, py + r*2 + 1) - readY;
        const bx1 = Math.max(0, px - r); const by1 = Math.max(0, py - r);
        const bx2 = Math.min(canvas.width - 1, px + r); const by2 = Math.min(canvas.height - 1, py + r);
        const bw = bx2 - bx1 + 1; const bh = by2 - by1 + 1;
        if (readW > 0 && readH > 0 && bw > 0 && bh > 0) {
          const bigSrc = ctx.getImageData(readX, readY, readW, readH).data;
          const imgdDst = ctx.getImageData(bx1, by1, bw, bh);
          const dst = imgdDst.data;
          const r2 = liqRadius * liqRadius;
          const push = liqRadius * strength;
          for (let iy = 0; iy < bh; iy++) {
            for (let ix = 0; ix < bw; ix++) {
              const lx = (bx1+ix)-px; const ly = (by1+iy)-py;
              if (lx*lx+ly*ly > r2) continue;
              const falloff = 1 - Math.hypot(lx, ly) / liqRadius;
              const disp = push * falloff;
              const srcGX = (bx1+ix) - ndx*disp - readX;
              const srcGY = (by1+iy) - ndy*disp - readY;
              const srcX = Math.max(0, Math.min(readW-1, Math.round(srcGX)));
              const srcY = Math.max(0, Math.min(readH-1, Math.round(srcGY)));
              const di = (iy*bw+ix)*4; const si = (srcY*readW+srcX)*4;
              dst[di]=bigSrc[si]; dst[di+1]=bigSrc[si+1]; dst[di+2]=bigSrc[si+2]; dst[di+3]=bigSrc[si+3];
            }
          }
          ctx.putImageData(imgdDst, bx1, by1);
        }
      }
      prevStampPosRef.current = { x, y };
    }

    // ── Clone: copy pixels from source offset ─────────────────────────────────
    if (s.tool === "clone") {
      if (!cloneSourceRef.current || !cloneSnapRef.current) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cloneRadius = Math.max(3, s.brushSize * 5);
      const offsetX = x - startPosRef.current.x;
      const offsetY = y - startPosRef.current.y;
      const srcCX = cloneSourceRef.current.x + offsetX;
      const srcCY = cloneSourceRef.current.y + offsetY;
      const px = Math.round(x); const py = Math.round(y);
      const r = Math.ceil(cloneRadius);
      const bx1 = Math.max(0, px - r); const by1 = Math.max(0, py - r);
      const bx2 = Math.min(canvas.width - 1, px + r); const by2 = Math.min(canvas.height - 1, py + r);
      const bw = bx2 - bx1 + 1; const bh = by2 - by1 + 1;
      if (bw > 0 && bh > 0) {
        const snapData = cloneSnapRef.current.data;
        const snapW = cloneSnapRef.current.width;
        const snapH = cloneSnapRef.current.height;
        const imgd = ctx.getImageData(bx1, by1, bw, bh);
        const dst = imgd.data;
        const r2 = cloneRadius * cloneRadius;
        const opacity = s.opacity / 100;
        for (let iy = 0; iy < bh; iy++) {
          for (let ix = 0; ix < bw; ix++) {
            const lx = (bx1+ix)-px; const ly = (by1+iy)-py;
            if (lx*lx+ly*ly > r2) continue;
            const falloff = 1 - Math.hypot(lx, ly) / cloneRadius;
            const blend = opacity * falloff;
            const snpX = Math.round(Math.round(srcCX) + lx);
            const snpY = Math.round(Math.round(srcCY) + ly);
            if (snpX < 0 || snpY < 0 || snpX >= snapW || snpY >= snapH) continue;
            const di = (iy*bw+ix)*4; const si = (snpY*snapW+snpX)*4;
            dst[di]  =(dst[di]  *(1-blend)+snapData[si]  *blend+0.5)|0;
            dst[di+1]=(dst[di+1]*(1-blend)+snapData[si+1]*blend+0.5)|0;
            dst[di+2]=(dst[di+2]*(1-blend)+snapData[si+2]*blend+0.5)|0;
            dst[di+3]=(dst[di+3]*(1-blend)+snapData[si+3]*blend+0.5)|0;
          }
        }
        ctx.putImageData(imgd, bx1, by1);
      }
    }
  };

  const stopDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>, skipHistorySave = false) => {
    if (!isDrawingRef.current) return;
    // Drain any RAF-queued pen/eraser points before pen-up flush
    if (rafIdRef.current !== null) { cancelAnimationFrame(rafIdRef.current); rafIdRef.current = null; }
    if (pendingPtsRef.current.length > 0) {
      const queuedPts = pendingPtsRef.current;
      pendingPtsRef.current = [];
      for (const pt of queuedPts) _doPenMove(pt.x, pt.y, pt.pressure, pt.time);
    }
    isDrawingRef.current = false;
    const { x, y } = getCoordinates(e);
    const s = stateRef.current;
    const ctx = contextRef.current;
    if (!ctx || !canvasRef.current) return;

    // For shape / gradient tools: restore pre-stroke image so the final draw is clean
    if (s.tool === "rectangle" || s.tool === "circle" || s.tool === "line" || s.tool === "gradient") {
      if (preStrokeImageRef.current) ctx.putImageData(preStrokeImageRef.current, 0, 0);
      // Reset filter and composite — applyBrushFilter() in startDrawing may have set a
      // blur filter that would corrupt the gradient/shape fillRect or strokeRect call
      // (blur on a gradient-to-transparent fill causes dark bleed from premultiplied alpha).
      ctx.filter = 'none';
      lastFilterRef.current = 'none';
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    if (s.tool === "rectangle") {
      const startX = Math.min(startPosRef.current.x, x);
      const startY = Math.min(startPosRef.current.y, y);
      const w = Math.abs(x - startPosRef.current.x);
      const h = Math.abs(y - startPosRef.current.y);
      const bc = getBrushConfig(s.brushType);
      ctx.globalAlpha = (s.opacity / 100) * bc.opacityMod;
      ctx.strokeStyle = hexToRgba(s.color, 100);
      ctx.lineWidth = s.brushSize * 10;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeRect(startX, startY, w, h);
    } else if (s.tool === "circle") {
      const rx = Math.abs(x - startPosRef.current.x) / 2;
      const ry = Math.abs(y - startPosRef.current.y) / 2;
      const cx = (startPosRef.current.x + x) / 2;
      const cy = (startPosRef.current.y + y) / 2;
      const bc = getBrushConfig(s.brushType);
      ctx.globalAlpha = (s.opacity / 100) * bc.opacityMod;
      ctx.strokeStyle = hexToRgba(s.color, 100);
      ctx.lineWidth = s.brushSize * 10;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === "line") {
      const bc = getBrushConfig(s.brushType);
      ctx.globalAlpha = (s.opacity / 100) * bc.opacityMod;
      ctx.strokeStyle = hexToRgba(s.color, 100);
      ctx.lineWidth = s.brushSize * 10;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.moveTo(startPosRef.current.x, startPosRef.current.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else if (s.tool === "gradient") {
      const dist = Math.hypot(x - startPosRef.current.x, y - startPosRef.current.y);
      if (dist > 1) {
        const hr = parseInt(s.color.slice(1, 3), 16);
        const hg = parseInt(s.color.slice(3, 5), 16);
        const hb = parseInt(s.color.slice(5, 7), 16);
        const alpha = s.opacity / 100;
        let grad: CanvasGradient;
        if (s.gradientType === 'radial') {
          grad = ctx.createRadialGradient(startPosRef.current.x, startPosRef.current.y, 0, startPosRef.current.x, startPosRef.current.y, dist);
        } else {
          grad = ctx.createLinearGradient(startPosRef.current.x, startPosRef.current.y, x, y);
        }
        grad.addColorStop(0, `rgba(${hr},${hg},${hb},${alpha})`);
        grad.addColorStop(1, `rgba(${hr},${hg},${hb},0)`);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvasRef.current!.width, canvasRef.current!.height);
      }
    }

    // ── Pen-up smoothing flush ────────────────────────────────────────────────
    // Midpoint-bezier smoothing draws to currMid (halfway to the raw pointer)
    // each move event, leaving a half-segment gap at stroke end.  Here we stamp
    // that final linear gap from the last stamped position to the release point.
    // This is skipped when end-fade is active because the full re-render covers it.
    const bs = s.brushSettings;
    const needsEndFade = (bs.thicknessEnd < 100 || bs.opacityEnd < 100)
      && (s.tool === 'pen' || s.tool === 'eraser')
      && strokePointsRef.current.length >= 2
      && preStrokeImageRef.current !== null;

    // Flush to the last known draw() position (smoothP1Ref), NOT to the pointer-up
    // coordinate.  On touch/stylus release e.touches is empty and getCoordinates()
    // previously returned (0,0), drawing an unwanted line to the canvas origin.
    // Using smoothP1Ref (last raw point recorded in draw()) is always valid and
    // closes the small bezier-smoothing gap without risking an origin-snap artifact.
    const flushTarget = smoothP1Ref.current;
    if ((s.tool === 'pen' || s.tool === 'eraser') && !needsEndFade && prevStampPosRef.current && flushTarget) {
      const from = prevStampPosRef.current;
      const flushDist = Math.hypot(flushTarget.x - from.x, flushTarget.y - from.y);
      if (flushDist > 0.5) {
        const bc = getBrushConfig(s.brushType);
        const brushBaseSize = s.brushSize * 10;
        const stampSize = brushBaseSize; // 0.1 = exactly 1 canvas px
        const lastPt = strokePointsRef.current[strokePointsRef.current.length - 1];
        const flushPressure = lastPt ? lastPt.pressure : pressureRef.current;
        const flushSpeed = lastPt ? lastPt.speed : 0;
        const fillStyle = s.tool === 'eraser' ? 'rgba(0,0,0,1)' : hexToRgba(s.color, 100);
        ctx.fillStyle = fillStyle;
        if (s.customBrushTexture && customImgRef.current) {
          stampCustomBrush(
            from.x, from.y, flushTarget.x, flushTarget.y,
            customImgRef.current, stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, strokeLengthRef.current - flushDist, flushPressure, brushBaseSize,
            undefined, flushSpeed
          );
        } else {
          stampRegularBrush(
            from.x, from.y, flushTarget.x, flushTarget.y,
            stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, strokeLengthRef.current - flushDist, flushPressure, brushBaseSize,
            fillStyle, undefined, flushSpeed
          );
        }

        // ── Live symmetry: mirror the flush segment ────────────────────────
        const sym = symmetryConfigRef.current;
        if (sym?.enabledRef.current) {
          const axX = sym.axisXRef.current, axY = sym.axisYRef.current;
          const preFlushAcc = stampAccRef.current;
          const opacityArg = (s.opacity / 100) * bc.opacityMod;

          const doMirrorFlush = (mfx: number, mfy: number, mtx: number, mty: number) => {
            stampAccRef.current = preFlushAcc;
            const mDist = Math.hypot(mtx - mfx, mty - mfy);
            if (mDist > 0.5) {
              if (s.customBrushTexture && customImgRef.current) {
                stampCustomBrush(mfx, mfy, mtx, mty, customImgRef.current, stampSize, opacityArg, bs, strokeLengthRef.current - mDist, flushPressure, brushBaseSize, undefined, flushSpeed);
              } else {
                stampRegularBrush(mfx, mfy, mtx, mty, stampSize, opacityArg, bs, strokeLengthRef.current - mDist, flushPressure, brushBaseSize, fillStyle, undefined, flushSpeed);
              }
            }
          };

          if (sym.verticalRef.current) doMirrorFlush(2*axX - from.x, from.y, 2*axX - flushTarget.x, flushTarget.y);
          if (sym.horizontalRef.current) doMirrorFlush(from.x, 2*axY - from.y, flushTarget.x, 2*axY - flushTarget.y);
          if (sym.verticalRef.current && sym.horizontalRef.current) doMirrorFlush(2*axX - from.x, 2*axY - from.y, 2*axX - flushTarget.x, 2*axY - flushTarget.y);
        }
      }
    }

    // ── End-fade re-render ────────────────────────────────────────────────────
    // When end-fade is active we now know the total stroke length, so we restore
    // the pre-stroke snapshot and re-stamp the entire stroke using the same
    // midpoint-bezier path as the live drawing, passing totalStrokeLength so each
    // stamp uses getCombinedFadeMult (both start + end fade).  This produces an
    // identical-looking stroke to the live drawing but with end taper applied.
    if (needsEndFade) {
      const pts = strokePointsRef.current;
      const bc = getBrushConfig(s.brushType);
      const brushBaseSize = s.brushSize * 10;
      const stampSize = brushBaseSize; // 0.1 = exactly 1 canvas px
      const minStep = Math.max(0.5, stampSize * 0.05);

      // Pre-build every bezier sub-segment and compute the TRUE bezier path
      // length.  This must match what reSlCursor accumulates during rendering
      // so that distFromEnd reaches 0 at the stroke's actual end point.
      type ReRenderSeg = { fx: number; fy: number; tx: number; ty: number; pressure: number; speed: number; len: number };
      const allSegs: ReRenderSeg[] = [];
      let totalBezierLength = 0;

      for (let i = 1; i < pts.length; i++) {
        const p0 = i >= 2 ? pts[i - 2] : null;
        const p1 = pts[i - 1];
        const p2 = pts[i];

        if (p0) {
          const prevMid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
          const currMid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
          const bezierPts = sampleBezier(prevMid, p1, currMid, minStep);
          for (let j = 1; j < bezierPts.length; j++) {
            const len = Math.hypot(bezierPts[j].x - bezierPts[j - 1].x, bezierPts[j].y - bezierPts[j - 1].y);
            allSegs.push({ fx: bezierPts[j - 1].x, fy: bezierPts[j - 1].y, tx: bezierPts[j].x, ty: bezierPts[j].y, pressure: p2.pressure, speed: p2.speed, len });
            totalBezierLength += len;
          }
        } else {
          const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          allSegs.push({ fx: p1.x, fy: p1.y, tx: p2.x, ty: p2.y, pressure: p2.pressure, speed: p2.speed, len });
          totalBezierLength += len;
        }
      }

      // Restore the canvas to the state before this stroke.
      ctx.putImageData(preStrokeImageRef.current!, 0, 0);

      if (s.tool === 'eraser') {
        ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'destination-out';
      } else {
        ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
      }
      ctx.imageSmoothingEnabled = bs.antiAliasing;

      const fillColor = s.tool === 'eraser' ? 'rgba(0,0,0,1)' : hexToRgba(s.color, 100);
      ctx.fillStyle = fillColor;

      // Re-place the initial dot using the true bezier total length.
      const firstPt = pts[0];
      const firstFm = getCombinedFadeMult(bs, 0, totalBezierLength, brushBaseSize);
      if (!bs.fixedThickness) {
        const firstMappedP = applyCurve(firstPt.pressure, bs.pressureCurveX1, bs.pressureCurveY1, bs.pressureCurveX2, bs.pressureCurveY2);
        const firstPThick  = bs.pressureThickness > 0 ? 1 - (1 - firstMappedP) * (bs.pressureThickness / 100) : 1;
        const firstPOpac   = bs.pressureOpacity   > 0 ? 1 - (1 - firstMappedP) * (bs.pressureOpacity  / 100) : 1;
        const firstR  = Math.max(0, stampSize * firstPThick * firstFm.thicknessMod / 2);
        const firstOp = Math.min(1, (s.opacity / 100) * bc.opacityMod * (bs.patternOpacity / 100) * firstPOpac * firstFm.opacityMod);
        if (firstR > 0.5) {
          ctx.globalAlpha = firstOp;
          ctx.beginPath();
          ctx.arc(firstPt.x, firstPt.y, firstR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Reset the accumulator so stamps follow the same pattern as the live stroke.
      stampAccRef.current = 0;

      // Stamp every pre-built segment.  reSlCursor now matches totalBezierLength
      // exactly, so distFromEnd = 0 at the final stamp and end fade is correct.
      // Branch on custom-brush texture vs regular brush to match the live draw.
      let reSlCursor = 0;
      const isCustomRender = !!(s.customBrushTexture && customImgRef.current);
      for (const seg of allSegs) {
        if (isCustomRender) {
          stampCustomBrush(
            seg.fx, seg.fy, seg.tx, seg.ty,
            customImgRef.current!, stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, reSlCursor, seg.pressure, brushBaseSize,
            totalBezierLength, seg.speed
          );
        } else {
          stampRegularBrush(
            seg.fx, seg.fy, seg.tx, seg.ty,
            stampSize,
            (s.opacity / 100) * bc.opacityMod,
            bs, reSlCursor, seg.pressure, brushBaseSize,
            fillColor, totalBezierLength, seg.speed
          );
        }
        reSlCursor += seg.len;
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    // Reset ctx state
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    strokeLengthRef.current = 0;
    prevPointRef.current = null;
    prevStampPosRef.current = null;
    stampAccRef.current = 0;
    preStrokeImageRef.current = null;
    strokePointsRef.current = [];
    smoothP0Ref.current = null;
    smoothP1Ref.current = null;
    tintedStampCacheRef.current = null;
    simulatedPressureRef.current = 0.8;

    setIsDrawing(false);
    if (!skipHistorySave) saveHistoryState(canvasRef.current);
  };

  // Cancel any in-progress stroke and restore the canvas to its pre-stroke state.
  // Called by the parent when a pinch gesture is detected mid-stroke.
  const cancelStroke = () => {
    if (!contextRef.current || !canvasRef.current) return;
    const ctx = contextRef.current;
    if (preStrokeImageRef.current) {
      ctx.putImageData(preStrokeImageRef.current, 0, 0);
    }
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    strokeLengthRef.current = 0;
    prevPointRef.current = null;
    prevStampPosRef.current = null;
    stampAccRef.current = 0;
    preStrokeImageRef.current = null;
    strokePointsRef.current = [];
    smoothP0Ref.current = null;
    smoothP1Ref.current = null;
    tintedStampCacheRef.current = null;
    simulatedPressureRef.current = 0.8;
    if (rafIdRef.current !== null) { cancelAnimationFrame(rafIdRef.current); rafIdRef.current = null; }
    pendingPtsRef.current = [];
    isDrawingRef.current = false;
    setIsDrawing(false);
  };

  const resetCloneSource = useCallback(() => {
    cloneSourceRef.current = null;
    cloneSnapRef.current = null;
  }, []);

  return { canvasRef, startDrawing, draw, stopDrawing, cancelStroke, updateState, clear, isDrawing, saveHistoryState, pressureRef, undo, redo, cloneSourceRef, resetCloneSource };
}
