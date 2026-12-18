/**
 * Computes WCAG 2.1 relative luminance for a 6-digit hex color
 * and returns a high-contrast foreground color (#FFFFFF or #0F172A).
 */
export function getContrastTextColor(hex: string): "#FFFFFF" | "#0F172A" {
  const cleaned = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return "#FFFFFF";
  }

  const r = parseInt(cleaned.slice(0, 2), 16) / 255;
  const g = parseInt(cleaned.slice(2, 4), 16) / 255;
  const b = parseInt(cleaned.slice(4, 6), 16) / 255;

  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  const luminance =
    0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

  return luminance > 0.36 ? "#0F172A" : "#FFFFFF";
}