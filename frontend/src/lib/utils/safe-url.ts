/**
 * Utilitas validasi URL & path redirect yang aman terhadap Open Redirect dan skema berbahaya.
 */

const CONTROL_CHARS_PATTERN = /[\u0000-\u001f\u007f]/;

export function getSafeNextPath(raw: string | null | undefined): string {
  if (!raw) {
    return "/app";
  }
  const trimmed = raw.trim();
  if (
    !trimmed ||
    CONTROL_CHARS_PATTERN.test(trimmed) ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\")
  ) {
    return "/app";
  }
  return trimmed;
}

export function getSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHARS_PATTERN.test(trimmed) || trimmed.startsWith("//")) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
