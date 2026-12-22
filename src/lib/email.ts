import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { BRAND } from "@/lib/brand";

const secret = () => process.env.EMAIL_SIGNING_SECRET ?? process.env.CRON_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/** A signature for one person's unsubscribe link, so nobody can unsubscribe someone else. */
export function unsubscribeToken(userId: string): string {
  return createHmac("sha256", secret()).update(`unsubscribe:${userId}`).digest("hex").slice(0, 32);
}
export function validUnsubscribe(userId: string, token: string): boolean {
  if (!secret() || !/^[0-9a-f]{32}$/.test(token)) return false;
  return timingSafeEqual(Buffer.from(unsubscribeToken(userId)), Buffer.from(token));
}
export const unsubscribeUrl = (userId: string) => `${BRAND.site}/api/email/unsubscribe?u=${userId}&s=${unsubscribeToken(userId)}`;

export const emailReady = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The same simple layout for every email: a heading, a few paragraphs, one button, and a way out. */
export function layout(o: { heading: string; paras: string[]; button?: { label: string; href: string }; userId: string }): { html: string; text: string } {
  const unsub = unsubscribeUrl(o.userId);
  const html = `<!doctype html><html><body style="margin:0;background:#f3eee3;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#14120f">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
<p style="font-weight:700;font-size:15px;margin:0 0 18px">🏡 ${esc(BRAND.name)}</p>
<div style="background:#fffdf8;border-radius:20px;padding:24px">
<h1 style="font-size:22px;line-height:1.25;margin:0 0 12px">${esc(o.heading)}</h1>
${o.paras.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 12px">${esc(p)}</p>`).join("\n")}
${o.button ? `<p style="margin:18px 0 0"><a href="${o.button.href}" style="display:inline-block;background:#1f7a63;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:999px">${esc(o.button.label)}</a></p>` : ""}
</div>
<p style="font-size:12px;color:#6b665c;margin:16px 4px 0">You're getting this because you use ${esc(BRAND.name)}. <a href="${unsub}" style="color:#6b665c">Stop these emails</a> (reminders in the app aren't affected).</p>
</div></body></html>`;
  const text = [o.heading, "", ...o.paras, ...(o.button ? ["", `${o.button.label}: ${o.button.href}`] : []), "", `Stop these emails: ${unsub}`].join("\n");
  return { html, text };
}

/** Send one email through Resend (RESEND_API_KEY, EMAIL_FROM like "Daybeat <hello@yourdomain>"). */
export async function sendEmail(to: string, subject: string, body: { html: string; text: string }, userId: string): Promise<boolean> {
  if (!emailReady()) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM, to: [to], subject, html: body.html, text: body.text,
      headers: { "List-Unsubscribe": `<${unsubscribeUrl(userId)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }),
  });
  return res.ok;
}
