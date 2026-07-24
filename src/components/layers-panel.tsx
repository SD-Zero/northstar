import { useState, useEffect, useRef, useCallback } from "react";
import {
  Plus, GripVertical, Eye, EyeOff, Lock, Unlock, Pencil,
  ArrowDownToLine, Trash2, Eraser, ChevronDown, ChevronRight,
  Copy, Scissors, CornerDownRight, Folder, FolderOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export interface LayerData {
  id: string;
  name: string;
  visible: boolean;
  blendMode: string;
  alphaLock: boolean;
  clippingMask: boolean;
  opacity: number;
  locked?: boolean;
  isBackground?: boolean;
  type?: 'layer' | 'folder';
  parentId?: string;
  collapsed?: boolean;
}

interface LayersPanelProps {
  layers: LayerData[];
  activeLayerId: string;
  thumbnails: Record<string, string>;
  onAddLayer: () => void;
  onAddFolder: () => void;
  onToggleVisibility: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerData>) => void;
  onReorderLayers: (layers: LayerData[]) => void;
  onClearLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMergeDown: (id: string) => void;
  side?: 'left' | 'right';
}

const BLEND_MODE_GROUPS: Array<{ header?: string; modes: { label: string; value: string }[] }> = [
  { modes: [{ label: 'Normal', value: 'source-over' }] },
  {
    header: 'Darken',
    modes: [
      { label: 'Darken', value: 'darken' },
      { label: 'Multiply', value: 'multiply' },
      { label: 'Color Burn', value: 'color-burn' },
      { label: 'Linear Burn', value: 'linear-burn' },
    ],
  },
  {
    header: 'Lighten',
    modes: [
      { label: 'Lighten', value: 'lighten' },
      { label: 'Screen', value: 'screen' },
      { label: 'Color Dodge', value: 'color-dodge' },
      { label: 'Add', value: 'lighter' },
    ],
  },
  {
    header: 'Contrast',
    modes: [
      { label: 'Overlay', value: 'overlay' },
      { label: 'Soft Light', value: 'soft-light' },
      { label: 'Hard Light', value: 'hard-light' },
    ],
  },
  {
    header: 'Difference',
    modes: [
      { label: 'Difference', value: 'difference' },
      { label: 'Exclusion', value: 'exclusion' },
      { label: 'Subtract', value: 'subtract' },
    ],
  },
  {
    header: 'Color',
    modes: [
      { label: 'Hue', value: 'hue' },
      { label: 'Saturation', value: 'saturation' },
      { label: 'Color', value: 'color' },
      { label: 'Luminosity', value: 'luminosity' },
    ],
  },
];

const ALL_BLEND_MODES = BLEND_MODE_GROUPS.flatMap(g => g.modes);

function AlphaLockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 14 14" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="3" height="3" fill="currentColor" opacity="0.5"/>
      <rect x="4" y="1" width="3" height="3" fill="currentColor" opacity="0.15"/>
      <rect x="1" y="4" width="3" height="3" fill="currentColor" opacity="0.15"/>
      <rect x="4" y="4" width="3" height="3" fill="currentColor" opacity="0.5"/>
      <rect x="7.5" y="8" width="5" height="4" rx="0.8" fill="currentColor"/>
      <path d="M9 8V6.5a1.5 1.5 0 0 1 3 0V8" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" fill="none"/>
    </svg>
  );
}

export function BlendModeDropdown({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = ALL_BLEND_MODES.find(m => m.value === value)?.label ?? 'Normal';

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        disabled={disabled}
        className={cn("h-7 px-2 text-[11px] rounded border border-border bg-muted/20 flex items-center gap-1 hover:bg-muted/40 transition-colors w-full",
          disabled && "opacity-40 cursor-not-allowed")}
        onClick={() => !disabled && setOpen(v => !v)}
      >
        <span className="flex-1 text-left truncate">{current}</span>
        <ChevronDown className={cn("w-3 h-3 opacity-50 transition-transform shrink-0", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-2xl z-[200] max-h-52 overflow-y-auto">
          {BLEND_MODE_GROUPS.map((group, gi) => (
            <div key={gi}>
              {gi > 0 && <div className="h-px bg-border/60 mx-2 my-0.5" />}
              {group.header && (
                <div className="px-2 pt-1.5 pb-0.5 text-[9px] font-semibold text-muted-foreground uppercase tracking-widest">{group.header}</div>
              )}
              {group.modes.map(mode => (
                <button key={mode.value}
                  className={cn("w-full text-left px-3 py-1 text-[11px] hover:bg-muted/50 transition-colors",
                    value === mode.value && "bg-primary/10 text-primary font-medium")}
                  onClick={() => { onChange(mode.value); setOpen(false); }}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ActionBtn({ children, title, onClick, disabled, active, danger }: {
  children: React.ReactNode; title: string;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean; active?: boolean; danger?: boolean;
}) {
  return (
    <button title={title} disabled={disabled} onClick={onClick}
      className={cn(
        "flex items-center justify-center w-7 h-7 rounded transition-colors shrink-0",
        disabled ? "opacity-25 cursor-not-allowed"
          : danger ? "text-muted-foreground hover:text-red-400 hover:bg-red-400/10"
          : active ? "text-primary bg-primary/15 hover:bg-primary/25"
          : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
      )}
    >
      {children}
    </button>
  );
}

type PendingAction = { kind: 'clear' | 'delete'; cooldown: number } | null;

export function LayersPanel({
  layers, activeLayerId, thumbnails,
  onAddLayer, onAddFolder, onToggleVisibility, onDeleteLayer, onSelectLayer,
  onUpdateLayer, onClearLayer, onMergeDown, onReorderLayers, onDuplicateLayer,
  side = 'right',
}: LayersPanelProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [pending, setPending] = useState<PendingAction>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  // Pointer-based drag state
  const dragState = useRef<{
    dragId: string;
    startY: number;
    currentOverId: string | null;
    el: HTMLElement | null;
    ghost: HTMLElement | null;
  } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const activeLayer = layers.find(l => l.id === activeLayerId);
  const activeLayerIndex = layers.findIndex(l => l.id === activeLayerId);
  const canMergeDown = activeLayerIndex > 0 && !activeLayer?.isBackground;

  useEffect(() => { if (renamingId) renameInputRef.current?.focus(); }, [renamingId]);


  const startRename = useCallback(() => {
    if (!activeLayer) return;
    setRenamingId(activeLayer.id); setRenameValue(activeLayer.name);
  }, [activeLayer]);

  const commitRename = useCallback(() => {
    if (renamingId && renameValue.trim()) onUpdateLayer(renamingId, { name: renameValue.trim() });
    setRenamingId(null);
  }, [renamingId, renameValue, onUpdateLayer]);

  const commitReorder = useCallback((fromId: string, toId: string) => {
    if (fromId === toId) return;
    const fromLayer = layers.find(l => l.id === fromId);
    const toLayer = layers.find(l => l.id === toId);
    if (fromLayer?.isBackground) return;

    // If dropping onto a folder, make the layer a child of that folder AND move
    // it to just before the folder in the array so it appears below the folder
    // row in the reversed display.  Without the reposition, a layer that was
    // above the folder keeps its higher array index and stays visually above the
    // folder header even though it now has parentId set.
    if (toLayer?.type === 'folder') {
      const folderIdx = layers.findIndex(l => l.id === toId);
      const fromIdx   = layers.findIndex(l => l.id === fromId);
      if (fromIdx === -1 || folderIdx === -1) return;

      // Remove the dragged layer, then insert it immediately before the folder.
      const next = layers.filter(l => l.id !== fromId);
      const newFolderIdx = next.findIndex(l => l.id === toId);
      const movedLayer = { ...layers[fromIdx], parentId: toId };
      next.splice(newFolderIdx, 0, movedLayer);

      onReorderLayers(next);
      return;
    }

    // Normal reorder — displayLayers is reversed (top of UI = last in layers array)
    const display = [...layers].reverse();
    const fromIdx = display.findIndex(l => l.id === fromId);
    const toIdx   = display.findIndex(l => l.id === toId);
    if (fromIdx === -1 || toIdx === -1) return;

    // When dragging a folder, treat it and all its children as a single block so
    // the children travel with the folder.  Prevent dropping a folder onto one of
    // its own children (it would create an orphaned state).
    if (fromLayer?.type === 'folder') {
      const childIds = new Set(layers.filter(l => l.parentId === fromId).map(l => l.id));
      if (childIds.has(toId)) return; // can't drop a folder onto its own child

      // Separate the block (folder + children, in their current display order)
      // from everything else.
      const blockIds = new Set([fromId, ...childIds]);
      const block = display.filter(l => blockIds.has(l.id));
      const rest  = display.filter(l => !blockIds.has(l.id));

      const newToIdx = rest.findIndex(l => l.id === toId);
      if (newToIdx === -1) return;

      // Insert the whole block where the target layer sits in `rest`.
      rest.splice(newToIdx, 0, ...block);

      const reverted = [...rest].reverse();
      const bgIdx = reverted.findIndex(l => l.isBackground);
      if (bgIdx > 0) {
        const [bg] = reverted.splice(bgIdx, 1);
        reverted.unshift(bg);
      }
      onReorderLayers([...reverted]);
      return;
    }

    const next = [...display];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    const reverted = [...next].reverse();
    const bgIdx = reverted.findIndex(l => l.isBackground);
    if (bgIdx > 0) {
      const [bg] = reverted.splice(bgIdx, 1);
      reverted.unshift(bg);
    }
    onReorderLayers([...reverted]);
  }, [layers, onReorderLayers, onUpdateLayer]);

  // Pointer drag handlers attached to the grip
  const handleGripPointerDown = useCallback((e: React.PointerEvent, layerId: string, isBg: boolean) => {
    if (isBg) return;
    e.preventDefault();
    e.stopPropagation();

    const row = (e.currentTarget as HTMLElement).closest('[data-layer-id]') as HTMLElement;
    if (!row) return;

    // Create ghost
    const ghost = row.cloneNode(true) as HTMLElement;
    ghost.style.position = 'fixed';
    ghost.style.pointerEvents = 'none';
    ghost.style.opacity = '0.7';
    ghost.style.zIndex = '9999';
    ghost.style.width = row.offsetWidth + 'px';
    ghost.style.left = row.getBoundingClientRect().left + 'px';
    ghost.style.top = row.getBoundingClientRect().top + 'px';
    ghost.style.boxShadow = '0 8px 32px rgba(0,0,0,0.4)';
    ghost.style.borderRadius = '8px';
    document.body.appendChild(ghost);

    dragState.current = {
      dragId: layerId,
      startY: e.clientY,
      currentOverId: null,
      el: row,
      ghost,
    };
    setDragId(layerId);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handleGripPointerMove = useCallback((e: React.PointerEvent) => {
    const ds = dragState.current;
    if (!ds) return;
    e.preventDefault();

    // Move ghost
    if (ds.ghost) {
      const rect = ds.el!.getBoundingClientRect();
      ds.ghost.style.top = (rect.top + (e.clientY - ds.startY) + (e.clientY - ds.startY > 0 ? 0 : 0)) + 'px';
      // simpler: just follow pointer
      ds.ghost.style.top = (e.clientY - 12) + 'px';
    }

    // Find which layer row we're hovering over
    const listEl = listRef.current;
    if (!listEl) return;
    const rows = listEl.querySelectorAll('[data-layer-id]');
    let foundId: string | null = null;
    for (const row of rows) {
      const rect = row.getBoundingClientRect();
      if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
        foundId = (row as HTMLElement).dataset.layerId ?? null;
        break;
      }
    }
    if (foundId !== ds.currentOverId) {
      ds.currentOverId = foundId;
      setOverId(foundId);
    }
  }, []);

  const handleGripPointerUp = useCallback((e: React.PointerEvent) => {
    const ds = dragState.current;
    if (!ds) return;
    e.preventDefault();

    if (ds.ghost) {
      document.body.removeChild(ds.ghost);
    }

    if (ds.currentOverId && ds.currentOverId !== ds.dragId) {
      commitReorder(ds.dragId, ds.currentOverId);
    }

    dragState.current = null;
    setDragId(null);
    setOverId(null);
  }, [commitReorder]);

  if (!activeLayer) return null;

  const collapsedFolderIds = new Set(layers.filter(l => l.type === 'folder' && l.collapsed).map(l => l.id));
  const displayLayers = [...layers].reverse().filter(l => {
    if (!l.parentId) return true;
    return !collapsedFolderIds.has(l.parentId);
  });

  const isBackground = !!activeLayer.isBackground;
  const isFolder = activeLayer.type === 'folder';

  return (
    <div className={cn("w-64 bg-card h-full flex flex-col shrink-0 z-20", side === 'left' ? "border-r border-border" : "border-l border-border")}>
      {/* Header */}
      <div className="h-11 border-b border-border flex items-center justify-between px-3 shrink-0">
        <span className="text-sm font-semibold text-foreground">Layers</span>
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon" className="w-7 h-7" onClick={onAddFolder} title="New Group">
            <Folder className="w-3.5 h-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="w-7 h-7" onClick={onAddLayer} data-testid="button-add-layer" title="New Layer">
            <Plus className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Controls for active layer */}
      <div className="border-b border-border px-2 py-2 flex flex-col gap-2 shrink-0">
        {pending ? (
          <div className="flex items-center gap-1.5 px-0.5">
            <span className="text-[10px] text-muted-foreground flex-1">
              {pending.kind === 'clear' ? 'Clear all content?' : 'Delete this layer?'}
            </span>
            <button className="text-[10px] px-2 py-0.5 rounded bg-muted/40 hover:bg-muted/60 text-muted-foreground" onClick={() => setPending(null)}>Cancel</button>
            <button
              className="text-[10px] px-2 py-0.5 rounded font-medium bg-primary/80 hover:bg-primary text-primary-foreground"
              onClick={() => {
                if (pending.kind === 'clear') onClearLayer(activeLayerId);
                else onDeleteLayer(activeLayerId);
                setPending(null);
              }}
            >
              Confirm
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-0.5">
            <ActionBtn
              title={activeLayer.locked ? 'Unlock layer' : 'Lock layer'}
              active={!!activeLayer.locked}
              disabled={isBackground}
              onClick={() => !isBackground && onUpdateLayer(activeLayerId, { locked: !activeLayer.locked })}
            >
              {activeLayer.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            </ActionBtn>
            <ActionBtn title="Merge down" disabled={!canMergeDown || isFolder} onClick={() => onMergeDown(activeLayerId)}>
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </ActionBtn>
            <ActionBtn title="Rename" onClick={startRename}>
              <Pencil className="w-3.5 h-3.5" />
            </ActionBtn>
            <ActionBtn title="Duplicate layer" disabled={isBackground || isFolder} onClick={() => !isBackground && !isFolder && onDuplicateLayer(activeLayerId)}>
              <Copy className="w-3.5 h-3.5" />
            </ActionBtn>
            <ActionBtn title="Alpha lock" active={activeLayer.alphaLock} disabled={isFolder || isBackground}
              onClick={() => !isFolder && !isBackground && onUpdateLayer(activeLayerId, { alphaLock: !activeLayer.alphaLock })}>
              <AlphaLockIcon className="w-3.5 h-3.5" />
            </ActionBtn>
            <ActionBtn title="Clipping mask" active={activeLayer.clippingMask} disabled={isFolder || isBackground}
              onClick={() => !isFolder && !isBackground && onUpdateLayer(activeLayerId, { clippingMask: !activeLayer.clippingMask })}>
              <CornerDownRight className="w-3.5 h-3.5" />
            </ActionBtn>
            <div className="flex-1" />
            <div className="w-px h-4 bg-border/60 shrink-0" />
            <ActionBtn title="Clear layer" disabled={isFolder} onClick={() => !isFolder && setPending({ kind: 'clear', cooldown: 0 })}>
              <Eraser className="w-3.5 h-3.5" />
            </ActionBtn>
            <ActionBtn title={isBackground ? 'Cannot delete Background layer' : 'Delete layer'}
              disabled={isBackground}
              danger
              onClick={() => !isBackground && setPending({ kind: 'delete', cooldown: 0 })}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </ActionBtn>
          </div>
        )}

        {/* Blend mode + opacity */}
        <div className="flex items-center gap-2">
          <div className="w-[88px] shrink-0">
            <BlendModeDropdown value={activeLayer.blendMode} onChange={v => onUpdateLayer(activeLayerId, { blendMode: v })} />
          </div>
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <Slider
              min={0} max={100} step={1}
              value={[activeLayer.opacity]}
              onValueChange={([v]) => onUpdateLayer(activeLayerId, { opacity: v })}
              trackClassName="bg-muted/40" rangeClassName="bg-primary/60" className="flex-1"
            />
            <span className="text-[10px] font-mono text-muted-foreground w-6 text-right shrink-0 tabular-nums">{activeLayer.opacity}</span>
          </div>
        </div>
      </div>

      {/* Layer list */}
      <ScrollArea className="flex-1 p-2">
        <div className="flex flex-col gap-0.5" ref={listRef}>
          {displayLayers.map(layer => {
            const isActive = layer.id === activeLayerId;
            const thumb = thumbnails[layer.id];
            const isRenaming = renamingId === layer.id;
            const isDragging = dragId === layer.id;
            const isOver = overId === layer.id && dragId !== layer.id;
            const isChildLayer = !!layer.parentId;
            const isFolderRow = layer.type === 'folder';
            const isBg = !!layer.isBackground;

            return (
              <div
                key={layer.id}
                data-layer-id={layer.id}
                data-testid={`layer-row-${layer.id}`}
                className={cn(
                  "flex items-center gap-1.5 px-1.5 py-1 rounded-md border text-sm transition-colors select-none",
                  isActive ? "bg-primary/10 border-primary/30 ring-1 ring-primary/20" : "bg-card border-transparent hover:bg-muted/30",
                  isDragging && "opacity-40 border-dashed border-primary/40",
                  isOver && "border-primary/60 bg-primary/5",
                  layer.clippingMask && !isDragging && !isChildLayer && "ml-4",
                  isChildLayer && "ml-5",
                )}
                onClick={() => onSelectLayer(layer.id)}
              >
                {/* Grip */}
                {isBg ? (
                  <div className="w-3.5 h-3.5 shrink-0 opacity-30 flex items-center justify-center">
                    <Lock className="w-2.5 h-2.5" />
                  </div>
                ) : (
                  <div
                    className="cursor-grab active:cursor-grabbing text-muted-foreground/40 hover:text-muted-foreground/70 shrink-0 transition-colors touch-none"
                    onPointerDown={e => handleGripPointerDown(e, layer.id, isBg)}
                    onPointerMove={handleGripPointerMove}
                    onPointerUp={handleGripPointerUp}
                    onPointerCancel={handleGripPointerUp}
                    onClick={e => e.stopPropagation()}
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </div>
                )}

                {/* Folder: collapse toggle + visibility eye. Non-folder: visibility eye only */}
                {isFolderRow ? (
                  <>
                    <button className="text-muted-foreground hover:text-foreground shrink-0"
                      onClick={e => { e.stopPropagation(); onUpdateLayer(layer.id, { collapsed: !layer.collapsed }); }}>
                      {layer.collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button className="text-muted-foreground hover:text-foreground shrink-0"
                      onClick={e => { e.stopPropagation(); onToggleVisibility(layer.id); }}>
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                    </button>
                  </>
                ) : (
                  <button className="text-muted-foreground hover:text-foreground shrink-0"
                    onClick={e => { e.stopPropagation(); onToggleVisibility(layer.id); }}>
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                  </button>
                )}

                {/* Thumbnail or folder icon */}
                {isFolderRow ? (
                  <div className="w-9 h-6 bg-primary/5 rounded-sm border border-border/40 shrink-0 flex items-center justify-center">
                    {layer.collapsed ? <Folder className="w-3.5 h-3.5 text-primary/60" /> : <FolderOpen className="w-3.5 h-3.5 text-primary/60" />}
                  </div>
                ) : (
                  <div className="w-9 h-6 bg-white/10 rounded-sm border border-border/40 shrink-0 overflow-hidden relative pointer-events-none">
                    <div className="absolute inset-0 opacity-30"
                      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'%3E%3Crect width='4' height='4' fill='%23fff'/%3E%3Crect width='2' height='2' fill='%23ccc'/%3E%3Crect x='2' y='2' width='2' height='2' fill='%23ccc'/%3E%3C/svg%3E\")" }} />
                    {thumb && <img src={thumb} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                  </div>
                )}

                {/* Name / rename input */}
                {isRenaming ? (
                  <input ref={renameInputRef}
                    className="flex-1 min-w-0 bg-background border border-primary/50 rounded px-1 py-0 text-xs h-5 outline-none"
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setRenamingId(null); e.stopPropagation(); }}
                    onClick={e => e.stopPropagation()}
                    onBlur={commitRename}
                  />
                ) : (
                  <span className="flex-1 text-xs font-medium truncate min-w-0">{layer.name}</span>
                )}

                {/* Status icons */}
                {isBg && <span className="text-[8px] font-bold text-amber-400/70 shrink-0 uppercase tracking-wider">BG</span>}
                {layer.locked && !isBg && <Lock className="w-3 h-3 text-amber-400 shrink-0 opacity-80" />}
                {layer.alphaLock && !layer.locked && <AlphaLockIcon className="w-3 h-3 text-primary/60 shrink-0" />}
                {layer.clippingMask && <Scissors className="w-3 h-3 text-sky-400/70 shrink-0" />}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
}
