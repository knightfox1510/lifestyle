"use client";

import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";
import type { SystemKey, Tone } from "@/modules/medical/report";

/**
 * The blood report's figure: the anatomy model drawn as a soft, glowing outline (light at the edges, clear in the middle),
 * with a hotspot on each part of the body the report covers and a line out to its label.
 * Without WebGL it shows the labels as a list instead (the parent renders them too).
 */
export type Spot = { key: SystemKey; title: string; sub: string; tone: Tone };

const MODEL: Record<"male" | "female", string> = { male: "/models/anatomy-male.v2.glb", female: "/models/anatomy-female.v2.glb" };
// Where each part sits, as fractions of the figure's height: x across (+ is the body's left, on the viewer's right), y up from the feet.
const ANCHOR: Record<SystemKey, [number, number]> = {
  thyroid: [0, 0.83],
  heart: [0.035, 0.725],
  liver: [-0.05, 0.645],
  sugar: [0.035, 0.63],
  kidneys: [0.06, 0.6],
  blood: [-0.125, 0.6],
  inflammation: [-0.03, 0.55],
  bones: [0.055, 0.285],
};
const TONE_HEX: Record<Tone, string> = { good: "#1f9e74", low: "#e8a317", high: "#e0473a" };

export function BodyGlow({ spots, figure }: { spots: Spot[]; figure: "male" | "female" }) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ w: number; points: Record<string, { x: number; y: number }> }>({ w: 0, points: {} });
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const t = document.documentElement.dataset.theme;
      const dark = t === "dark" || (t !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      let scene3: THREE_NS.Group | null = null;
      try {
        const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/libs/meshopt_decoder.module.js")]);
        const loader = new GLTFLoader();
        loader.setMeshoptDecoder(MeshoptDecoder);
        scene3 = (await loader.loadAsync(MODEL[figure])).scene;
      } catch {
        scene3 = null;
      }
      if (disposed || !host.current) return;
      let renderer: THREE_NS.WebGLRenderer;
      try {
        if (!scene3) throw new Error("no model");
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        setOk(false);
        return;
      }
      const el = host.current;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 50);

      // The glow: transparent in the middle, bright at the silhouette (a fresnel edge), tinted rose.
      const fill = new THREE.Color(dark ? "#3a2340" : "#f7d9e2");
      const rim = new THREE.Color(dark ? "#ff9cc0" : "#d9567f");
      const mat = new THREE.MeshStandardMaterial({ color: fill, transparent: true, roughness: 1, metalness: 0 });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uFill = { value: fill };
        sh.uniforms.uRim = { value: rim };
        sh.fragmentShader = sh.fragmentShader
          .replace("void main() {", "uniform vec3 uFill;\nuniform vec3 uRim;\nvoid main() {")
          .replace(
            "#include <dithering_fragment>",
            `#include <dithering_fragment>
  float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
  gl_FragColor = vec4(mix(uFill, uRim, edge), 0.16 + 0.84 * edge);`,
          );
      };
      mat.customProgramCacheKey = () => "glow";
      scene3.traverse((o) => {
        const m = o as THREE_NS.Mesh;
        if (m.isMesh) { m.material = mat; m.frustumCulled = false; }
      });
      const box = new THREE.Box3().setFromObject(scene3);
      const h = box.max.y - box.min.y;
      const c = box.getCenter(new THREE.Vector3());
      scene3.position.set(-c.x, -box.min.y, -c.z);
      scene.add(scene3);
      scene.add(new THREE.AmbientLight(0xffffff, 1));

      // Hotspots: soft round glows, drawn over the body (organs sit inside it).
      const glowTex = (() => {
        const cv = document.createElement("canvas");
        cv.width = cv.height = 128;
        const g = cv.getContext("2d")!;
        const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        grd.addColorStop(0, "rgba(255,255,255,1)");
        grd.addColorStop(0.25, "rgba(255,255,255,.85)");
        grd.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grd;
        g.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })();
      const sprites: { s: THREE_NS.Sprite; base: number; key: string }[] = [];
      const world: Record<string, THREE_NS.Vector3> = {};
      for (const sp of spots) {
        const [ax, ay] = ANCHOR[sp.key];
        const pos = new THREE.Vector3(ax * h, ay * h, 0.06 * h);
        world[sp.key] = pos;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(TONE_HEX[sp.tone]), depthTest: false, transparent: true }));
        s.position.copy(pos);
        const base = 0.075 * h;
        s.scale.setScalar(base);
        s.renderOrder = 2;
        scene.add(s);
        sprites.push({ s, base, key: sp.key });
      }

      const frame = () => {
        const w = el.clientWidth, hh = el.clientHeight;
        renderer.setSize(w, hh, false);
        renderer.domElement.style.width = `${w}px`;
        renderer.domElement.style.height = `${hh}px`;
        camera.aspect = w / hh;
        // Fit the whole figure, a little above centre.
        const dist = (h * 0.56) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
        camera.position.set(0, h * 0.5, dist);
        camera.lookAt(0, h * 0.5, 0);
        camera.updateProjectionMatrix();
        const next: Record<string, { x: number; y: number }> = {};
        for (const [k, p] of Object.entries(world)) {
          const v = p.clone().project(camera);
          next[k] = { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * hh };
        }
        setView({ w, points: next });
      };
      frame();
      const ro = new ResizeObserver(frame);
      ro.observe(el);
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let raf = 0;
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        sprites.forEach(({ s, base }, i) => s.scale.setScalar(base * (still ? 1 : 1 + 0.18 * Math.sin(now / 520 + i))));
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      setOk(true);
      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        renderer.dispose();
        glowTex.dispose();
        renderer.domElement.remove();
      };
    })();
    return () => { disposed = true; cleanup(); };
  }, [spots, figure]);

  // Labels: those on the body's left go to the right column, the rest to the left; spread out so they don't overlap.
  const placed = (() => {
    const { w, points } = view;
    const sides = { left: [] as (Spot & { px: number; py: number })[], right: [] as (Spot & { px: number; py: number })[] };
    for (const sp of spots) {
      const p = points[sp.key];
      if (!p) continue;
      (ANCHOR[sp.key][0] > 0 ? sides.right : sides.left).push({ ...sp, px: p.x, py: p.y });
    }
    const out: (Spot & { px: number; py: number; lx: number; ly: number; side: "left" | "right" })[] = [];
    for (const side of ["left", "right"] as const) {
      let last = -Infinity;
      for (const sp of sides[side].sort((a, b) => a.py - b.py)) {
        const ly = Math.max(sp.py, last + 58);
        last = ly;
        out.push({ ...sp, side, lx: side === "left" ? 8 : w - 8, ly });
      }
    }
    return out;
  })();

  return (
    <div className="relative h-full w-full">
      <div ref={host} className="absolute inset-0" aria-hidden />
      {ok ? (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {placed.map((p) => {
              const ex = p.side === "left" ? p.lx + 132 : p.lx - 132;
              return (
                <g key={p.key}>
                  <polyline points={`${ex},${p.ly} ${(ex + p.px) / 2},${p.ly} ${p.px},${p.py}`} fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="1" />
                  <circle cx={p.px} cy={p.py} r="5.5" fill="none" stroke="currentColor" strokeOpacity=".7" strokeWidth="1.2" />
                </g>
              );
            })}
          </svg>
          {placed.map((p) => (
            <div
              key={p.key}
              className="absolute w-[132px] -translate-y-1/2 rounded-xl bg-surface/85 px-2.5 py-1.5 shadow-[0_0_0_1px_var(--border)] backdrop-blur"
              style={{ top: p.ly, left: p.side === "left" ? p.lx : undefined, right: p.side === "right" ? 8 : undefined }}
            >
              <p className="flex items-center gap-1.5 text-[12px] font-semibold leading-tight">
                <span className="size-2 shrink-0 rounded-full" style={{ background: TONE_HEX[p.tone] }} aria-hidden />
                {p.title}
              </p>
              <p className="mt-0.5 text-[12px] leading-tight text-fg-muted">{p.sub}</p>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );
}
