const fallback = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Both are served from our own files. A browser downloads only the one a page uses. */
export const FONTS = {
  overpass: `"Overpass Variable", ${fallback}`,
  atkinson: `"Atkinson Hyperlegible Next Variable", ${fallback}`,
};
