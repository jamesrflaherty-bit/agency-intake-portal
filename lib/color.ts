/** Contrast helpers, so any client's brand colours stay readable (WCAG AA). */
const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function luminance(hex: string) {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const INK = "#1b2126";

/** Text colour for a filled background: white or ink, or pure black for the few mid-tones where neither reaches AA. */
export function textOn(bg: string) {
  const best = contrast("#ffffff", bg) >= contrast(INK, bg) ? "#ffffff" : INK;
  return contrast(best, bg) >= 4.5 ? best : "#000000";
}

/** The colour itself if it can be read as text on `bg`, otherwise darkened until it can. */
export function readableOn(hex: string, bg: string, min = 4.5) {
  let c = channels(hex);
  let out = hex.toLowerCase();
  while (contrast(out, bg) < min) {
    c = c.map((v) => Math.floor(v * 0.9));
    out = `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }
  return out;
}
