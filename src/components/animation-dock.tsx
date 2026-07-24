import { useRef } from "react";
import { Plus, Trash2, Copy, Play, Pause, Music, X, Eye, EyeOff } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export interface AnimFrame {
  id: string;
  snapshots: Record<string, ImageData>;
}

export interface AnimationDockProps {
  frames: AnimFrame[];
  currentIdx: number;
  fps: number;
  playing: boolean;
  music: { name: string; objectUrl: string } | null;
  musicOffset: number;
  thumbnails: Record<string, string>;
  onionSkinEnabled: boolean;
  onionSkinOpacity: number;
  onSelectFrame: (idx: number) => void;
  onAddFrame: () => void;
  onDeleteFrame: (idx: number) => void;
  onDuplicateFrame: (idx: number) => void;
  onTogglePlay: () => void;
  onSetFps: (fps: number) => void;
  onSetMusic: (m: { name: string; objectUrl: string } | null) => void;
  onSetMusicOffset: (offset: number) => void;
  onSetOnionSkin: (enabled: boolean, opacity: number) => void;
}

export function AnimationDock({
  frames, currentIdx, fps, playing, music, musicOffset, thumbnails,
  onionSkinEnabled, onionSkinOpacity,
  onSelectFrame, onAddFrame, onDeleteFrame, onDuplicateFrame,
  onTogglePlay, onSetFps, onSetMusic, onSetMusicOffset, onSetOnionSkin,
}: AnimationDockProps) {
  const musicInputRef = useRef<HTMLInputElement>(null);

  const handleMusicImport = (file: File) => {
    if (!file.type.startsWith('audio/') || file.type.includes('mp4') || file.type.includes('video')) {
      alert('Please select an audio file (MP3, WAV, AAC, FLAC, etc.).');
      return;
    }
    if (music?.objectUrl) URL.revokeObjectURL(music.objectUrl);
    const objectUrl = URL.createObjectURL(file);
    onSetMusic({ name: file.name, objectUrl });
  };

  const totalDurationSec = (frames.length / Math.max(1, fps)).toFixed(1);

  return (
    <div className="bg-card border-t border-border flex items-stretch gap-0 shrink-0 z-20 shadow-[0_-2px_12px_rgba(0,0,0,0.3)]" style={{ height: 96 }}>

      {/* ── Frame scroll list ── */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto flex-1 min-w-0 py-2 pl-3 pr-1"
        style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,0.15) transparent' }}
      >
        {frames.map((frame, idx) => {
          const thumb = thumbnails[frame.id];
          const isActive = idx === currentIdx;
          return (
            <div
              key={frame.id}
              onClick={() => onSelectFrame(idx)}
              className={cn(
                "relative shrink-0 w-[60px] h-[60px] rounded-lg border-2 cursor-pointer transition-all overflow-hidden",
                isActive
                  ? "border-primary ring-2 ring-primary/30 shadow-lg"
                  : "border-border/40 hover:border-border"
              )}
            >
              <div className="absolute inset-0"
                style={{ background: "repeating-conic-gradient(#3a3a3a 0% 25%,#2a2a2a 0% 50%) 0 0 / 8px 8px" }} />
              {thumb && (
                <img src={thumb} alt={`Frame ${idx + 1}`}
                  className="absolute inset-0 w-full h-full object-contain" />
              )}
              <div className={cn(
                "absolute bottom-0 left-0 right-0 py-[2px] flex items-center justify-center",
                isActive ? "bg-primary/80" : "bg-black/60"
              )}>
                <span className="text-[8px] font-bold text-white tabular-nums">{idx + 1}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="w-px self-stretch bg-border/50 my-2 shrink-0" />

      {/* ── Frame actions ── */}
      <div className="flex flex-col justify-center gap-0.5 px-2 shrink-0">
        <button onClick={onAddFrame} title="Add frame"
          className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] rounded-md hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors">
          <Plus className="w-3 h-3" /> Add
        </button>
        <button onClick={() => onDuplicateFrame(currentIdx)} title="Duplicate frame"
          className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] rounded-md hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors">
          <Copy className="w-3 h-3" /> Dup.
        </button>
        <button onClick={() => onDeleteFrame(currentIdx)} disabled={frames.length <= 1} title="Delete frame"
          className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] rounded-md hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors disabled:opacity-25 disabled:cursor-not-allowed">
          <Trash2 className="w-3 h-3" /> Del.
        </button>
      </div>

      <div className="w-px self-stretch bg-border/50 my-2 shrink-0" />

      {/* ── Play / Pause ── */}
      <div className="flex flex-col items-center justify-center gap-1 px-3 shrink-0">
        <button onClick={onTogglePlay}
          className={cn(
            "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all",
            playing
              ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/30"
              : "border-border bg-muted/20 hover:bg-muted/40 text-foreground"
          )}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
        <span className="text-[8px] text-muted-foreground/70 tabular-nums">
          {playing ? 'PLAYING' : `${frames.length}f · ${totalDurationSec}s`}
        </span>
      </div>

      <div className="w-px self-stretch bg-border/50 my-2 shrink-0" />

      {/* ── FPS ── */}
      <div className="flex flex-col justify-center gap-1.5 px-3 shrink-0 w-28">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">FPS</span>
          <span className="text-[11px] font-mono font-semibold text-foreground">{fps}</span>
        </div>
        <Slider min={1} max={60} step={1} value={[fps]} onValueChange={([v]) => onSetFps(v)}
          trackClassName="bg-muted/40" rangeClassName="bg-primary/70" />
        <div className="flex justify-between">
          <span className="text-[8px] text-muted-foreground/50">1</span>
          <span className="text-[8px] text-muted-foreground/50">60</span>
        </div>
      </div>

      <div className="w-px self-stretch bg-border/50 my-2 shrink-0" />

      {/* ── Onion skin ── */}
      <div className="flex flex-col justify-center gap-1.5 px-3 shrink-0 w-32">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">Onion</span>
          <button
            onClick={() => onSetOnionSkin(!onionSkinEnabled, onionSkinOpacity)}
            className={cn(
              "text-[8px] px-1.5 py-0.5 rounded border transition-colors flex items-center gap-1",
              onionSkinEnabled
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            {onionSkinEnabled ? <Eye className="w-2.5 h-2.5" /> : <EyeOff className="w-2.5 h-2.5" />}
            {onionSkinEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
        <Slider min={5} max={80} step={5} value={[onionSkinOpacity]}
          onValueChange={([v]) => onSetOnionSkin(onionSkinEnabled, v)}
          trackClassName="bg-muted/40" rangeClassName="bg-blue-500/60"
          disabled={!onionSkinEnabled}
        />
        <div className="flex justify-between">
          <span className="text-[8px] text-muted-foreground/50">5%</span>
          <span className="text-[8px] text-muted-foreground/50 tabular-nums">{onionSkinOpacity}%</span>
        </div>
      </div>

      <div className="w-px self-stretch bg-border/50 my-2 shrink-0" />

      {/* ── Music ── */}
      <div className="flex flex-col justify-center gap-1.5 px-3 shrink-0">
        <input ref={musicInputRef} type="file" accept=".mp3,.wav,.ogg,.aac,.flac,.m4a,audio/mpeg,audio/wav,audio/ogg,audio/aac,audio/flac" className="hidden"
          onChange={(e) => { const file = e.target.files?.[0]; if (file) handleMusicImport(file); e.target.value = ''; }} />

        {music ? (
          <div className="flex flex-col gap-1 w-36">
            <div className="flex items-center gap-1.5">
              <Music className="w-3 h-3 text-green-400 shrink-0" />
              <span className="text-[9px] text-green-400 font-medium flex-1 truncate">{music.name}</span>
              <button onClick={() => onSetMusic(null)} className="text-muted-foreground hover:text-red-400 transition-colors shrink-0">
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[8px] text-muted-foreground shrink-0">Start</span>
              <Slider min={0} max={60} step={0.5} value={[musicOffset]}
                onValueChange={([v]) => onSetMusicOffset(v)}
                trackClassName="bg-muted/40" rangeClassName="bg-green-500/60" />
              <span className="text-[8px] text-muted-foreground/70 tabular-nums shrink-0">{musicOffset.toFixed(1)}s</span>
            </div>
          </div>
        ) : (
          <button onClick={() => musicInputRef.current?.click()}
            className="flex flex-col items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-border/40 hover:border-primary/50 hover:bg-primary/5 transition-all">
            <Music className="w-4 h-4 text-muted-foreground" />
            <span className="text-[9px] text-muted-foreground">Import Music</span>
          </button>
        )}
      </div>

    </div>
  );
}
