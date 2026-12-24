"use client";

import { useEffect } from "react";
import { LOOK_ACCOUNT_COOKIE, LOOK_DEVICE_COOKIE, isLook, resolveLook, type Look } from "@/lib/looks";
import { lookChanged } from "@/components/look-ambient";

const YEAR = 60 * 60 * 24 * 400;
const cookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.split("=")[1];

/** Paints a look now: on <html>, and tells the motion layer. */
export function paintLook(look: Look) {
  document.documentElement.dataset.look = look;
  lookChanged();
}

/** This device's own choice, or "account" to follow the account's look again. */
export function setDeviceLook(look: Look | "account", accountLook: Look) {
  document.cookie = look === "account"
    ? `${LOOK_DEVICE_COOKIE}=; path=/; max-age=0; samesite=lax`
    : `${LOOK_DEVICE_COOKIE}=${look}; path=/; max-age=${YEAR}; samesite=lax`;
  paintLook(resolveLook(look === "account" ? null : look, accountLook));
}

/** Remembers the account's look on this device, so the next first paint is right (and picks up a change from another device). */
export function rememberAccountLook(look: Look) {
  document.cookie = `${LOOK_ACCOUNT_COOKIE}=${look}; path=/; max-age=${YEAR}; samesite=lax`;
}

/**
 * Keeps this device in step with the account: you changed your look on your phone, the laptop follows on its next
 * visit (unless the laptop has its own look).
 */
export function LookSync({ account }: { account: Look }) {
  useEffect(() => {
    if (cookie(LOOK_ACCOUNT_COOKIE) !== account) rememberAccountLook(account);
    const device = cookie(LOOK_DEVICE_COOKIE);
    const want = resolveLook(isLook(device) ? device : null, account);
    if (document.documentElement.dataset.look !== want) paintLook(want);
  }, [account]);
  return null;
}
