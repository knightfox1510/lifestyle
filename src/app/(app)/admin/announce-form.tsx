"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Checkbox, Field, Input, Textarea } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { postAnnouncement } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

/** Write an announcement: a banner in the app, and a push to everyone who allows news if ticked. */
export function AnnounceForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [url, setUrl] = useState("");
  const [push, setPush] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (push && !confirm("Send this to everyone's phones now?")) return;
        start(async () => {
          const r = await postAnnouncement({ title, body, url, push });
          toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined);
          if (!r.error) { setTitle(""); setBody(""); setUrl(""); setPush(false); router.refresh(); }
        });
      }}
    >
      <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required placeholder="Routines are here" /></Field>
      <Field label="Message (optional)"><Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} rows={2} placeholder="Run your morning in one go: Family → You → Routines." /></Field>
      <Field label="Link inside the app (optional)"><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/routines" /></Field>
      <Checkbox checked={push} onChange={(e) => setPush(e.target.checked)} label="Also send as a notification" hint="To everyone with notifications on who hasn't switched off News." />
      <Button type="submit" pending={pending} disabled={!title.trim()}>{push ? "Post and send" : "Post banner"}</Button>
    </form>
  );
}
