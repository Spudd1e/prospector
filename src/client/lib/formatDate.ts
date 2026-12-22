// "6 Dec 2026" in the user's locale, for the created and updated dates shown in the UI.
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
