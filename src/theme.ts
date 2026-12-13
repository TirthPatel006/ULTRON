export type ThemePresetId =
  | 'crimson'
  | 'ice_blue'
  | 'electric_blue'
  | 'purple'
  | 'emerald'
  | 'gold'
  | 'white'
  | 'custom';

export const GLOBAL_THEMES: Record<Exclude<ThemePresetId, 'custom'>, {
  label: string;
  primary: string;
  secondary: string;
  highlight: string;
  shadow: string;
  eye: string;
}> = {
  crimson: { label: 'Crimson', primary: '#FF334F', secondary: '#8DEBFF', highlight: '#FF8997', shadow: '#7A1028', eye: '#FF334F' },
  ice_blue: { label: 'Ice Blue', primary: '#8DEBFF', secondary: '#FFF0F2', highlight: '#D8F8FF', shadow: '#1B5E73', eye: '#D8F8FF' },
  electric_blue: { label: 'Electric Blue', primary: '#266CED', secondary: '#8DEBFF', highlight: '#9BC0FF', shadow: '#122E7A', eye: '#8DEBFF' },
  purple: { label: 'Purple', primary: '#A855F7', secondary: '#8DEBFF', highlight: '#D8B4FE', shadow: '#4C1D95', eye: '#E9D5FF' },
  emerald: { label: 'Emerald', primary: '#22C55E', secondary: '#8DEBFF', highlight: '#86EFAC', shadow: '#14532D', eye: '#86EFAC' },
  gold: { label: 'Gold', primary: '#F59E0B', secondary: '#FFF0F2', highlight: '#FDE68A', shadow: '#78350F', eye: '#FEF3C7' },
  white: { label: 'White', primary: '#FFFFFF', secondary: '#8DEBFF', highlight: '#FFFFFF', shadow: '#525252', eye: '#FFFFFF' }
};

function parseHex(hex: string, fallback: [number, number, number] = [255, 51, 79]): [number, number, number] {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16)
  ];
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function computeThemeTokens(primaryHex: string, secondaryHex = '#8DEBFF', eyeHex?: string): Record<string, string> {
  const [r, g, b] = parseHex(primaryHex);
  const accent = toHex(r, g, b);
  const highlight = toHex(r * 0.55 + 115, g * 0.55 + 115, b * 0.55 + 115);
  const lo = toHex(r * 0.82, g * 0.82, b * 0.82);

  // Tinted dark futuristic surfaces derived from accent hue (subtle 4-8% tint)
  const bg = toHex(8 + r * 0.03, 7 + g * 0.025, 10 + b * 0.03);
  const panel = toHex(14 + r * 0.05, 12 + g * 0.04, 16 + b * 0.05);
  const surface = toHex(18 + r * 0.06, 15 + g * 0.05, 21 + b * 0.06);
  const selectedFill = `rgba(${r}, ${g}, ${b}, 0.18)`;
  const hoverFill = `rgba(${r}, ${g}, ${b}, 0.11)`;

  // WCAG luminance check so primary button text stays legible on bright/dark accents (including Gold #F59E0B)
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const accentInk = luminance > 0.42 ? '#100609' : '#FFF8FA';

  const ink = '#F5F2F4';
  const ink2 = toHex(185 + r * 0.12, 180 + g * 0.12, 190 + b * 0.12);
  const ink3 = toHex(135 + r * 0.14, 130 + g * 0.14, 142 + b * 0.14);
  const selectedText = luminance > 0.5 ? '#FFFFFF' : highlight;

  return {
    '--bg': bg,
    '--background': bg,
    '--panel': panel,
    '--surface': surface,
    '--ink': ink,
    '--text-primary': ink,
    '--ink-2': ink2,
    '--text-secondary': ink2,
    '--ink-3': ink3,
    '--text-muted': ink3,
    '--accent': accent,
    '--accent-rgb': `${r}, ${g}, ${b}`,
    '--accent-hi': highlight,
    '--accent-highlight': highlight,
    '--accent-lo': lo,
    '--accent-muted': `rgba(${r}, ${g}, ${b}, 0.65)`,
    '--accent-glow': `rgba(${r}, ${g}, ${b}, 0.42)`,
    '--accent-border': `rgba(${r}, ${g}, ${b}, 0.55)`,
    '--accent-ink': accentInk,
    '--line': `rgba(${r}, ${g}, ${b}, 0.26)`,
    '--line-hi': `rgba(${r}, ${g}, ${b}, 0.52)`,
    '--line-hot': `rgba(${r}, ${g}, ${b}, 0.86)`,
    '--selected-fill': selectedFill,
    '--selected-text': selectedText,
    '--hover-fill': hoverFill,
    '--focus-ring': accent,
    '--secondary-accent': secondaryHex,
    '--slider-track': surface,
    '--slider-fill': accent,
    '--slider-thumb': highlight,
    '--scrollbar-thumb': `rgba(${r}, ${g}, ${b}, 0.36)`,
    '--transcript-border': accent,
    '--orb-primary': accent,
    '--orb-secondary': secondaryHex,
    '--orb-eye': eyeHex || accent
  };
}

export function applyThemeToDocument(primaryHex: string, secondaryHex = '#8DEBFF', eyeHex?: string): Record<string, string> {
  const tokens = computeThemeTokens(primaryHex, secondaryHex, eyeHex);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(tokens)) {
      root.style.setProperty(k, v);
    }
  }
  return tokens;
}
