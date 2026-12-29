/** Which errors the error log skips. Shared by the browser and the server (older app versions still send them). */

/** A dropped connection, in each browser's words (Chrome "Failed to fetch", Safari "Load failed", "network error"). */
export function isNetworkError(error: unknown) {
  const msg = String((error as { message?: string })?.message ?? error ?? "");
  return /failed to fetch|load failed|network ?error|networkerror|fetch failed|internet connection appears to be offline|network request failed/i.test(msg);
}

/**
 * Not bugs: a dropped connection (Chrome "Failed to fetch", Safari "Load failed", "network error"), and React's
 * streaming script ($RS / $RC) finding its placeholder gone. It follows React redrawing the page itself mid-load,
 * or a translator or extension editing it, so nothing is lost. When our own page is the cause (the server's and the
 * phone's versions differ), that mismatch is a separate error (#418) and is logged.
 */
export function ignorable(message: string, stack?: string | null) {
  if (isNetworkError(message)) return true;
  return /reading 'parentNode'|parentNode/.test(message) && /\$R[SCX]\b/.test(stack ?? "");
}
