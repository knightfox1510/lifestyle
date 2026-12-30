"use client";


import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toaster";
import { cancelPlus, confirmPlus, startPlus } from "./actions";
import { useSafeTransition } from "@/lib/use-safe";

type RzResponse = { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string };
type RzCheckout = new (o: Record<string, unknown>) => { open: () => void; on: (e: string, f: (r: { error?: { description?: string } }) => void) => void };

function loadCheckout(): Promise<RzCheckout> {
  const w = window as unknown as { Razorpay?: RzCheckout };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Checkout didn't load")));
    s.onerror = () => reject(new Error("Couldn't reach Razorpay. Check your connection."));
    document.body.appendChild(s);
  });
}

/** Subscribe: Razorpay's checkout (UPI, cards, netbanking), then the payment is verified on the server. */
export function SubscribeButton({ price, period = "month", variant = "primary" }: { price: string; period?: "month" | "year"; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <Button
      variant={variant}
      className="w-full !h-12 text-[16px]"
      pending={pending}
      onClick={() =>
        start(async () => {
          const r = await startPlus(period);
          if (r.error || !r.subscriptionId) return void toast(r.error ?? "Couldn't start checkout.", { tone: "error" });
          try {
            const Razorpay = await loadCheckout();
            const rz = new Razorpay({
              key: r.key,
              subscription_id: r.subscriptionId,
              name: "Daybeat Plus",
              description: price,
              prefill: { email: r.email ?? undefined, name: r.name },
              theme: { color: "#1F7A63" },
              handler: async (resp: RzResponse) => {
                const c = await confirmPlus({ paymentId: resp.razorpay_payment_id, subscriptionId: resp.razorpay_subscription_id, signature: resp.razorpay_signature });
                toast(c.error ?? c.message ?? "", c.error ? { tone: "error" } : { kind: "habit" });
                router.refresh();
              },
            });
            rz.on("payment.failed", (e) => toast(e.error?.description ?? "The payment didn't go through.", { tone: "error" }));
            rz.open();
          } catch (e) {
            toast((e as Error).message, { tone: "error" });
          }
        })
      }
    >
      {period === "year" ? `Yearly · ${price}` : `Get Plus · ${price}`}
    </Button>
  );
}

export function CancelButton() {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useSafeTransition();
  return (
    <Button variant="ghost" pending={pending} onClick={() => { if (!confirm("Cancel Plus? It stays on until the end of the period you paid for.")) return; start(async () => { const r = await cancelPlus(); toast(r.error ?? r.message ?? "", r.error ? { tone: "error" } : undefined); router.refresh(); }); }}>
      Cancel Plus
    </Button>
  );
}
