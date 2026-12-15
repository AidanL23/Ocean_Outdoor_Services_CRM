// The company colour (Phase 8d): checking one typed in Settings, and the shades worked out
// from it. Pure, unit tested in accent.test.ts.

/** The colour until one is chosen. Matches the column default in migration 012. */
export const DEFAULT_ACCENT = "#1d4ed8";

/** The least contrast for readable text (WCAG AA). */
const MIN_CONTRAST = 4.5;
/** The darkest of the pale greys that links sit on (Tailwind's slate-100). */
const PALE_GREY = "#f1f5f9";
/** The least contrast for the menu's white text on the sidebar (Phase 8e). */
const SIDEBAR_CONTRAST = 14;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast between two hex colours: 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** A typed colour as it is stored: trimmed, lower case. */
export const normaliseAccent = (value: string) => value.trim().toLowerCase();

/** Why a (normalised) colour can't be used, or null. */
export function accentError(hex: string): string | null {
  if (!/^#[0-9a-f]{6}$/.test(hex)) return `Enter a colour as # and six letters or digits, like ${DEFAULT_ACCENT}.`;
  const ratio = contrast(hex, "#ffffff");
  if (ratio >= MIN_CONTRAST) return null;
  // Rounded down, so 4.49 doesn't read as "only 4.5:1".
  const shown = (Math.floor(ratio * 10) / 10).toFixed(1);
  return `Too pale: white text on this colour has only ${shown}:1 contrast, and at least ${MIN_CONTRAST}:1 is needed. Pick a darker shade.`;
}

const darken = (hex: string, factor: number) => toHex(channels(hex).map((v) => v * factor));
/** The colour mixed with white: `amount` 0 is white, 1 the colour itself. */
const lighten = (hex: string, amount: number) => toHex(channels(hex).map((v) => 255 - (255 - v) * amount));

export type AccentShades = {
  /** A button under the mouse. */
  hover: string;
  /** Text in the colour: the colour itself, or just dark enough to read on pale grey and the lead panel. */
  link: string;
  /** A pale background for black text (a contract's pricing heading). */
  tint: string;
  /** The menu's background: a very dark shade of the colour, so its text always reads. */
  sidebar: string;
  /** A page's lead panel (today's visits, amount due): nearly white, with a hint of the colour. */
  panel: string;
  /** The lead panel's border and dividers. */
  panelEdge: string;
};

export function accentShades(hex: string): AccentShades {
  const panel = lighten(hex, 0.09);
  // Links sit on pale grey and on the lead panel: readable on both.
  const readable = (c: string) => contrast(c, PALE_GREY) >= MIN_CONTRAST && contrast(c, panel) >= MIN_CONTRAST;
  let link = hex;
  for (let factor = 0.99; !readable(link); factor -= 0.01) link = darken(hex, factor);
  // Under half as bright, then darker until white text has SIDEBAR_CONTRAST.
  let sidebar = darken(hex, 0.45);
  for (let factor = 0.44; contrast(sidebar, "#ffffff") < SIDEBAR_CONTRAST; factor -= 0.01) sidebar = darken(hex, factor);
  return {
    hover: darken(hex, 0.7),
    link,
    tint: lighten(hex, 0.2),
    sidebar,
    panel,
    panelEdge: lighten(hex, 0.35),
  };
}
