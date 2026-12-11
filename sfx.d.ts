export type SoundCategory =
  | 'startup'
  | 'shutdown'
  | 'materialization'
  | 'listening'
  | 'tools'
  | 'notifications'
  | 'interface'
  | 'errors';

export type SoundSettings = {
  enabled: boolean;
  muted: boolean;
  quietMode: boolean;
  volume: number;
  categories: Record<SoundCategory, boolean>;
};

export const DEFAULT_SOUND_SETTINGS: SoundSettings;
export const SOUND_CATEGORIES: Record<string, SoundCategory>;
export const SOUND_RECIPES: Record<string, (rig: unknown, t: number) => void>;

export function normalizeSoundSettings(raw: unknown): SoundSettings;
export function shouldPlaySound(
  name: string,
  settings: SoundSettings,
  lastPlayedMap: Map<string, number>,
  nowMs?: number,
  force?: boolean
): boolean;

export function createSoundEngine(initialSettings?: unknown): {
  names: string[];
  getSettings(): SoundSettings;
  configure(next: unknown): SoundSettings;
  unlock(): void;
  play(name: string, options?: { force?: boolean }): boolean;
  dispose(): void;
};
