/** Is there a page of ours to go back to? A link opened from a chat has none, and Back would leave the app. */
export function canGoBack(): boolean {
  const nav = (window as { navigation?: { canGoBack?: boolean } }).navigation;
  if (typeof nav?.canGoBack === "boolean") return nav.canGoBack; // counts this site's pages only
  // Phones from before the Navigation API: have we moved since the app was opened, or come here from a page of ours?
  if (window.history.length < 2) return false;
  if (document.referrer.startsWith(window.location.origin)) return true;
  const opened = performance.getEntriesByType("navigation")[0]?.name;
  return opened !== undefined && new URL(opened).pathname !== window.location.pathname;
}
