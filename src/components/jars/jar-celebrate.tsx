"use client";

import { useEffect, useState } from "react";
import { Confetti } from "@/components/today/celebrate";
import { useT } from "@/lib/i18n/client";

/** The first time a jar is seen full on this device: a burst of confetti and a short note. Nothing when it isn't full. */
export function JarCelebrate({ id, name, full }: { id: string; name: string; full: boolean }) {
  const t = useT();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!full) return;
    const key = `hearth:jarfull:${id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {
      /* storage unavailable: still celebrate */
    }
    const on = setTimeout(() => setShow(true), 0);
    const off = setTimeout(() => setShow(false), 3200);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [full, id]);

  if (!show) return null;
  return (
    <>
      <Confetti seed={id} />
      <div role="status" className="rounded-2xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent [animation:pop_.45s_ease-out]">
        🎉 {t("{name} is full. Well done.", { name })}
      </div>
    </>
  );
}
