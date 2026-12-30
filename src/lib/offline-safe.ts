import { unstable_rethrow } from "next/navigation";

/** Said when a save didn't reach the server, so nothing on screen is thrown away. */
export const UNREACHABLE = "Couldn't reach Daybeat. Check your connection, then check it wasn't saved before trying again.";

/** Runs a server action. With no signal it returns an error to show, where the bare call would replace the page. */
export async function safely<T>(run: () => Promise<T>): Promise<T | { error: string; ok?: undefined; message?: undefined; id?: undefined; ids?: undefined; record?: undefined }> {
  try {
    return await run();
  } catch (e) {
    // Redirects (signed out) still go through.
    unstable_rethrow(e);
    return { error: UNREACHABLE };
  }
}

/** The same for a form's `useActionState`. */
export const safeAction = <A extends unknown[], R>(action: (...args: A) => Promise<R>) => (...args: A) => safely(() => action(...args));
