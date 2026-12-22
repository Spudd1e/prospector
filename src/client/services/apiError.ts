// Turns an Eden error value into text for the user. The API answers `{ error }`
// for domain errors; Elysia's own validation errors carry a `message` (often JSON).
export function apiErrorMessage(value: unknown): string {
  const fallback = "Something went wrong. Please try again.";
  if (typeof value === "string") return value || fallback;
  if (!value || typeof value !== "object") return fallback;
  const { error, message } = value as { error?: unknown; message?: unknown };
  if (typeof error === "string" && error) return error;
  if (typeof message === "string" && message) {
    try {
      const parsed = JSON.parse(message) as { summary?: unknown; message?: unknown };
      const text = parsed.summary ?? parsed.message;
      if (typeof text === "string" && text) return text;
    } catch {
      // not JSON: use it as is
    }
    return message;
  }
  return fallback;
}
