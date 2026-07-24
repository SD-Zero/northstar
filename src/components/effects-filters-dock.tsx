import { useEffect, useRef, useState } from "react";
import { X, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

interface EffectParam {
  id: string;
  label: string;
  min: number;
  max: number;
  default: number;
  step?: number;
}

interface Effect {
  id: string;
  label: string;
  params?: EffectParam[];
  apply: (canvas: HTMLCanvasElement, params: Record<string, number>) => void;
}

interface EffectCategory {
  id: string;
  label: string;
  effects: Effect[];
}

function applyPixelOp(canvas: HTMLCanvasElement, op: (r: number, g: number, b: number, a: number) => [number, number, number, number]) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const idata = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = idata.data;
  for (let i = 0; i < d.length; i += 4) {
    const [nr, ng, nb, na] = op(d[i], d[i + 1], d[i + 2], d[i + 3]);
    d[i] = nr; d[i + 1] = ng; d[i + 2] = nb; d[i + 3] = na;
  }
  ctx.putImageData(idata, 0, 0);
}

function applyCssFilter(canvas: HTMLCanvasElement, filter: string) {
  const tmp = document.createElement('canvas');
  tmp.width = canvas.width; tmp.height = canvas.height;
  const tc = tmp.getContext('2d')!;
  tc.filter = filter;
  tc.drawImage(canvas, 0, 0);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.filter = 'none';
  ctx.drawImage(tmp, 0, 0);
}

function applyConvolve(canvas: HTMLCanvasElement, kernel: number[], size: number) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const dst = ctx.createImageData(src);
  const w = canvas.width, h = canvas.height;
  const half = Math.floor(size / 2);
  const ksum = kernel.reduce((a, b) => a + b, 0) || 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let ky = 0; ky < size; ky++) {
        for (let kx = 0; kx < size; kx++) {
          const sx = Math.min(w - 1, Math.max(0, x + kx - half));
          const sy = Math.min(h - 1, Math.max(0, y + ky - half));
          const idx = (sy * w + sx) * 4;
          const k = kernel[ky * size + kx];
          r += src.data[idx] * k; g += src.data[idx + 1] * k; b += src.data[idx + 2] * k;
        }
      }
      const di = (y * w + x) * 4;
      dst.data[di] = Math.min(255, Math.max(0, r / ksum));
      dst.data[di + 1] = Math.min(255, Math.max(0, g / ksum));
      dst.data[di + 2] = Math.min(255, Math.max(0, b / ksum));
      dst.data[di + 3] = src.data[di + 3];
    }
  }
  ctx.putImageData(dst, 0, 0);
}

const CATEGORIES: EffectCategory[] = [
  {
    id: 'adjust',
    label: 'ADJUST COLOR',
    effects: [
      { id: 'original', label: 'Original', apply: () => {} },
      {
        id: 'brightness_contrast', label: 'Brightness & Contrast',
        params: [
          { id: 'brightness', label: 'Brightness', min: -100, max: 100, default: 0 },
          { id: 'contrast', label: 'Contrast', min: -100, max: 100, default: 0 },
        ],
        apply: (canvas, p) => {
          const b = (p.brightness ?? 0) / 100;
          const c = (p.contrast ?? 0) / 100;
          const factor = (259 * (c * 255 + 255)) / (255 * (259 - c * 255));
          applyPixelOp(canvas, (r, g, bl, a) => [
            Math.min(255, Math.max(0, factor * (r - 128) + 128 + b * 128)),
            Math.min(255, Math.max(0, factor * (g - 128) + 128 + b * 128)),
            Math.min(255, Math.max(0, factor * (bl - 128) + 128 + b * 128)),
            a,
          ]);
        },
      },
      {
        id: 'hsl', label: 'HSL',
        params: [
          { id: 'hue', label: 'Hue', min: -180, max: 180, default: 0 },
          { id: 'saturation', label: 'Saturation', min: -100, max: 100, default: 0 },
          { id: 'lightness', label: 'Lightness', min: -100, max: 100, default: 0 },
        ],
        apply: (canvas, p) => {
          const hr = (p.hue ?? 0) / 360;
          const sf = (p.saturation ?? 0) / 100;
          const lf = (p.lightness ?? 0) / 100;
          applyPixelOp(canvas, (r, g, b, a) => {
            let rn = r / 255, gn = g / 255, bn = b / 255;
            const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
            let h = 0, s = 0, l = (max + min) / 2;
            if (max !== min) {
              const d = max - min;
              s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
              if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
              else if (max === gn) h = ((bn - rn) / d + 2) / 6;
              else h = ((rn - gn) / d + 4) / 6;
            }
            h = (h + hr + 1) % 1;
            s = Math.min(1, Math.max(0, s + sf));
            l = Math.min(1, Math.max(0, l + lf));
            if (s === 0) { const v = Math.round(l * 255); return [v, v, v, a]; }
            const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
            const p2 = 2 * l - q;
            const hue2rgb = (p3: number, q3: number, t: number) => {
              if (t < 0) t += 1; if (t > 1) t -= 1;
              if (t < 1/6) return p3 + (q3 - p3) * 6 * t;
              if (t < 1/2) return q3;
              if (t < 2/3) return p3 + (q3 - p3) * (2/3 - t) * 6;
              return p3;
            };
            return [
              Math.round(hue2rgb(p2, q, h + 1/3) * 255),
              Math.round(hue2rgb(p2, q, h) * 255),
              Math.round(hue2rgb(p2, q, h - 1/3) * 255),
              a,
            ];
          });
        },
      },
      {
        id: 'grayscale', label: 'Grayscale',
        apply: (canvas) => applyPixelOp(canvas, (r, g, b, a) => {
          const v = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
          return [v, v, v, a];
        }),
      },
      {
        id: 'black_white', label: 'Black & White',
        params: [{ id: 'threshold', label: 'Threshold', min: 0, max: 255, default: 128 }],
        apply: (canvas, p) => {
          const t = p.threshold ?? 128;
          applyPixelOp(canvas, (r, g, b, a) => {
            const v = r * 0.299 + g * 0.587 + b * 0.114 > t ? 255 : 0;
            return [v, v, v, a];
          });
        },
      },
      {
        id: 'posterize', label: 'Posterize',
        params: [{ id: 'levels', label: 'Levels', min: 2, max: 16, default: 4 }],
        apply: (canvas, p) => {
          const lvl = Math.max(2, p.levels ?? 4);
          const step = 255 / (lvl - 1);
          applyPixelOp(canvas, (r, g, b, a) => [
            Math.round(Math.round(r / step) * step),
            Math.round(Math.round(g / step) * step),
            Math.round(Math.round(b / step) * step),
            a,
          ]);
        },
      },
      {
        id: 'invert', label: 'Invert Color',
        apply: (canvas) => applyPixelOp(canvas, (r, g, b, a) => [255 - r, 255 - g, 255 - b, a]),
      },
      {
        id: 'find_edges', label: 'Find Edges',
        apply: (canvas) => {
          applyConvolve(canvas, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 3);
        },
      },
      {
        id: 'mono_color', label: 'Mono Color',
        params: [
          { id: 'hue', label: 'Hue', min: 0, max: 360, default: 200 },
        ],
        apply: (canvas, p) => {
          const hue = p.hue ?? 200;
          applyPixelOp(canvas, (r, g, b, a) => {
            const v = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
            const h = hue / 360;
            const hue2rgb = (p3: number, q3: number, t: number) => {
              if (t < 0) t += 1; if (t > 1) t -= 1;
              if (t < 1/6) return p3 + (q3 - p3) * 6 * t;
              if (t < 1/2) return q3;
              if (t < 2/3) return p3 + (q3 - p3) * (2/3 - t) * 6;
              return p3;
            };
            const q = v < 0.5 ? v * 1.5 : v + 0.5 - v * 0.5;
            const p2 = 2 * v - q;
            return [
              Math.round(hue2rgb(p2, q, h + 1/3) * 255),
              Math.round(hue2rgb(p2, q, h) * 255),
              Math.round(hue2rgb(p2, q, h - 1/3) * 255),
              a,
            ];
          });
        },
      },
      {
        id: 'color_balance', label: 'Color Balance',
        params: [
          { id: 'r', label: 'Red', min: -100, max: 100, default: 0 },
          { id: 'g', label: 'Green', min: -100, max: 100, default: 0 },
          { id: 'b', label: 'Blue', min: -100, max: 100, default: 0 },
        ],
        apply: (canvas, p) => applyPixelOp(canvas, (r, g, b, a) => [
          Math.min(255, Math.max(0, r + (p.r ?? 0) * 1.28)),
          Math.min(255, Math.max(0, g + (p.g ?? 0) * 1.28)),
          Math.min(255, Math.max(0, b + (p.b ?? 0) * 1.28)),
          a,
        ]),
      },
      {
        id: 'levels', label: 'Levels Adjustment',
        params: [
          { id: 'low', label: 'Input Low', min: 0, max: 255, default: 0 },
          { id: 'high', label: 'Input High', min: 0, max: 255, default: 255 },
          { id: 'gamma', label: 'Gamma', min: 10, max: 300, default: 100, step: 1 },
        ],
        apply: (canvas, p) => {
          const lo = p.low ?? 0, hi = p.high ?? 255, gamma = (p.gamma ?? 100) / 100;
          applyPixelOp(canvas, (r, g, b, a) => {
            const adj = (v: number) => {
              const n = Math.min(1, Math.max(0, (v - lo) / Math.max(1, hi - lo)));
              return Math.min(255, Math.round(Math.pow(n, 1 / gamma) * 255));
            };
            return [adj(r), adj(g), adj(b), a];
          });
        },
      },
      {
        id: 'extract_line', label: 'Extract Line Drawing',
        apply: (canvas) => {
          applyConvolve(canvas, [0, -1, 0, -1, 5, -1, 0, -1, 0], 3);
          applyPixelOp(canvas, (r, g, b, a) => {
            const v = r * 0.299 + g * 0.587 + b * 0.114;
            const edge = v < 200 ? 0 : 255;
            return [edge, edge, edge, a];
          });
        },
      },
      {
        id: 'gradation_map', label: 'Gradation Map',
        apply: (canvas) => applyPixelOp(canvas, (r, g, b, a) => {
          const v = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          return [Math.round(v * 30), Math.round(v * 100), Math.round(v * 200 + 55), a];
        }),
      },
      {
        id: 'replace_color', label: 'Replace Color',
        params: [{ id: 'threshold', label: 'Threshold', min: 0, max: 100, default: 30 }],
        apply: (canvas) => {
          applyCssFilter(canvas, 'hue-rotate(120deg) saturate(1.5)');
        },
      },
    ],
  },
  {
    id: 'blur',
    label: 'BLUR',
    effects: [
      { id: 'original', label: 'Original', apply: () => {} },
      {
        id: 'gaussian', label: 'Gaussian Blur',
        params: [{ id: 'radius', label: 'Radius', min: 1, max: 40, default: 5 }],
        apply: (canvas, p) => applyCssFilter(canvas, `blur(${p.radius ?? 5}px)`),
      },
      {
        id: 'mosaic', label: 'Mosaic',
        params: [{ id: 'size', label: 'Tile Size', min: 4, max: 64, default: 16 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return;
          const size = Math.max(2, p.size ?? 16);
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
              const idx = (y * w + x) * 4;
              const r = src.data[idx], g = src.data[idx + 1], b = src.data[idx + 2], a = src.data[idx + 3];
              ctx.fillStyle = `rgba(${r},${g},${b},${a / 255})`;
              ctx.fillRect(x, y, size, size);
            }
          }
        },
      },
      {
        id: 'unsharp', label: 'Unsharp Mask',
        params: [{ id: 'amount', label: 'Amount', min: 1, max: 10, default: 3 }],
        apply: (canvas, p) => {
          const amount = p.amount ?? 3;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          applyCssFilter(tmp, `blur(${amount}px)`);
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const orig = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const blur = tc.getImageData(0, 0, canvas.width, canvas.height);
          const d = orig.data, bd = blur.data;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.min(255, Math.max(0, d[i] * 2 - bd[i]));
            d[i + 1] = Math.min(255, Math.max(0, d[i + 1] * 2 - bd[i + 1]));
            d[i + 2] = Math.min(255, Math.max(0, d[i + 2] * 2 - bd[i + 2]));
          }
          ctx.putImageData(orig, 0, 0);
        },
      },
      {
        id: 'motion', label: 'Moving Blur',
        params: [
          { id: 'distance', label: 'Distance', min: 1, max: 40, default: 10 },
          { id: 'angle', label: 'Angle', min: 0, max: 360, default: 0 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const dist = p.distance ?? 10;
          const angle = ((p.angle ?? 0) * Math.PI) / 180;
          const dx = Math.cos(angle) * dist / 10;
          const dy = Math.sin(angle) * dist / 10;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          ctx.globalAlpha = 0.3;
          for (let i = 1; i <= 5; i++) {
            ctx.drawImage(tmp, dx * i * 2, dy * i * 2);
          }
          ctx.globalAlpha = 1;
        },
      },
      {
        id: 'zoom_blur', label: 'Zooming Blur',
        params: [{ id: 'amount', label: 'Amount', min: 1, max: 20, default: 5 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const n = Math.round(p.amount ?? 5);
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          const cx = canvas.width / 2, cy = canvas.height / 2;
          ctx.globalAlpha = 0.25;
          for (let i = 1; i <= n; i++) {
            const s = 1 + i * 0.02;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.scale(s, s);
            ctx.translate(-cx, -cy);
            ctx.drawImage(tmp, 0, 0);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
        },
      },
      {
        id: 'spin_blur', label: 'Spin Blur',
        params: [{ id: 'angle', label: 'Angle', min: 1, max: 20, default: 5 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const deg = p.angle ?? 5;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          const cx = canvas.width / 2, cy = canvas.height / 2;
          ctx.globalAlpha = 0.2;
          for (let i = 1; i <= 5; i++) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate((deg * i * Math.PI) / 180 / 5);
            ctx.translate(-cx, -cy);
            ctx.drawImage(tmp, 0, 0);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
        },
      },
      {
        id: 'lens_blur', label: 'Lens Blur',
        params: [{ id: 'radius', label: 'Radius', min: 1, max: 20, default: 5 }],
        apply: (canvas, p) => applyCssFilter(canvas, `blur(${(p.radius ?? 5) * 0.7}px) brightness(1.05)`),
      },
      {
        id: 'frosted', label: 'Frosted Glass (Normal)',
        params: [{ id: 'radius', label: 'Radius', min: 1, max: 20, default: 4 }],
        apply: (canvas, p) => {
          applyCssFilter(canvas, `blur(${p.radius ?? 4}px)`);
          applyPixelOp(canvas, (r, g, b, a) => {
            const noise = (Math.random() - 0.5) * 15;
            return [
              Math.min(255, Math.max(0, r + noise)),
              Math.min(255, Math.max(0, g + noise)),
              Math.min(255, Math.max(0, b + noise)),
              a,
            ];
          });
        },
      },
    ],
  },
  {
    id: 'style',
    label: 'STYLE',
    effects: [
      {
        id: 'emboss', label: 'Emboss',
        apply: (canvas) => {
          applyConvolve(canvas, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 3);
          applyPixelOp(canvas, (r, g, b, a) => [r + 128, g + 128, b + 128, a]);
        },
      },
      {
        id: 'drop_shadow', label: 'Drop Shadow',
        params: [
          { id: 'offsetX', label: 'Offset X', min: -30, max: 30, default: 5 },
          { id: 'offsetY', label: 'Offset Y', min: -30, max: 30, default: 5 },
          { id: 'blur', label: 'Blur', min: 0, max: 20, default: 5 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.shadowColor = 'rgba(0,0,0,0.7)';
          ctx.shadowOffsetX = p.offsetX ?? 5;
          ctx.shadowOffsetY = p.offsetY ?? 5;
          ctx.shadowBlur = p.blur ?? 5;
          ctx.drawImage(tmp, 0, 0);
          ctx.shadowColor = 'transparent';
        },
      },
      {
        id: 'glow_outer', label: 'Glow (Outer)',
        params: [
          { id: 'radius', label: 'Radius', min: 1, max: 30, default: 8 },
          { id: 'intensity', label: 'Intensity', min: 1, max: 10, default: 3 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.drawImage(canvas, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (let i = 0; i < (p.intensity ?? 3); i++) {
            ctx.shadowColor = 'rgba(255,255,200,0.4)';
            ctx.shadowBlur = (p.radius ?? 8) * (i + 1) * 0.5;
            ctx.drawImage(tmp, 0, 0);
          }
          ctx.shadowColor = 'transparent';
          ctx.drawImage(tmp, 0, 0);
        },
      },
      {
        id: 'bevel_inner', label: 'Bevel (Inner)',
        apply: (canvas) => {
          applyConvolve(canvas, [2, 1, 0, 1, 1, -1, 0, -1, -2], 3);
        },
      },
      {
        id: 'relief', label: 'Relief',
        apply: (canvas) => {
          applyConvolve(canvas, [-2, -2, 0, -2, 6, 2, 0, 2, 2], 3);
        },
      },
      {
        id: 'stained_glass', label: 'Stained Glass',
        params: [{ id: 'size', label: 'Cell Size', min: 8, max: 64, default: 20 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const size = p.size ?? 20;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const w = canvas.width, h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          for (let cy = 0; cy < h; cy += size) {
            for (let cx = 0; cx < w; cx += size) {
              const mx = Math.min(cx + Math.floor(size / 2), w - 1);
              const my = Math.min(cy + Math.floor(size / 2), h - 1);
              const idx = (my * w + mx) * 4;
              ctx.fillStyle = `rgba(${src.data[idx]},${src.data[idx+1]},${src.data[idx+2]},${src.data[idx+3]/255})`;
              ctx.fillRect(cx, cy, size, size);
              ctx.strokeStyle = 'rgba(0,0,0,0.4)';
              ctx.lineWidth = 1;
              ctx.strokeRect(cx, cy, size, size);
            }
          }
        },
      },
    ],
  },
  {
    id: 'draw',
    label: 'DRAW',
    effects: [
      {
        id: 'clouds', label: 'Clouds',
        apply: (canvas) => {
          const ctx = canvas.getContext('2d')!;
          const w = canvas.width, h = canvas.height;
          for (let i = 0; i < 30; i++) {
            const x = Math.random() * w, y = Math.random() * h;
            const r = Math.random() * w * 0.12 + 40;
            const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(255,255,255,${Math.random() * 0.3})`);
            gr.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * 0.6, Math.random() * Math.PI, 0, Math.PI * 2);
            ctx.fill();
          }
        },
      },
      {
        id: 'radial_lines', label: 'Radial Line',
        params: [{ id: 'count', label: 'Count', min: 4, max: 64, default: 24 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d')!;
          const cx = canvas.width / 2, cy = canvas.height / 2;
          const count = p.count ?? 24;
          const maxR = Math.sqrt(cx * cx + cy * cy);
          ctx.strokeStyle = 'rgba(0,0,0,0.3)';
          ctx.lineWidth = 1;
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(angle) * maxR, cy + Math.sin(angle) * maxR);
            ctx.stroke();
          }
        },
      },
      {
        id: 'speed_lines', label: 'Speed Line',
        params: [{ id: 'count', label: 'Count', min: 10, max: 100, default: 40 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d')!;
          const cx = canvas.width / 2, cy = canvas.height / 2;
          const count = p.count ?? 40;
          const maxR = Math.sqrt(cx * cx + cy * cy);
          ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r1 = maxR * (0.3 + Math.random() * 0.3);
            const r2 = maxR;
            ctx.lineWidth = Math.random() * 2 + 0.5;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
            ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
            ctx.stroke();
          }
        },
      },
      {
        id: 'parallel_grad', label: 'Parallel Gradation',
        params: [
          { id: 'angle', label: 'Angle', min: 0, max: 360, default: 90 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d')!;
          const angle = ((p.angle ?? 90) * Math.PI) / 180;
          const w = canvas.width, h = canvas.height;
          const x0 = w / 2 - Math.cos(angle) * w, y0 = h / 2 - Math.sin(angle) * h;
          const x1 = w / 2 + Math.cos(angle) * w, y1 = h / 2 + Math.sin(angle) * h;
          const gr = ctx.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(1, 'rgba(0,0,0,0.6)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, w, h);
        },
      },
      {
        id: 'concentric_grad', label: 'Concentric Gradation',
        apply: (canvas) => {
          const ctx = canvas.getContext('2d')!;
          const cx = canvas.width / 2, cy = canvas.height / 2;
          const maxR = Math.max(cx, cy);
          const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
          gr.addColorStop(0, 'rgba(255,255,255,0.2)');
          gr.addColorStop(0.6, 'rgba(0,0,0,0)');
          gr.addColorStop(1, 'rgba(0,0,0,0.5)');
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        },
      },
    ],
  },
  {
    id: 'artistic',
    label: 'ARTISTIC',
    effects: [
      {
        id: 'chromatic_ab', label: 'Chromatic Aberration',
        params: [{ id: 'offset', label: 'Offset', min: 1, max: 20, default: 5 }],
        apply: (canvas, p) => {
          const off = p.offset ?? 5;
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const di = (y * w + x) * 4;
              const rxi = Math.min(w - 1, Math.max(0, x + off));
              const bxi = Math.min(w - 1, Math.max(0, x - off));
              const ri = (y * w + rxi) * 4;
              const bi = (y * w + bxi) * 4;
              dst.data[di] = src.data[ri];
              dst.data[di + 1] = src.data[di + 1];
              dst.data[di + 2] = src.data[bi + 2];
              dst.data[di + 3] = src.data[di + 3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
      {
        id: 'glitch', label: 'Glitch',
        params: [{ id: 'intensity', label: 'Intensity', min: 1, max: 10, default: 3 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const n = (p.intensity ?? 3) * 3;
          const w = canvas.width, h = canvas.height;
          for (let i = 0; i < n; i++) {
            const y = Math.random() * h;
            const sliceH = Math.random() * 20 + 5;
            const shift = (Math.random() - 0.5) * 40 * (p.intensity ?? 3);
            const idata = ctx.getImageData(0, y, w, sliceH);
            ctx.putImageData(idata, shift, y);
          }
        },
      },
      {
        id: 'noise', label: 'Noise',
        params: [{ id: 'amount', label: 'Amount', min: 1, max: 100, default: 20 }],
        apply: (canvas, p) => {
          const amount = p.amount ?? 20;
          applyPixelOp(canvas, (r, g, b, a) => {
            const n = (Math.random() - 0.5) * amount * 2;
            return [
              Math.min(255, Math.max(0, r + n)),
              Math.min(255, Math.max(0, g + n)),
              Math.min(255, Math.max(0, b + n)),
              a,
            ];
          });
        },
      },
      {
        id: 'bloom', label: 'Bloom',
        params: [{ id: 'intensity', label: 'Intensity', min: 1, max: 5, default: 2 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const tmp = document.createElement('canvas');
          tmp.width = canvas.width; tmp.height = canvas.height;
          const tc = tmp.getContext('2d')!;
          tc.filter = `blur(${(p.intensity ?? 2) * 3}px) brightness(1.5)`;
          tc.drawImage(canvas, 0, 0);
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.5;
          ctx.drawImage(tmp, 0, 0);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        },
      },
      {
        id: 'chrome', label: 'Chrome',
        apply: (canvas) => {
          applyCssFilter(canvas, 'contrast(1.5) brightness(1.1) saturate(0.5)');
          applyConvolve(canvas, [0, -1, 0, -1, 5, -1, 0, -1, 0], 3);
        },
      },
      {
        id: 'retro_game', label: 'Retro Game',
        params: [{ id: 'size', label: 'Pixel Size', min: 2, max: 16, default: 6 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const size = p.size ?? 6;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
              const idx = (y * w + x) * 4;
              const r = Math.round(src.data[idx] / 85) * 85;
              const g = Math.round(src.data[idx + 1] / 85) * 85;
              const b = Math.round(src.data[idx + 2] / 85) * 85;
              ctx.fillStyle = `rgb(${r},${g},${b})`;
              ctx.fillRect(x, y, size, size);
            }
          }
        },
      },
      {
        id: 'cross_filter', label: 'Cross Filter',
        params: [{ id: 'length', label: 'Length', min: 10, max: 100, default: 40 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const len = p.length ?? 40;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          ctx.globalAlpha = 0.3;
          for (let y = 0; y < h; y += 40) {
            for (let x = 0; x < w; x += 40) {
              const idx = (y * w + x) * 4;
              const brightness = (src.data[idx] + src.data[idx+1] + src.data[idx+2]) / 3;
              if (brightness > 200) {
                ctx.strokeStyle = `rgba(255,255,200,${brightness/255})`;
                ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x + len, y); ctx.stroke();
                ctx.beginPath(); ctx.moveTo(x, y - len); ctx.lineTo(x, y + len); ctx.stroke();
              }
            }
          }
          ctx.globalAlpha = 1;
        },
      },
    ],
  },
  {
    id: 'pixellate',
    label: 'PIXELLATE',
    effects: [
      {
        id: 'square_pixel', label: 'Square Pixelate',
        params: [{ id: 'size', label: 'Size', min: 2, max: 64, default: 12 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const size = p.size ?? 12;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
              let r = 0, g = 0, b = 0, a = 0, count = 0;
              for (let dy = 0; dy < size && y + dy < h; dy++) {
                for (let dx = 0; dx < size && x + dx < w; dx++) {
                  const idx = ((y + dy) * w + (x + dx)) * 4;
                  r += src.data[idx]; g += src.data[idx+1]; b += src.data[idx+2]; a += src.data[idx+3]; count++;
                }
              }
              ctx.fillStyle = `rgba(${r/count|0},${g/count|0},${b/count|0},${a/count/255})`;
              ctx.fillRect(x, y, size, size);
            }
          }
        },
      },
      {
        id: 'hex_pixel', label: 'Hexagonal Pixelate',
        params: [{ id: 'size', label: 'Size', min: 8, max: 64, default: 20 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const size = p.size ?? 20;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          const hexW = size * 2;
          const hexH = Math.sqrt(3) * size;
          for (let row = 0; row * hexH < h + hexH; row++) {
            for (let col = 0; col * hexW * 0.75 < w + hexW; col++) {
              const cx = col * hexW * 0.75 + (row % 2 === 0 ? 0 : hexW * 0.375);
              const cy = row * hexH;
              const sx = Math.min(w - 1, Math.max(0, Math.round(cx)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(cy)));
              const idx = (sy * w + sx) * 4;
              ctx.fillStyle = `rgba(${src.data[idx]},${src.data[idx+1]},${src.data[idx+2]},${src.data[idx+3]/255})`;
              ctx.beginPath();
              for (let i = 0; i < 6; i++) {
                const angle = (i * Math.PI) / 3;
                if (i === 0) ctx.moveTo(cx + size * Math.cos(angle), cy + size * Math.sin(angle));
                else ctx.lineTo(cx + size * Math.cos(angle), cy + size * Math.sin(angle));
              }
              ctx.closePath();
              ctx.fill();
            }
          }
        },
      },
      {
        id: 'pointillize', label: 'Pointillize',
        params: [{ id: 'size', label: 'Dot Size', min: 4, max: 30, default: 8 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const size = p.size ?? 8;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
              const jx = x + (Math.random() - 0.5) * size;
              const jy = y + (Math.random() - 0.5) * size;
              const sx = Math.min(w - 1, Math.max(0, Math.round(jx)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(jy)));
              const idx = (sy * w + sx) * 4;
              ctx.fillStyle = `rgba(${src.data[idx]},${src.data[idx+1]},${src.data[idx+2]},${src.data[idx+3]/255})`;
              ctx.beginPath();
              ctx.arc(jx, jy, size / 2, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        },
      },
      {
        id: 'crystallize', label: 'Pixelate Crystallize',
        params: [{ id: 'size', label: 'Size', min: 4, max: 40, default: 15 }],
        apply: (canvas, p) => {
          const size = p.size ?? 15;
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const w = canvas.width, h = canvas.height;
          const src = ctx.getImageData(0, 0, w, h);
          const pts: { x: number; y: number }[] = [];
          for (let y = 0; y < h; y += size) {
            for (let x = 0; x < w; x += size) {
              pts.push({ x: x + Math.random() * size, y: y + Math.random() * size });
            }
          }
          const dst = ctx.createImageData(src);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              let best = Infinity, bi = 0;
              for (let i = 0; i < pts.length; i++) {
                const d = (x - pts[i].x) ** 2 + (y - pts[i].y) ** 2;
                if (d < best) { best = d; bi = i; }
              }
              const sx = Math.min(w - 1, Math.max(0, Math.round(pts[bi].x)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(pts[bi].y)));
              const si = (sy * w + sx) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
    ],
  },
  {
    id: 'transform',
    label: 'TRANSFORM',
    effects: [
      { id: 'original', label: 'Original', apply: () => {} },
      {
        id: 'wave', label: 'Wave',
        params: [
          { id: 'amplitude', label: 'Amplitude', min: 1, max: 40, default: 10 },
          { id: 'frequency', label: 'Frequency', min: 1, max: 20, default: 5 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const amp = p.amplitude ?? 10, freq = p.frequency ?? 5;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const sx = x + Math.sin((y / h) * freq * Math.PI * 2) * amp;
              const sy = y + Math.sin((x / w) * freq * Math.PI * 2) * amp;
              const sxi = Math.min(w - 1, Math.max(0, Math.round(sx)));
              const syi = Math.min(h - 1, Math.max(0, Math.round(sy)));
              const si = (syi * w + sxi) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
      {
        id: 'ripple', label: 'Ripple',
        params: [
          { id: 'amplitude', label: 'Amplitude', min: 1, max: 30, default: 8 },
          { id: 'wavelength', label: 'Wavelength', min: 10, max: 100, default: 30 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const amp = p.amplitude ?? 8, wl = p.wavelength ?? 30;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          const cx = w / 2, cy = h / 2;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dx = x - cx, dy = y - cy;
              const dist = Math.sqrt(dx * dx + dy * dy);
              const shift = Math.sin((dist / wl) * Math.PI * 2) * amp;
              const angle = Math.atan2(dy, dx);
              const sx = Math.min(w - 1, Math.max(0, Math.round(x + Math.cos(angle) * shift)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(y + Math.sin(angle) * shift)));
              const si = (sy * w + sx) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
      {
        id: 'twirl', label: 'Twirl',
        params: [{ id: 'angle', label: 'Angle', min: -180, max: 180, default: 45 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const maxAngle = ((p.angle ?? 45) * Math.PI) / 180;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          const cx = w / 2, cy = h / 2;
          const maxR = Math.sqrt(cx * cx + cy * cy);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dx = x - cx, dy = y - cy;
              const r = Math.sqrt(dx * dx + dy * dy);
              const angle = Math.atan2(dy, dx) + maxAngle * (1 - r / maxR);
              const sx = Math.min(w - 1, Math.max(0, Math.round(cx + r * Math.cos(angle))));
              const sy = Math.min(h - 1, Math.max(0, Math.round(cy + r * Math.sin(angle))));
              const si = (sy * w + sx) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
      {
        id: 'fisheye', label: 'Fisheye Lens',
        params: [{ id: 'strength', label: 'Strength', min: 1, max: 10, default: 3 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const strength = (p.strength ?? 3) / 10;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          const cx = w / 2, cy = h / 2;
          const maxR = Math.sqrt(cx * cx + cy * cy);
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dx = (x - cx) / maxR, dy = (y - cy) / maxR;
              const r = Math.sqrt(dx * dx + dy * dy);
              const theta = Math.atan2(dy, dx);
              const nr = Math.pow(r, 1 + strength);
              const sx = Math.min(w - 1, Math.max(0, Math.round(cx + nr * Math.cos(theta) * maxR)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(cy + nr * Math.sin(theta) * maxR)));
              const si = (sy * w + sx) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
      {
        id: 'polar', label: 'Polar Coordinates',
        apply: (canvas) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const src = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const dst = ctx.createImageData(src);
          const w = canvas.width, h = canvas.height;
          const cx = w / 2, cy = h / 2;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const dx = x - cx, dy = y - cy;
              const r = (Math.sqrt(dx * dx + dy * dy) / Math.sqrt(cx * cx + cy * cy));
              const theta = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
              const sx = Math.min(w - 1, Math.max(0, Math.round(theta * w)));
              const sy = Math.min(h - 1, Math.max(0, Math.round(r * h)));
              const si = (sy * w + sx) * 4;
              const di = (y * w + x) * 4;
              dst.data[di] = src.data[si]; dst.data[di+1] = src.data[si+1];
              dst.data[di+2] = src.data[si+2]; dst.data[di+3] = src.data[si+3];
            }
          }
          ctx.putImageData(dst, 0, 0);
        },
      },
    ],
  },
  {
    id: 'frame',
    label: 'FRAME',
    effects: [
      {
        id: 'blur_frame', label: 'Blur Frame',
        params: [
          { id: 'width', label: 'Frame Width', min: 5, max: 100, default: 30 },
          { id: 'blur', label: 'Blur', min: 2, max: 30, default: 10 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
          const fw = p.width ?? 30, blur = p.blur ?? 10;
          const w = canvas.width, h = canvas.height;
          const tmp = document.createElement('canvas');
          tmp.width = w; tmp.height = h;
          const tc = tmp.getContext('2d')!;
          tc.filter = `blur(${blur}px)`;
          tc.drawImage(canvas, 0, 0);
          ctx.save();
          const outer = new Path2D();
          outer.rect(0, 0, w, h);
          const inner = new Path2D();
          inner.rect(fw, fw, w - fw * 2, h - fw * 2);
          ctx.clip(outer);
          const clip = new Path2D();
          clip.rect(0, 0, w, h);
          clip.rect(fw, fw, w - fw * 2, h - fw * 2);
          ctx.clip(clip, 'evenodd');
          ctx.drawImage(tmp, 0, 0);
          ctx.restore();
        },
      },
      {
        id: 'vignette', label: 'Table (Size)',
        params: [{ id: 'size', label: 'Intensity', min: 1, max: 10, default: 4 }],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d')!;
          const w = canvas.width, h = canvas.height;
          const cx = w / 2, cy = h / 2;
          const strength = (p.size ?? 4) / 10;
          const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(cx, cy));
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(0.5 + strength * 0.3, 'rgba(0,0,0,0)');
          gr.addColorStop(1, `rgba(0,0,0,${strength * 0.8})`);
          ctx.fillStyle = gr;
          ctx.fillRect(0, 0, w, h);
        },
      },
      {
        id: 'table_count', label: 'Table (Count)',
        params: [
          { id: 'cols', label: 'Columns', min: 1, max: 6, default: 2 },
          { id: 'rows', label: 'Rows', min: 1, max: 6, default: 2 },
        ],
        apply: (canvas, p) => {
          const ctx = canvas.getContext('2d')!;
          const cols = Math.round(p.cols ?? 2), rows = Math.round(p.rows ?? 2);
          const w = canvas.width, h = canvas.height;
          ctx.strokeStyle = 'rgba(0,0,0,0.6)';
          ctx.lineWidth = Math.max(1, w / 300);
          for (let c = 1; c < cols; c++) {
            ctx.beginPath(); ctx.moveTo(c * w / cols, 0); ctx.lineTo(c * w / cols, h); ctx.stroke();
          }
          for (let r = 1; r < rows; r++) {
            ctx.beginPath(); ctx.moveTo(0, r * h / rows); ctx.lineTo(w, r * h / rows); ctx.stroke();
          }
        },
      },
    ],
  },
];

interface EffectsFiltersDockProps {
  getActiveCanvas: () => HTMLCanvasElement | null;
  onApplied: () => void;
  onClose: () => void;
}

export function EffectsFiltersDock({ getActiveCanvas, onApplied, onClose }: EffectsFiltersDockProps) {
  const [activeCategoryId, setActiveCategoryId] = useState(CATEGORIES[0].id);
  const [selectedEffectId, setSelectedEffectId] = useState<string | null>(null);
  const [params, setParams] = useState<Record<string, number>>({});
  const backupRef = useRef<ImageData | null>(null);
  const previewActiveRef = useRef(false);

  const activeCategory = CATEGORIES.find(c => c.id === activeCategoryId)!;
  const selectedEffect = activeCategory.effects.find(e => e.id === selectedEffectId) ?? null;

  useEffect(() => {
    const canvas = getActiveCanvas();
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    backupRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return () => {
      if (backupRef.current) {
        const c = getActiveCanvas();
        if (c) {
          const ct = c.getContext('2d');
          if (ct) ct.putImageData(backupRef.current, 0, 0);
        }
      }
    };
  }, []);

  const selectEffect = (effect: Effect) => {
    const canvas = getActiveCanvas();
    if (canvas && backupRef.current) {
      const ctx = canvas.getContext('2d')!;
      ctx.putImageData(backupRef.current, 0, 0);
    }
    const defaultParams: Record<string, number> = {};
    effect.params?.forEach(p => { defaultParams[p.id] = p.default; });
    setParams(defaultParams);
    setSelectedEffectId(effect.id);
    previewActiveRef.current = false;
  };

  const applyPreview = (effect: Effect, p: Record<string, number>) => {
    const canvas = getActiveCanvas();
    if (!canvas || !backupRef.current) return;
    const ctx = canvas.getContext('2d')!;
    ctx.putImageData(backupRef.current, 0, 0);
    effect.apply(canvas, p);
    previewActiveRef.current = true;
  };

  const handleParamChange = (paramId: string, value: number) => {
    const newParams = { ...params, [paramId]: value };
    setParams(newParams);
    if (selectedEffect) applyPreview(selectedEffect, newParams);
  };

  const handleApply = () => {
    if (!selectedEffect) return;
    const canvas = getActiveCanvas();
    if (!canvas || !backupRef.current) return;
    const ctx = canvas.getContext('2d')!;
    ctx.putImageData(backupRef.current, 0, 0);
    selectedEffect.apply(canvas, params);
    backupRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);
    previewActiveRef.current = false;
    setSelectedEffectId(null);
    onApplied();
  };

  const handleClose = () => {
    if (backupRef.current) {
      const canvas = getActiveCanvas();
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        ctx.putImageData(backupRef.current, 0, 0);
      }
    }
    backupRef.current = null;
    onApplied();
    onClose();
  };

  const handleCategoryChange = (catId: string) => {
    if (backupRef.current) {
      const canvas = getActiveCanvas();
      if (canvas) {
        const ctx = canvas.getContext('2d')!;
        ctx.putImageData(backupRef.current, 0, 0);
      }
    }
    setActiveCategoryId(catId);
    setSelectedEffectId(null);
    previewActiveRef.current = false;
  };

  return (
    <div className="absolute bottom-0 left-0 right-0 z-50 bg-card border-t border-border shadow-2xl flex flex-col"
      style={{ height: selectedEffect?.params?.length ? 260 : 200 }}>
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {CATEGORIES.map(cat => (
            <button
              key={cat.id}
              onClick={() => handleCategoryChange(cat.id)}
              className={cn(
                'px-2.5 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap transition-colors shrink-0',
                activeCategoryId === cat.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 ml-2 shrink-0">
          {selectedEffect && (
            <Button size="sm" className="h-7 text-xs px-3" onClick={handleApply}>
              Apply
            </Button>
          )}
          <button onClick={handleClose} className="text-muted-foreground hover:text-foreground p-1">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="overflow-x-auto flex items-start gap-2 p-2 pb-1">
          {activeCategory.effects.map(effect => (
            <button
              key={effect.id}
              onClick={() => selectEffect(effect)}
              className={cn(
                'shrink-0 flex flex-col items-center gap-1 p-1.5 rounded-lg border transition-colors',
                selectedEffectId === effect.id
                  ? 'border-primary bg-primary/10'
                  : 'border-border bg-muted/30 hover:border-primary/50 hover:bg-muted/60'
              )}
              style={{ width: 72 }}
            >
              <div className="w-14 h-10 rounded bg-muted/60 flex items-center justify-center text-[9px] text-muted-foreground font-medium overflow-hidden">
                <span className="text-center leading-tight px-1">{effect.label}</span>
              </div>
              <span className="text-[10px] text-foreground/80 leading-tight text-center w-full truncate">{effect.label}</span>
            </button>
          ))}
        </div>

        {selectedEffect && selectedEffect.params && selectedEffect.params.length > 0 && (
          <div className="px-3 py-2 border-t border-border flex flex-wrap gap-x-6 gap-y-2">
            {selectedEffect.params.map(param => (
              <div key={param.id} className="flex items-center gap-2 min-w-[160px]">
                <span className="text-[11px] text-muted-foreground w-24 shrink-0">{param.label}</span>
                <Slider
                  min={param.min} max={param.max} step={param.step ?? 1}
                  value={[params[param.id] ?? param.default]}
                  onValueChange={([v]) => handleParamChange(param.id, v)}
                  className="flex-1 min-w-[80px]"
                />
                <span className="text-[11px] font-mono text-foreground w-8 text-right">{params[param.id] ?? param.default}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
