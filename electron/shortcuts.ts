import { z } from 'zod';

export const shortcutActions = ['voice', 'input', 'summon', 'screen', 'region', 'companion', 'cancel'] as const;
export type ShortcutAction = typeof shortcutActions[number];
export type ShortcutConfig = Record<ShortcutAction, string>;

export const defaultShortcuts: ShortcutConfig = {
  voice: 'CommandOrControl+Alt+Space',
  input: 'CommandOrControl+Shift+Space',
  summon: 'CommandOrControl+Alt+U',
  companion: 'CommandOrControl+Shift+U',
  screen: 'CommandOrControl+Shift+S',
  region: 'CommandOrControl+Shift+A',
  cancel: 'CommandOrControl+Alt+Escape'
};

const accelerator = z.string().regex(/^(?:CommandOrControl|Control|Alt|Shift|Super)(?:\+(?:Control|Alt|Shift|Super))*\+(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Escape|Space)$/i).max(80);
export const shortcutConfigSchema = z.object({
  voice: accelerator,
  input: accelerator,
  summon: accelerator.optional(),
  screen: accelerator,
  region: accelerator.optional(),
  companion: accelerator,
  cancel: accelerator
}).strict();

export interface ShortcutBackend {
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
}

/** Registers owned accelerators and reports conflicts without changing other apps' shortcuts. */
export class ShortcutManager {
  private active: Partial<ShortcutConfig> = {};
  constructor(private readonly backend: ShortcutBackend, private readonly actions: Record<ShortcutAction, () => void>) {}

  configure(value: unknown): Partial<Record<ShortcutAction, string>> {
    const parsed = shortcutConfigSchema.parse(value);
    const config: ShortcutConfig = {
      ...defaultShortcuts,
      ...parsed,
      summon: parsed.summon ?? defaultShortcuts.summon,
      region: parsed.region ?? defaultShortcuts.region
    };
    for (const accelerator of Object.values(this.active)) this.backend.unregister(accelerator);
    this.active = {};
    const errors: Partial<Record<ShortcutAction, string>> = {};
    const seen = new Set<string>();
    for (const action of shortcutActions) {
      const key = config[action].toLowerCase();
      if (seen.has(key)) { errors[action] = 'Shortcut duplicates another ULTRON action.'; continue; }
      seen.add(key);
      if (!this.backend.register(config[action], this.actions[action])) { errors[action] = 'Shortcut is unavailable or already in use.'; continue; }
      this.active[action] = config[action];
    }
    return errors;
  }

  dispose(): void {
    for (const accelerator of Object.values(this.active)) this.backend.unregister(accelerator);
    this.active = {};
  }
}
