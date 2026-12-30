const fallback = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** All are served from our own files. A browser downloads only the one a page uses. */
export const FONTS = {
  mona: `"Mona Sans Variable", ${fallback}`,
  overpass: `"Overpass Variable", ${fallback}`,
  hanken: `"Hanken Grotesk Variable", "Hanken Fallback", ${fallback}`,
  atkinson: `"Atkinson Hyperlegible Next Variable", ${fallback}`,
};

export const HEADING_FONTS = { alike: `Alike, "Alike Fallback", Georgia, "Times New Roman", serif` };

/** Files in public/ with a version in the name, declared in app/globals.css. */
export const PRELOAD = { hanken: "/brand/fonts/hanken-6.0.1.woff2", alike: "/brand/fonts/alike-6.0.0.woff2" };
