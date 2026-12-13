export declare function createClassicOrbRenderer(): {
  renderFrame(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    params: {
      appearance: Record<string, unknown>;
      st: string;
      t: number;
      dt: number;
      spin: number;
      pointerX?: number;
      pointerY?: number;
      smoothMic: number;
      bands: { rms: number; peak: number; low: number; mid: number; high: number };
      blinkOpen: number;
      phase: string;
      phaseProgress: number;
      successPulse: number;
      interruptPulse: number;
      reduced: boolean;
    }
  ): void;
};

export declare function createPixel2DRenderer(): {
  renderFrame(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    params: {
      appearance: Record<string, unknown>;
      st: string;
      t: number;
      dt: number;
      spin: number;
      pointerX?: number;
      pointerY?: number;
      smoothMic: number;
      bands: { rms: number; peak: number; low: number; mid: number; high: number };
      blinkOpen: number;
      phase: string;
      phaseProgress: number;
      successPulse: number;
      interruptPulse: number;
      reduced: boolean;
    }
  ): void;
};

export declare function drawChamferedBeamBorderCanvas(
  canvas: HTMLCanvasElement,
  options?: {
    enabled?: boolean;
    beamColor?: string;
    accentColor?: string;
    rotationSeconds?: number;
    beamLengthRatio?: number;
    thickness?: number;
    glowIntensity?: number;
    borderOpacity?: number;
    showDots?: boolean;
    phase?: number;
    reducedMotion?: boolean;
  }
): void;
