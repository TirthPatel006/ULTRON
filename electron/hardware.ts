import os from 'node:os';

export type HardwareMode = 'auto' | 'battery_saver' | 'balanced' | 'high_performance' | 'cpu_only';

export type HardwareConfig = {
  mode: HardwareMode;
  hardwareAcceleration: boolean;
  autoAdjust: boolean;
};

export const defaultHardwareConfig: HardwareConfig = {
  mode: 'auto',
  hardwareAcceleration: true,
  autoAdjust: true
};

export type HardwareProfile = {
  mode: HardwareMode;
  targetFps: number;
  particleDensity: number;
  glowIntensity: number;
  animationQuality: 'low' | 'medium' | 'high';
};

export type HardwareDiagnosticsSnapshot = {
  cpuModel: string;
  cpuCores: number;
  ramTotalGb: number;
  ramFreeGb: number;
  processRssMb: number;
  onBattery: boolean;
  gpuDevices: string[];
  hasDedicatedGpu: boolean;
  hardwareAccelerationEnabled: boolean;
  graphicsBackend: string;
  gpuFeatureStatus: Record<string, string>;
  activeRenderer: '2d' | '3d';
  currentFps: number;
  performanceMode: HardwareMode;
  restartRequiredForAccel: boolean;
};

const DEDICATED_GPU_RE = /(nvidia|geforce|quadro|rtx|gtx|t600|radeon\s+rx|radeon\s+pro|arc\s+a\d+)/i;

export function detectDedicatedGpu(gpuDevices: string[]): boolean {
  return gpuDevices.some(name => DEDICATED_GPU_RE.test(name));
}

export function resolveHardwareProfile(params: {
  mode: HardwareMode;
  onBattery: boolean;
  hasDedicatedGpu: boolean;
  cpuCores: number;
  ramTotalGb: number;
}): HardwareProfile {
  const effectiveMode = params.mode === 'auto'
    ? (params.onBattery
      ? 'battery_saver'
      : (params.hasDedicatedGpu || (params.cpuCores >= 8 && params.ramTotalGb >= 12))
        ? 'high_performance'
        : 'balanced')
    : params.mode;

  switch (effectiveMode) {
    case 'battery_saver':
      return { mode: params.mode, targetFps: 24, particleDensity: 0.55, glowIntensity: 0.4, animationQuality: 'low' };
    case 'cpu_only':
      return { mode: params.mode, targetFps: 24, particleDensity: 0.5, glowIntensity: 0.25, animationQuality: 'low' };
    case 'balanced':
      return { mode: params.mode, targetFps: 30, particleDensity: 0.85, glowIntensity: 0.75, animationQuality: 'medium' };
    case 'high_performance':
    default:
      return { mode: params.mode, targetFps: 60, particleDensity: 1.0, glowIntensity: 1.0, animationQuality: 'high' };
  }
}

export function extractGpuDeviceNames(gpuInfo: unknown): string[] {
  if (!gpuInfo || typeof gpuInfo !== 'object') return [];
  const raw = (gpuInfo as { gpuDevice?: Array<{ vendorId?: number; deviceId?: number; driverVendor?: string; description?: string; deviceString?: string }> }).gpuDevice;
  if (!Array.isArray(raw)) return [];
  const names: string[] = [];
  for (const dev of raw) {
    const label = dev.description || dev.deviceString || dev.driverVendor || (dev.vendorId ? `PCI 0x${dev.vendorId.toString(16)}:0x${(dev.deviceId ?? 0).toString(16)}` : '');
    if (label && !names.includes(label)) names.push(label);
  }
  return names;
}

export function collectSystemHardwareSummary(): { cpuModel: string; cpuCores: number; ramTotalGb: number; ramFreeGb: number; processRssMb: number } {
  const cpus = os.cpus();
  return {
    cpuModel: cpus[0]?.model?.trim() || os.arch(),
    cpuCores: cpus.length || 1,
    ramTotalGb: Math.round((os.totalmem() / (1024 ** 3)) * 10) / 10,
    ramFreeGb: Math.round((os.freemem() / (1024 ** 3)) * 10) / 10,
    processRssMb: Math.round(process.memoryUsage().rss / (1024 ** 2))
  };
}
