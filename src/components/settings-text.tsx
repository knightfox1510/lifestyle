import Link from "next/link";
import { splitSettingsPaths } from "@/modules/settings-paths";

/** Text where "Settings → Sharing → Water intake" is a tappable link to that page, not just directions. */
export function SettingsText({ text }: { text: string }) {
  const parts = splitSettingsPaths(text);
  if (parts.length === 1 && !parts[0].href) return <>{text}</>;
  return (
    <>
      {parts.map((p, i) => (p.href ? <Link key={i} href={p.href} className="font-medium underline underline-offset-2">{p.text}</Link> : <span key={i}>{p.text}</span>))}
    </>
  );
}
