declare global {
  interface Window {
    // Set by whatever hosts the page, before the client bundle loads.
    PROSPECTOR_API_URL?: string;
  }
}

// An empty value counts as unset.
export function resolveApiBaseUrl(
  runtime: string | undefined,
  build: string | undefined,
  origin: string | undefined,
): string {
  return runtime || build || origin || "";
}

function buildUrl(): string | undefined {
  // The bundler replaces this exact expression when the variable is set. Unset, it stays as written
  // and the browser has no `process`. A `typeof process` check would discard the replaced value too.
  try {
    return process.env.BUN_PUBLIC_API_URL;
  } catch {
    return undefined;
  }
}

export function apiBaseUrl(): string {
  const page = typeof window === "undefined" ? undefined : window;
  return resolveApiBaseUrl(page?.PROSPECTOR_API_URL, buildUrl(), page?.location.origin);
}
