/** Wraps a database write whose result isn't otherwise read: if it was refused, say so instead of carrying on. */
export function saved<T extends { error?: unknown }>(result: T): T {
  if (result.error) throw new Error("Couldn't save. Please try again.");
  return result;
}
