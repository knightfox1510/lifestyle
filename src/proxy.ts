import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except static assets, the service worker, manifest, icons and 3D models.
    "/((?!_next/static|_next/image|_vercel|\.well-known|favicon.ico|sw.js|manifest.webmanifest|icons/|models/|exercise3d/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|wasm)$).*)",
  ],
};
