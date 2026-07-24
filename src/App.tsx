import { useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import SetupPage from "@/pages/setup";
import DrawPage from "@/pages/draw";

export interface CanvasConfig {
  width: number;
  height: number;
  background: string;
}

export interface NsLayerData {
  id: string;
  name: string;
  visible: boolean;
  blendMode: string;
  alphaLock: boolean;
  clippingMask: boolean;
  opacity: number;
  imageData: string;
}

export interface NsPaletteColor {
  id: string;
  hex: string;
}

export interface NsPaletteCategory {
  id: string;
  name: string;
  colors: NsPaletteColor[];
  collapsed?: boolean;
}

export interface NsCustomPalette {
  categories: NsPaletteCategory[];
  open: boolean;
  locked: boolean;
  x: number;
  y: number;
}

export interface NsSavedState {
  version: number;
  config: CanvasConfig;
  layers: NsLayerData[];
  activeLayerId: string;
  customPalette?: NsCustomPalette;
}

function App() {
  const [config, setConfig] = useState<CanvasConfig | null>(null);
  const [savedState, setSavedState] = useState<NsSavedState | null>(null);

  const handleStart = (cfg: CanvasConfig) => {
    setSavedState(null);
    setConfig(cfg);
  };

  const handleOpenNs = (state: NsSavedState) => {
    setSavedState(state);
    setConfig(state.config);
  };

  return (
    <TooltipProvider delayDuration={300}>
      {config === null ? (
        <SetupPage onStart={handleStart} onOpenNs={handleOpenNs} />
      ) : (
        <DrawPage
          config={config}
          savedState={savedState}
          onNewCanvas={() => { setConfig(null); setSavedState(null); }}
        />
      )}
    </TooltipProvider>
  );
}

export default App;
