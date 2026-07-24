import { 
  Pen, 
  Eraser, 
  Square, 
  Circle, 
  Minus, 
  PaintBucket, 
  Undo2, 
  Redo2, 
  Trash2, 
  Download 
} from "lucide-react";
import { CanvasState, ToolType } from "../hooks/use-canvas";
import { Button } from "./ui/button";
import { Slider } from "./ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { Separator } from "./ui/separator";

interface ToolbarProps {
  state: CanvasState;
  updateState: (updates: Partial<CanvasState>) => void;
  undo: () => void;
  redo: () => void;
  clear: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onExport: () => void;
}

const PRESET_COLORS = [
  "#ffffff", "#000000", "#a1a1aa", "#ef4444", 
  "#f97316", "#eab308", "#22c55e", "#0ea5e9", 
  "#06b6d4", "#3b82f6", "#6366f1", "#a855f7", 
  "#ec4899", "#f43f5e"
];

export function Toolbar({
  state,
  updateState,
  undo,
  redo,
  clear,
  canUndo,
  canRedo,
  onExport
}: ToolbarProps) {
  const ToolButton = ({ tool, icon: Icon, tooltip }: { tool: ToolType, icon: any, tooltip: string }) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={state.tool === tool ? "default" : "ghost"}
          size="icon"
          onClick={() => updateState({ tool })}
          className={`w-10 h-10 transition-all duration-200 ${state.tool === tool ? "shadow-md" : "hover:bg-accent"}`}
        >
          <Icon className="w-5 h-5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="right" className="bg-popover text-popover-foreground border-border">{tooltip}</TooltipContent>
    </Tooltip>
  );

  return (
    <div className="absolute left-6 top-1/2 -translate-y-1/2 flex flex-col gap-4 bg-card/95 backdrop-blur-xl border border-border p-3 rounded-2xl shadow-2xl z-10 w-16 items-center">
      <div className="flex flex-col gap-1 w-full items-center">
        <ToolButton tool="pen" icon={Pen} tooltip="Pen" />
        <ToolButton tool="eraser" icon={Eraser} tooltip="Eraser" />
        <ToolButton tool="fill" icon={PaintBucket} tooltip="Fill" />
      </div>

      <Separator className="bg-border/50 w-8" />

      <div className="flex flex-col gap-1 w-full items-center">
        <ToolButton tool="rectangle" icon={Square} tooltip="Rectangle" />
        <ToolButton tool="circle" icon={Circle} tooltip="Circle" />
        <ToolButton tool="line" icon={Minus} tooltip="Line" />
      </div>

      <Separator className="bg-border/50 w-8" />

      {/* Color Picker area */}
      <div className="flex flex-col gap-2 items-center w-full">
        <div 
          className="w-8 h-8 rounded-full border-2 border-border shadow-sm overflow-hidden flex items-center justify-center cursor-pointer relative"
          style={{ backgroundColor: state.color }}
        >
          <input 
            type="color" 
            value={state.color}
            onChange={(e) => updateState({ color: e.target.value })}
            className="absolute inset-0 w-[200%] h-[200%] -translate-x-1/4 -translate-y-1/4 cursor-pointer opacity-0"
          />
        </div>
        
        {/* Preset colors miniature palette */}
        <div className="grid grid-cols-2 gap-1 mt-1">
          {PRESET_COLORS.slice(0, 6).map(color => (
            <button
              key={color}
              className={`w-3 h-3 rounded-full border ${state.color === color ? 'border-primary ring-1 ring-primary' : 'border-border/50'}`}
              style={{ backgroundColor: color }}
              onClick={() => updateState({ color })}
            />
          ))}
        </div>
      </div>

      <Separator className="bg-border/50 w-8" />

      {/* Brush size slider */}
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="h-24 py-2 w-full flex justify-center">
            <Slider
              orientation="vertical"
              min={1}
              max={50}
              step={1}
              value={[state.brushSize]}
              onValueChange={(val) => updateState({ brushSize: val[0] })}
              className="h-full"
            />
          </div>
        </TooltipTrigger>
        <TooltipContent side="right">Size: {state.brushSize}px</TooltipContent>
      </Tooltip>

      <Separator className="bg-border/50 w-8" />

      <div className="flex flex-col gap-1 w-full items-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} className="w-10 h-10">
              <Undo2 className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Undo</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} className="w-10 h-10">
              <Redo2 className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Redo</TooltipContent>
        </Tooltip>
      </div>

      <Separator className="bg-border/50 w-8" />

      <div className="flex flex-col gap-1 w-full items-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={onExport} className="w-10 h-10 text-muted-foreground hover:text-foreground">
              <Download className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Export PNG</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" onClick={clear} className="w-10 h-10 text-destructive hover:bg-destructive/10">
              <Trash2 className="w-5 h-5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right" className="bg-destructive text-destructive-foreground">Clear Canvas</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
