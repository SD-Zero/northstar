# Northstar

A full-featured digital painting and illustration app built with React, TypeScript, and HTML5 Canvas.

## Features

- **Full brush engine** — pressure simulation, speed dynamics, Catmull-Rom smoothing, spacing, fade in/out, jitter, blur, custom stamp brushes (import `.northbrush` files)
- **Layers** — unlimited layers, folders, blend modes, opacity, alpha lock, clipping masks, merge down, drag-to-reorder
- **Tools** — Brush, Eraser, Fill Bucket, Lasso, Free Transform, Gradient, Shapes (rectangle / circle / line), Smudge, Blur, Liquify, Clone Stamp, Eyedropper, Text, Symmetry
- **Effects & Filters** — 7 categories: Adjust Color, Blur, Style, Draw, Artistic, Pixellate, Transform (applied live to the active layer)
- **Animation mode** — frame-by-frame animation with onion skinning, FPS control, play/pause, music import, thumbnail strip
- **Custom palette** — floating draggable color palette with categories, drag-to-reorder swatches
- **Save / load** — `.north` file format (JSON), autosave to `localStorage`, export PNG or JPEG
- **Settings** — accent color, canvas backdrop, layout flip toggles, customizable toolbar

## Quick Start

```bash
# Install dependencies
npm install

# Start dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Build for Production

```bash
npm run build
npm run preview
```

## Tech Stack

| Layer | Libraries |
|---|---|
| UI framework | React 18 + TypeScript |
| Build tool | Vite 6 |
| Styling | Tailwind CSS v4 + shadcn/ui |
| Components | Radix UI primitives |
| Icons | Lucide React |
| Animation | Framer Motion |

## Project Structure

```
src/
├── App.tsx                        # Root — canvas config, routing (setup ↔ draw)
├── main.tsx                       # Entry point
├── index.css                      # Global CSS + Tailwind theme tokens
│
├── pages/
│   ├── setup.tsx                  # Canvas setup screen (size, background, open .north)
│   └── draw.tsx                   # Main drawing UI (all tools, panels, toolbar)
│
├── hooks/
│   └── use-canvas.ts              # Core canvas hook — brush engine, stamp system, undo/redo
│
├── components/
│   ├── brush-panel.tsx            # Brush library + settings (simple/advanced tabs)
│   ├── layers-panel.tsx           # Layers panel with drag-reorder
│   ├── color-picker.tsx           # HSV color wheel + recent colors
│   ├── custom-palette-panel.tsx   # Floating draggable custom palette
│   ├── effects-filters-dock.tsx   # Live effects & filters dock
│   ├── animation-dock.tsx         # Animation mode frame strip
│   ├── settings-modal.tsx         # App settings modal
│   └── ui/                        # shadcn/ui base components
│
├── lib/
│   ├── utils.ts                   # cn() helper
│   └── settings.ts                # App settings load/save/apply
│
└── data/
    └── simple-brushes.ts          # Built-in brush definitions
```

## File Formats

### `.north` (project file)
JSON structure saved by "Save as .north" and loaded via the setup screen. Contains:
- Canvas config (width, height, background)
- All layers with base64-encoded PNG pixel data
- Custom palette categories, position and lock state

### `.northbrush` (custom brush)
JSON exported from the Brush Panel → custom brush options. Contains brush texture (base64 PNG) and all settings.

## Customisation Notes

- **Accent color** lives in `index.css` under `--primary`. Change the HSL values for a different brand color. The Settings modal can also change it at runtime (stored in `localStorage`).
- **Built-in brushes** are defined in `src/data/simple-brushes.ts`. Each entry is a `SimpleBrush` with `name`, `category`, optional `textureDataUrl` (base64 PNG), and any settings overrides.
- **Max layer count** is hard-capped at 700 in `draw.tsx` (`MAX_LAYERS`). Adjust freely.
- **Autosave key** is `northstar-autosave` in `localStorage`. Change the string if you run multiple instances.
