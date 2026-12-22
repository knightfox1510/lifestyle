"use client";

import type { ComponentProps } from "react";
import { useToast } from "@/components/toaster";
import { useT } from "@/lib/i18n/client";

type Result = { ok?: boolean; error?: string; message?: string } | void | undefined;

/**
 * A form for a quick server action (delete, archive, toggle, mark done). Unlike a plain
 * `<form action>`, it tells you when the action didn't work: it shows the action's error,
 * or a connection message if the request itself failed. A success message is shown only if
 * the action returns one.
 */
export function ActionForm({ action, ...props }: Omit<ComponentProps<"form">, "action"> & { action: (form: FormData) => Promise<Result> }) {
  const { toast } = useToast();
  const t = useT();
  return (
    <form
      {...props}
      action={async (form) => {
        try {
          const r = await action(form);
          if (r && r.error) toast(r.error, { tone: "error" });
          else if (r && r.message) toast(r.message);
        } catch (e) {
          // A redirect from the action is how some of them finish (sign-out, switching household): let it through.
          if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
          toast(t("That didn't work. Check your connection and try again."), { tone: "error" });
        }
      }}
    />
  );
}
