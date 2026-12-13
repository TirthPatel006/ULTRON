import { describe, expect, it } from 'vitest';
import {
  detectDedicatedGpu,
  extractGpuDeviceNames,
  resolveHardwareProfile
} from './hardware.js';

describe('Adaptive CPU/GPU hardware detection & profiles', () => {
  it('identifies dedicated GPUs from device descriptions', () => {
    expect(detectDedicatedGpu(['Intel(R) UHD Graphics', 'NVIDIA T600 Laptop GPU'])).toBe(true);
    expect(detectDedicatedGpu(['Microsoft Basic Render Driver'])).toBe(false);
  });

  it('resolves Battery Saver, Balanced, High Performance, CPU Only, and Auto profiles', () => {
    expect(resolveHardwareProfile({ mode: 'battery_saver', onBattery: false, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(24);
    expect(resolveHardwareProfile({ mode: 'balanced', onBattery: false, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(30);
    expect(resolveHardwareProfile({ mode: 'high_performance', onBattery: false, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(60);
    expect(resolveHardwareProfile({ mode: 'cpu_only', onBattery: false, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(24);

    // Auto drops to 24 FPS on battery, 60 FPS on AC with dedicated GPU
    expect(resolveHardwareProfile({ mode: 'auto', onBattery: true, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(24);
    expect(resolveHardwareProfile({ mode: 'auto', onBattery: false, hasDedicatedGpu: true, cpuCores: 16, ramTotalGb: 16 }).targetFps).toBe(60);
  });

  it('extracts GPU device names safely', () => {
    expect(extractGpuDeviceNames({ gpuDevice: [{ description: 'NVIDIA T600' }, { vendorId: 0x8086, deviceId: 0x46a6 }] })).toEqual([
      'NVIDIA T600',
      'PCI 0x8086:0x46a6'
    ]);
  });
});
