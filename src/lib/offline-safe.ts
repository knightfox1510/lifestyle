import { unstable_rethrow } from "next/navigation";
import { isNetworkError, isStaleDeployError } from "@/lib/error-ignore";
import { reportError } from "@/lib/report-error";

/** Said when a save didn't reach the server, so nothing on screen is thrown away. */
export const UNREACHABLE = "Couldn't reach Daybeat. Check your connection, then check it wasn't saved before trying again.";
/** Said when the server was reached and the save broke there. */
export const FAILED = "That didn't work. Try again.";

/**
 * What to say about a save that threw. Redirects (signed out) and "the app was just updated" are passed on, so the
 * page can handle them; a real bug still reaches the error log.
 */
export function saveError(e: unknown) {
  unstable_rethrow(e);
  if (isStaleDeployError(e)) throw e;
  if (isNetworkError(e)) return UNREACHABLE;
  reportError(e);
  return FAILED;
}

/** Runs a server action. With no signal it returns an error to show, where the bare call would replace the page. */
export async function safely<T>(run: () => Promise<T>): Promise<T | { error: string; ok?: undefined; message?: undefined; id?: undefined; ids?: undefined; record?: undefined }> {
  try {
    return await run();
  } catch (e) {
    return { error: saveError(e) };
  }
}
