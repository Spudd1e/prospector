declare global {
  interface Window {
    // The API's `API_TOKEN`, set by whatever hosts the page, before the client bundle loads.
    PROSPECTOR_API_TOKEN?: string;
  }
}

/** Headers for every API call. None without a token. */
export function authHeaders(): Record<string, string> | undefined {
  const token = typeof window === "undefined" ? undefined : window.PROSPECTOR_API_TOKEN?.trim();
  return token ? { authorization: `Bearer ${token}` } : undefined;
}
