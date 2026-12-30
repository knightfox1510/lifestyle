"use client";

import { useState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/ui";
import { createWidgetToken } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

export function PairPhone({ origin, suggested }: { origin: string; suggested: "ios" | "android" | "other" }) {
  const [label, setLabel] = useState("");
  const [platform, setPlatform] = useState(suggested);
  const [privacy, setPrivacy] = useState<"private" | "full">("private");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useSafeTransition();
  const link = token ? `hearth-widget://pair?host=${encodeURIComponent(origin)}&token=${token}` : "";

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Phone name"><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Gaurav's S24 Ultra" maxLength={60} /></Field>
        <Field label="Type">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value as typeof platform)}>
            <option value="android">Android</option>
            <option value="ios">iPhone</option>
            <option value="other">Other / Shortcuts</option>
          </Select>
        </Field>
        <Field label="Show medicine names">
          <Select value={privacy} onChange={(e) => setPrivacy(e.target.value as typeof privacy)}>
            <option value="private">No, just &quot;Medicine&quot; (safest)</option>
            <option value="full">Yes, names and strengths</option>
          </Select>
        </Field>
      </div>
      <Button size="sm" disabled={pending || !label.trim()} onClick={() => start(async () => {
        setError(null);
        const r = await createWidgetToken({ label, platform, privacy });
        if (r.token) { setToken(r.token); setLabel(""); } else setError(r.error ?? "Failed");
      })}>
        Pair this phone
      </Button>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {token ? (
        <Notice tone="accent">
          <p className="font-medium">Paste this into the Daybeat widget app. It won&apos;t be shown again.</p>
          <code className="mt-1 block break-all rounded bg-surface px-2 py-1 font-mono text-xs">{token}</code>
          <code className="mt-1 block break-all rounded bg-surface px-2 py-1 font-mono text-xs">{origin}</code>
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => { void navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy pairing link"}</Button>
            <a className="inline-flex h-9 items-center rounded-xl px-3 text-sm text-accent hover:underline" href={link}>Open in the widget app</a>
          </div>
        </Notice>
      ) : null}
    </div>
  );
}
