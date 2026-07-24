import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, LockOpen, X, Plus, ChevronDown, ChevronRight, Pencil, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import type { NsPaletteCategory } from "@/App";

export const UNSORTED_CATEGORY_ID = "unsorted";
export const MAX_PALETTE_COLORS = 100;

export function createDefaultPaletteCategories(): NsPaletteCategory[] {
  return [
    {
      id: UNSORTED_CATEGORY_ID,
      name: "Unsorted",
      colors: [{ id: `c-${Date.now()}`, hex: "#ffffff" }],
    },
  ];
}

function genId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function countColors(categories: NsPaletteCategory[]) {
  return categories.reduce((sum, c) => sum + c.colors.length, 0);
}

function normalizeHex(value: string): string | null {
  let s = value.trim();
  if (!s.startsWith("#")) s = `#${s}`;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s.slice(1).split("").map(ch => ch + ch).join("")}`.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  return null;
}

interface CustomPalettePanelProps {
  categories: NsPaletteCategory[];
  onCategoriesChange: (updater: (prev: NsPaletteCategory[]) => NsPaletteCategory[]) => void;
  position: { x: number; y: number };
  onPositionChange: (pos: { x: number; y: number }) => void;
  locked: boolean;
  onLockedChange: (locked: boolean) => void;
  onClose: () => void;
  currentColor: string;
  onSelectColor: (hex: string) => void;
  editMode: boolean;
  onEditModeChange: (v: boolean) => void;
  onLimitReached: () => void;
}

export function CustomPalettePanel({
  categories,
  onCategoriesChange,
  position,
  onPositionChange,
  locked,
  onLockedChange,
  onClose,
  currentColor,
  onSelectColor,
  editMode,
  onEditModeChange,
  onLimitReached,
}: CustomPalettePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const headerDragInfo = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  const [deleteMode, setDeleteMode] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [addColorCatId, setAddColorCatId] = useState<string | null>(null);
  const [addColorHex, setAddColorHex] = useState("#ffffff");

  // Pointer-based drag state (works on iPad/touch and mouse)
  const colorDragInfo = useRef<{ catId: string; colorId: string; hex: string; pointerId: number } | null>(null);
  const [dragOver, setDragOver] = useState<{ catId: string; index: number } | null>(null);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number; hex: string } | null>(null);

  // Reset delete mode when edit mode is turned off
  useEffect(() => {
    if (!editMode) setDeleteMode(false);
  }, [editMode]);

  const totalColors = countColors(categories);

  const openAddColor = useCallback((catId: string) => {
    if (countColors(categories) >= MAX_PALETTE_COLORS) { onLimitReached(); return; }
    setAddColorCatId(catId);
    setAddColorHex(currentColor);
  }, [categories, currentColor, onLimitReached]);

  const closeAddColor = useCallback(() => {
    setAddColorCatId(null);
    setAddColorHex("#ffffff");
  }, []);

  const commitAddColor = useCallback(() => {
    if (!addColorCatId) return;
    const normalized = normalizeHex(addColorHex);
    if (!normalized) return;
    if (countColors(categories) >= MAX_PALETTE_COLORS) { onLimitReached(); closeAddColor(); return; }
    onCategoriesChange(prev => prev.map(cat => cat.id === addColorCatId
      ? { ...cat, colors: [...cat.colors, { id: genId("c"), hex: normalized }] }
      : cat));
    closeAddColor();
  }, [addColorCatId, addColorHex, categories, closeAddColor, onCategoriesChange, onLimitReached]);

  const addCurrentColor = useCallback((catId: string) => {
    if (countColors(categories) >= MAX_PALETTE_COLORS) { onLimitReached(); closeAddColor(); return; }
    const normalized = normalizeHex(currentColor);
    if (!normalized) return;
    onCategoriesChange(prev => prev.map(cat => cat.id === catId
      ? { ...cat, colors: [...cat.colors, { id: genId("c"), hex: normalized }] }
      : cat));
    closeAddColor();
  }, [categories, currentColor, closeAddColor, onCategoriesChange, onLimitReached]);

  const deleteColor = useCallback((catId: string, colorId: string) => {
    onCategoriesChange(prev => prev.map(cat => cat.id === catId
      ? { ...cat, colors: cat.colors.filter(c => c.id !== colorId) }
      : cat));
  }, [onCategoriesChange]);

  useEffect(() => {
    if (!addColorCatId) return;
    const handler = (e: MouseEvent) => {
      const popup = document.querySelector("[data-add-color-popup]");
      if (popup && !popup.contains(e.target as Node)) closeAddColor();
    };
    const timer = setTimeout(() => document.addEventListener("mousedown", handler), 0);
    return () => { clearTimeout(timer); document.removeEventListener("mousedown", handler); };
  }, [addColorCatId, closeAddColor]);

  // ── Panel header drag (window repositioning) ────────────────────────────────
  const handleHeaderPointerDown = useCallback((e: React.PointerEvent) => {
    if (locked) return;
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return;
    headerDragInfo.current = { startX: e.clientX, startY: e.clientY, originX: position.x, originY: position.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [locked, position]);

  const handleHeaderPointerMove = useCallback((e: React.PointerEvent) => {
    if (!headerDragInfo.current) return;
    const dx = e.clientX - headerDragInfo.current.startX;
    const dy = e.clientY - headerDragInfo.current.startY;
    const panel = panelRef.current;
    const width = panel?.offsetWidth ?? 288;
    const height = panel?.offsetHeight ?? 200;
    const maxX = Math.max(0, window.innerWidth - width);
    const maxY = Math.max(0, window.innerHeight - height);
    onPositionChange({
      x: Math.min(Math.max(0, headerDragInfo.current.originX + dx), maxX),
      y: Math.min(Math.max(0, headerDragInfo.current.originY + dy), maxY),
    });
  }, [onPositionChange]);

  const handleHeaderPointerUp = useCallback((e: React.PointerEvent) => {
    headerDragInfo.current = null;
    try { (e.target as HTMLElement).releasePointerCapture(e.pointerId); } catch {}
  }, []);

  // ── Color swatch pointer-drag (works on touch/iPad, no HTML5 drag API) ─────
  const moveColor = useCallback((destCatId: string, destIndex: number | null) => {
    const src = colorDragInfo.current;
    colorDragInfo.current = null;
    setDragOver(null);
    setGhostPos(null);
    if (!src) return;
    onCategoriesChange(prev => {
      let moved: NsPaletteCategory["colors"][number] | undefined;
      const withoutColor = prev.map(cat => {
        if (cat.id === src.catId) {
          const idx = cat.colors.findIndex(c => c.id === src.colorId);
          if (idx !== -1) { moved = cat.colors[idx]; return { ...cat, colors: cat.colors.filter(c => c.id !== src.colorId) }; }
        }
        return cat;
      });
      if (!moved) return prev;
      return withoutColor.map(cat => {
        if (cat.id !== destCatId) return cat;
        const newColors = [...cat.colors];
        const insertAt = destIndex === null ? newColors.length : Math.min(destIndex, newColors.length);
        newColors.splice(insertAt, 0, moved!);
        return { ...cat, colors: newColors };
      });
    });
  }, [onCategoriesChange]);

  // Find the drop target element from a coordinate, avoiding the ghost
  const findDropTarget = (x: number, y: number) => {
    // elementFromPoint correctly ignores pointer-events-none elements (the ghost)
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!el) return null;
    const swatch = el.closest('[data-drop-cat][data-drop-idx]') as HTMLElement | null;
    if (swatch) {
      return { catId: swatch.dataset.dropCat!, idx: parseInt(swatch.dataset.dropIdx!) };
    }
    const zone = el.closest('[data-drop-zone]') as HTMLElement | null;
    if (zone) return { catId: zone.dataset.dropZone!, idx: null };
    return null;
  };

  const handleSwatchPointerDown = useCallback((
    e: React.PointerEvent<HTMLButtonElement>,
    catId: string, colorId: string, hex: string
  ) => {
    // Only drag in edit mode and not in delete mode
    if (!editMode || deleteMode) return;
    // Ignore multi-touch secondary fingers
    if (colorDragInfo.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    colorDragInfo.current = { catId, colorId, hex, pointerId: e.pointerId };
    setGhostPos({ x: e.clientX, y: e.clientY, hex });
  }, [editMode, deleteMode]);

  const handleSwatchPointerMove = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (!colorDragInfo.current || colorDragInfo.current.pointerId !== e.pointerId) return;
    setGhostPos({ x: e.clientX, y: e.clientY, hex: colorDragInfo.current.hex });
    const target = findDropTarget(e.clientX, e.clientY);
    if (target && target.idx !== null) {
      setDragOver({ catId: target.catId, index: target.idx });
    } else if (target) {
      setDragOver({ catId: target.catId, index: -1 });
    } else {
      setDragOver(null);
    }
  }, []);

  const handleSwatchPointerUp = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (!colorDragInfo.current || colorDragInfo.current.pointerId !== e.pointerId) return;
    const target = findDropTarget(e.clientX, e.clientY);
    if (target) {
      moveColor(target.catId, target.idx !== null ? target.idx : null);
    } else {
      colorDragInfo.current = null;
      setDragOver(null);
      setGhostPos(null);
    }
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  }, [moveColor]);

  const handleSwatchPointerCancel = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    if (!colorDragInfo.current || colorDragInfo.current.pointerId !== e.pointerId) return;
    colorDragInfo.current = null;
    setDragOver(null);
    setGhostPos(null);
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  }, []);

  // ── Category helpers ────────────────────────────────────────────────────────
  const toggleCollapsed = useCallback((catId: string) => {
    onCategoriesChange(prev => prev.map(cat => cat.id === catId ? { ...cat, collapsed: !cat.collapsed } : cat));
  }, [onCategoriesChange]);

  const startRename = (cat: NsPaletteCategory) => { setRenamingId(cat.id); setRenameValue(cat.name); };

  const commitRename = () => {
    const name = renameValue.trim();
    if (renamingId && name) onCategoriesChange(prev => prev.map(cat => cat.id === renamingId ? { ...cat, name } : cat));
    setRenamingId(null); setRenameValue("");
  };

  const commitAddCategory = () => {
    const name = newCategoryName.trim();
    if (name) onCategoriesChange(prev => [...prev, { id: genId("cat"), name, colors: [] }]);
    setAddingCategory(false); setNewCategoryName("");
  };

  const confirmDeleteCategory = () => {
    if (deleteTargetId) onCategoriesChange(prev => prev.filter(cat => cat.id !== deleteTargetId));
    setDeleteTargetId(null);
  };

  const deleteTargetCat = categories.find(c => c.id === deleteTargetId);
  const isDragging = !!ghostPos;

  return (
    <>
      {/* Drag ghost — follows pointer, pointer-events-none so elementFromPoint ignores it */}
      {ghostPos && (
        <div
          className="fixed pointer-events-none rounded-sm border-2 border-white shadow-xl"
          style={{
            left: ghostPos.x - 12,
            top: ghostPos.y - 12,
            width: 24,
            height: 24,
            backgroundColor: ghostPos.hex,
            zIndex: 9999,
            opacity: 0.85,
          }}
        />
      )}

      <div
        ref={panelRef}
        data-testid="custom-palette-panel"
        className="fixed w-72 max-h-[70vh] bg-card border border-border shadow-2xl rounded-xl flex flex-col overflow-hidden"
        style={{ left: position.x, top: position.y, zIndex: 9 }}
      >
        {/* Header — drag handle for repositioning */}
        <div
          className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/40 cursor-grab active:cursor-grabbing select-none"
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
        >
          <div className="flex items-center gap-2">
            <button
              data-no-drag
              data-testid="button-palette-lock"
              className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-muted transition-colors"
              onClick={() => onLockedChange(!locked)}
              title={locked ? "Unlock window position" : "Lock window position"}
            >
              {locked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
            </button>
            <span className="text-sm font-semibold">Custom Palette</span>
          </div>
          <button
            data-no-drag
            data-testid="button-palette-close"
            className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-destructive/20 hover:text-destructive transition-colors"
            onClick={onClose}
            title="Close (keeps your palette)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Edit Mode row */}
        <div className="flex items-center justify-between px-3 py-2 border-b border-border">
          <span className="text-xs font-medium text-muted-foreground">Edit Mode</span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted-foreground">{totalColors}/{MAX_PALETTE_COLORS}</span>
            <Switch data-testid="switch-palette-edit-mode" checked={editMode} onCheckedChange={onEditModeChange} />
          </div>
        </div>

        {/* Delete Mode row — sub-toggle, only visible in Edit Mode */}
        {editMode && (
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-destructive/5">
            <span className="text-xs font-medium text-destructive/80">Delete Mode</span>
            <Switch
              data-testid="switch-palette-delete-mode"
              checked={deleteMode}
              onCheckedChange={setDeleteMode}
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-2">
          {categories.map(cat => {
            const isUnsorted = cat.id === UNSORTED_CATEGORY_ID;
            const collapsed = !!cat.collapsed;
            return (
              <div key={cat.id} className="rounded-lg border border-border/60">
                <div className="flex items-center justify-between px-2 py-1.5 gap-1">
                  <button
                    className="flex items-center gap-1 flex-1 min-w-0 text-left"
                    onClick={() => toggleCollapsed(cat.id)}
                    data-testid={`button-toggle-category-${cat.id}`}
                  >
                    {collapsed ? <ChevronRight className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                    {renamingId === cat.id ? (
                      <Input
                        autoFocus
                        data-no-drag
                        value={renameValue}
                        onClick={e => e.stopPropagation()}
                        onChange={e => setRenameValue(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setRenamingId(null); }}
                        onBlur={commitRename}
                        className="h-6 text-xs px-1"
                      />
                    ) : (
                      <span className="text-xs font-medium truncate">{cat.name}</span>
                    )}
                  </button>
                  {editMode && !isUnsorted && renamingId !== cat.id && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        className="w-5 h-5 flex items-center justify-center rounded hover:bg-muted"
                        onClick={e => { e.stopPropagation(); startRename(cat); }}
                        title="Rename category"
                        data-testid={`button-rename-category-${cat.id}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        className="w-5 h-5 flex items-center justify-center rounded hover:bg-destructive/20 hover:text-destructive"
                        onClick={e => { e.stopPropagation(); setDeleteTargetId(cat.id); }}
                        title="Delete category"
                        data-testid={`button-delete-category-${cat.id}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
                {!collapsed && (
                  <div
                    className="flex flex-wrap gap-1.5 p-2 pt-0 min-h-[32px]"
                    // data-drop-zone used by pointer-drag hit testing
                    data-drop-zone={cat.id}
                  >
                    {cat.colors.map((c, idx) => (
                      <div key={c.id} className="relative shrink-0 mt-1.5 mr-1.5">
                        <button
                          data-testid={`swatch-${c.id}`}
                          // data attributes for pointer-drag hit testing
                          data-drop-cat={cat.id}
                          data-drop-idx={idx}
                          className={cn(
                            "w-6 h-6 rounded-sm border border-border/60 transition-all",
                            !editMode && "hover:ring-2 hover:ring-primary/50",
                            editMode && !deleteMode && "cursor-grab active:cursor-grabbing",
                            isDragging && dragOver?.catId === cat.id && dragOver.index === idx && "ring-2 ring-primary scale-110",
                          )}
                          style={{
                            backgroundColor: c.hex,
                            // Prevent iOS from treating the touch as text selection or scroll
                            touchAction: editMode && !deleteMode ? "none" : "auto",
                          }}
                          title={c.hex}
                          onClick={() => { if (!editMode) onSelectColor(c.hex); }}
                          // Pointer events replace HTML5 drag API for cross-platform compat
                          onPointerDown={e => handleSwatchPointerDown(e, cat.id, c.id, c.hex)}
                          onPointerMove={handleSwatchPointerMove}
                          onPointerUp={handleSwatchPointerUp}
                          onPointerCancel={handleSwatchPointerCancel}
                        />
                        {/* Delete X — only in edit+delete mode */}
                        {editMode && deleteMode && (
                          <button
                            className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-destructive text-white flex items-center justify-center shadow-md hover:bg-red-600 transition-colors"
                            onClick={e => { e.stopPropagation(); deleteColor(cat.id, c.id); }}
                            title="Delete color"
                            data-testid={`button-delete-color-${c.id}`}
                          >
                            <Trash2 className="w-2 h-2" />
                          </button>
                        )}
                      </div>
                    ))}

                    {/* Add color button */}
                    <div className="relative shrink-0 mt-1.5">
                      {totalColors < MAX_PALETTE_COLORS ? (
                        <button
                          className="w-6 h-6 rounded-sm border border-dashed border-border flex items-center justify-center text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                          onClick={() => openAddColor(cat.id)}
                          title="Add a color"
                          data-testid={`button-add-color-${cat.id}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          className="w-6 h-6 rounded-sm border border-dashed border-border/40 flex items-center justify-center text-muted-foreground/40 cursor-not-allowed"
                          onClick={onLimitReached}
                          title="Palette is full (100 max)"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {addColorCatId === cat.id && (
                        <div
                          data-add-color-popup
                          data-no-drag
                          className="absolute z-10 top-7 left-0 w-52 bg-popover border border-border rounded-lg shadow-xl p-2 space-y-1.5"
                        >
                          {/* Hex input + Add button on same row */}
                          <div className="flex items-center gap-1.5">
                            <div
                              className="w-6 h-6 rounded-sm border border-border shrink-0"
                              style={{ backgroundColor: normalizeHex(addColorHex) ?? "#ffffff" }}
                            />
                            <Input
                              autoFocus
                              value={addColorHex}
                              onChange={e => setAddColorHex(e.target.value)}
                              onKeyDown={e => { if (e.key === "Enter") commitAddColor(); if (e.key === "Escape") closeAddColor(); }}
                              placeholder="#000000"
                              className="h-7 text-xs font-mono flex-1 min-w-0"
                              data-testid="input-add-color-hex"
                            />
                            <Button
                              size="sm"
                              className="h-7 px-2 text-xs shrink-0"
                              disabled={!normalizeHex(addColorHex)}
                              onClick={commitAddColor}
                              data-testid="button-confirm-add-color"
                            >
                              Add
                            </Button>
                          </div>
                          {/* Use Current Color — adds immediately */}
                          <div className="flex gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-1 h-7 text-xs gap-1.5"
                              onClick={() => addCurrentColor(cat.id)}
                              data-testid="button-use-current-color"
                            >
                              <div
                                className="w-3 h-3 rounded-sm border border-border/60 shrink-0"
                                style={{ backgroundColor: currentColor }}
                              />
                              Use Current Color
                            </Button>
                            <Button variant="ghost" size="sm" className="h-7 text-xs px-2 shrink-0" onClick={closeAddColor}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {editMode && (
            addingCategory ? (
              <div className="flex items-center gap-1 p-1">
                <Input
                  autoFocus
                  value={newCategoryName}
                  onChange={e => setNewCategoryName(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") commitAddCategory(); if (e.key === "Escape") { setAddingCategory(false); setNewCategoryName(""); } }}
                  placeholder="Category name"
                  className="h-7 text-xs"
                  data-testid="input-new-category-name"
                />
                <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-muted shrink-0" onClick={commitAddCategory} title="Confirm">
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button className="w-6 h-6 flex items-center justify-center rounded hover:bg-muted shrink-0" onClick={() => { setAddingCategory(false); setNewCategoryName(""); }} title="Cancel">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="w-full h-7 text-xs justify-start gap-1"
                onClick={() => setAddingCategory(true)}
                data-testid="button-new-category"
              >
                <Plus className="w-3.5 h-3.5" /> New Category
              </Button>
            )
          )}
        </div>
      </div>

      <AlertDialog open={!!deleteTargetId} onOpenChange={open => { if (!open) setDeleteTargetId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleteTargetCat?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this category and all {deleteTargetCat?.colors.length ?? 0} color{deleteTargetCat?.colors.length === 1 ? "" : "s"} inside it. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteCategory}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
