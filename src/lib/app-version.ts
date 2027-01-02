/** Where the Android app's build number is kept on the phone. */
export const APK_VERSION_KEY = "hearth:apk-version";

/** CI numbers a build run + 100 and names it 2.0.run (see android/app/build.gradle.kts). */
export const versionName = (code: number) => `2.0.${Math.max(0, code - 100)}`;

/** "2 Jan 2027, 12:12 pm" */
export const releasedAt = (iso: string, timeZone: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone });
