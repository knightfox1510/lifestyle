"use client";

import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";

/** Your referral link: share it (the phone's share sheet) or copy it. */
export function ShareLink({ url }: { url: string }) {
  const { toast } = useToast();
  const text = "I use Daybeat for health, food and home. Start from my link and we both get a month of Plus:";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-xl bg-surface-2 px-3 py-2 text-[13px]">{url}</code>
      <Button size="sm" onClick={async () => {
        try {
          if (navigator.share) await navigator.share({ title: "Daybeat", text, url });
          else { await navigator.clipboard.writeText(`${text} ${url}`); toast("Link copied."); }
        } catch { /* closed the share sheet */ }
      }}>Share</Button>
    </div>
  );
}
