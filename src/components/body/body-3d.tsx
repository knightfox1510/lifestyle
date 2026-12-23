"use client";

import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { weeklyBand, type Muscle } from "@/modules/body/muscles";
import { FEMALE_CELLS, LAYER_CELLS, MALE_CELLS, PALETTE } from "@/components/body/anatomy-map";

type V3 = [number, number, number];
type Part = { kind: "ellipsoid"; at: V3; size: V3; rot?: V3 } | { kind: "limb"; from: V3; to: V3; r: number } | { kind: "on"; from: V3; to: V3; t: number; size: V3; offset: V3 };

// A figurine made of smooth shapes, facing +z, about 3.5 units tall. Right side is mirrored from these.
const ARM_U: [V3, V3] = [[0.6, 2.88, 0], [0.68, 2.28, 0.02]];
const ARM_F: [V3, V3] = [[0.68, 2.24, 0.02], [0.74, 1.7, 0.08]];
const THIGH: [V3, V3] = [[0.2, 1.72, 0], [0.22, 0.98, 0.02]];
const SHIN: [V3, V3] = [[0.22, 0.92, 0.02], [0.22, 0.18, -0.02]];
const SKIN_SIDE: Part[] = [
  { kind: "ellipsoid", at: [0.56, 2.93, 0], size: [0.14, 0.14, 0.14] },
  { kind: "limb", from: ARM_U[0], to: ARM_U[1], r: 0.1 },
  { kind: "limb", from: ARM_F[0], to: ARM_F[1], r: 0.085 },
  { kind: "ellipsoid", at: [0.76, 1.56, 0.09], size: [0.07, 0.12, 0.05] },
  { kind: "limb", from: THIGH[0], to: THIGH[1], r: 0.15 },
  { kind: "limb", from: SHIN[0], to: SHIN[1], r: 0.105 },
  { kind: "ellipsoid", at: [0.22, 0.08, 0.08], size: [0.1, 0.06, 0.2] },
];
const SKIN_MID: Part[] = [
  { kind: "ellipsoid", at: [0, 3.38, 0.02], size: [0.2, 0.25, 0.22] },
  { kind: "limb", from: [0, 3.15, 0], to: [0, 2.98, 0], r: 0.09 },
  { kind: "ellipsoid", at: [0, 2.66, 0], size: [0.5, 0.42, 0.27] },
  { kind: "ellipsoid", at: [0, 2.3, 0], size: [0.4, 0.42, 0.24] },
  { kind: "ellipsoid", at: [0, 2.0, 0], size: [0.36, 0.32, 0.22] },
  { kind: "ellipsoid", at: [0, 1.76, 0], size: [0.4, 0.26, 0.24] },
];
const MUSCLE_SIDE: [Muscle, Part][] = [
  ["chest", { kind: "ellipsoid", at: [0.19, 2.72, 0.13], size: [0.24, 0.19, 0.15], rot: [0, 0.3, -0.12] }],
  ["shoulders", { kind: "ellipsoid", at: [0.56, 2.89, 0], size: [0.18, 0.18, 0.17] }],
  ["biceps", { kind: "on", from: ARM_U[0], to: ARM_U[1], t: 0.55, size: [0.1, 0.24, 0.09], offset: [0, 0, 0.035] }],
  ["triceps", { kind: "on", from: ARM_U[0], to: ARM_U[1], t: 0.48, size: [0.1, 0.26, 0.09], offset: [0, 0, -0.035] }],
  ["forearms", { kind: "on", from: ARM_F[0], to: ARM_F[1], t: 0.35, size: [0.105, 0.24, 0.1], offset: [0, 0, 0] }],
  ["obliques", { kind: "ellipsoid", at: [0.27, 2.2, 0.08], size: [0.1, 0.26, 0.13], rot: [0, 0.5, 0.06] }],
  ["abs", { kind: "ellipsoid", at: [0.075, 2.44, 0.2], size: [0.072, 0.068, 0.06] }],
  ["abs", { kind: "ellipsoid", at: [0.075, 2.29, 0.2], size: [0.072, 0.068, 0.06] }],
  ["abs", { kind: "ellipsoid", at: [0.072, 2.14, 0.18], size: [0.07, 0.07, 0.06] }],
  ["lats", { kind: "ellipsoid", at: [0.29, 2.48, -0.1], size: [0.17, 0.36, 0.13], rot: [0, -0.45, 0.2] }],
  ["glutes", { kind: "ellipsoid", at: [0.16, 1.7, -0.12], size: [0.21, 0.2, 0.16] }],
  ["quads", { kind: "on", from: THIGH[0], to: THIGH[1], t: 0.46, size: [0.17, 0.38, 0.13], offset: [0, 0, 0.035] }],
  ["hamstrings", { kind: "on", from: THIGH[0], to: THIGH[1], t: 0.52, size: [0.165, 0.36, 0.13], offset: [0, 0, -0.035] }],
  ["calves", { kind: "on", from: SHIN[0], to: SHIN[1], t: 0.28, size: [0.13, 0.26, 0.11], offset: [0, 0, -0.03] }],
];
const MUSCLE_MID: [Muscle, Part][] = [
  ["traps", { kind: "ellipsoid", at: [0, 2.98, -0.06], size: [0.34, 0.15, 0.16] }],
  ["upper_back", { kind: "ellipsoid", at: [0, 2.68, -0.14], size: [0.32, 0.24, 0.14] }],
  ["lower_back", { kind: "ellipsoid", at: [0, 2.06, -0.12], size: [0.17, 0.2, 0.11] }],
];

/**
 * Anatomy models: human-muscle-rig 1.1.0, the lighter version (one surface, ~40k triangles), CC BY 4.0, adapted from BodyParts3D.
 * Each face points into one palette texture: a cell per structure. Colouring a muscle repaints its cells (anatomy-map.ts).
 */
export type Figure = "male" | "female";
const MODEL_URL: Record<Figure, string> = { male: "/models/anatomy-male.v2.glb", female: "/models/anatomy-female.v2.glb" };
const CELLS: Record<Figure, Record<Muscle, number[]>> = { male: MALE_CELLS, female: FEMALE_CELLS };
// The figure stands this tall in scene units; the camera is framed for about 3.5.
const FIGURE_HEIGHT = 3.42;

export type Body3DColors = { skin: string; muscle: string; line: string; low: string; some: string; good: string; high: string; pick: string };

/**
 * A real 3D figure (three.js, loaded on demand): drag to spin it any way, tap a muscle to pick it.
 * It turns slowly on its own until touched. Calls onReady(false) when WebGL isn't available.
 */
export function Body3D({ perWeek, selected, onPick, turn, colors, onReady, figure: kind, records = [] }: { perWeek: Record<Muscle, number>; selected: Muscle | null; onPick: (m: Muscle) => void; turn: number; colors: Body3DColors; onReady: (ok: boolean) => void; figure?: Figure; records?: Muscle[] }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ recolor: (p: Record<Muscle, number>, c: Body3DColors, s: Muscle | null) => void; turn: () => void } | null>(null);
  // Muscles with a fresh record glow gold, steadily (the picked one pulses).
  const glow = useRef(new Set<Muscle>(records));
  useEffect(() => { glow.current = new Set(records); }, [records]);
  const latest = useRef({ onPick, onReady });
  useEffect(() => { latest.current = { onPick, onReady }; });

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const model = kind
        ? await (async () => {
            try {
              const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import("three/addons/loaders/GLTFLoader.js"), import("three/addons/libs/meshopt_decoder.module.js")]);
              const loader = new GLTFLoader();
              loader.setMeshoptDecoder(MeshoptDecoder);
              return (await loader.loadAsync(MODEL_URL[kind])).scene;
            } catch {
              return null; // Offline before it was ever cached, or a bad file: use the drawn shapes.
            }
          })()
        : null;
      if (disposed || !host.current) return;
      const el = host.current;
      let renderer: THREE_NS.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        latest.current.onReady(false);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      el.appendChild(renderer.domElement);
      renderer.domElement.style.touchAction = "pan-y";
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
      camera.position.set(0, 2.1, 8.9);
      camera.lookAt(0, 1.74, 0);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7b66, 1.6));
      const key = new THREE.DirectionalLight(0xffffff, 1.8);
      key.position.set(-3, 5, 6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xffe2b0, 1.1);
      rim.position.set(4, 3, -5);
      scene.add(rim);

      // Cel shading: three tones, like the rest of Daybeat's illustrations.
      const ramp = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255, 180, 180, 180, 255, 255, 255, 255, 255]), 3, 1);
      ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
      ramp.needsUpdate = true;
      const toon = (c: string) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: ramp });
      const inkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colors.line), side: THREE.BackSide });
      const sphere = new THREE.SphereGeometry(1, 40, 28);
      const figure = new THREE.Group();
      scene.add(figure);
      const skinMat = toon(colors.skin);
      const muscleMeshes: THREE_NS.Mesh[] = [];
      const up = new THREE.Vector3(0, 1, 0);

      const place = (p: Part, mirror: boolean, mat: THREE_NS.Material, muscle?: Muscle) => {
        const sx = mirror ? -1 : 1;
        const v = (a: V3) => new THREE.Vector3(a[0] * sx, a[1], a[2]);
        let mesh: THREE_NS.Mesh;
        if (p.kind === "limb") {
          const a = v(p.from), b = v(p.to);
          const len = a.distanceTo(b);
          mesh = new THREE.Mesh(new THREE.CapsuleGeometry(p.r, len, 8, 24), mat);
          mesh.position.copy(a.clone().add(b).multiplyScalar(0.5));
          mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
        } else if (p.kind === "on") {
          const a = v(p.from), b = v(p.to);
          mesh = new THREE.Mesh(sphere, mat);
          mesh.position.copy(a.clone().lerp(b, p.t)).add(v(p.offset));
          mesh.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize());
          mesh.scale.set(...p.size);
        } else {
          mesh = new THREE.Mesh(sphere, mat);
          mesh.position.copy(v(p.at));
          mesh.scale.set(...p.size);
          if (p.rot) mesh.rotation.set(p.rot[0], p.rot[1] * sx, p.rot[2] * sx);
        }
        // Ink outline: the same shape, a touch bigger, drawn inside out in the line colour.
        const ink = new THREE.Mesh(mesh.geometry, inkMat);
        ink.scale.setScalar(muscle ? 1.03 : p.kind === "limb" ? 1.07 : 1.05);
        mesh.add(ink);
        if (muscle) {
          mesh.userData.muscle = muscle;
          muscleMeshes.push(mesh);
        }
        figure.add(mesh);
      };
      // The anatomy model: one palette texture colours every structure (see anatomy-map.ts).
      const P = PALETTE;
      const paletteData = new Uint8Array(P.width * P.height * 4);
      const palette = new THREE.DataTexture(paletteData, P.width, P.height, THREE.RGBAFormat);
      palette.colorSpace = THREE.SRGBColorSpace;
      palette.flipY = false;
      palette.minFilter = palette.magFilter = THREE.LinearFilter;
      palette.generateMipmaps = false;
      const paint = (cell: number, col: THREE_NS.Color) => {
        // The texture is sRGB; THREE.Color holds linear values.
        const srgb = col.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
        const [r, g, b] = [srgb.r, srgb.g, srgb.b].map((x) => Math.round(THREE.MathUtils.clamp(x, 0, 1) * 255));
        for (let row = 0; row < P.rows; row++) {
          const f = P.shadeMin + (1 - P.shadeMin) * (row / (P.rows - 1));
          for (let px = 0; px < P.cellPixels; px++) paletteData.set([Math.round(r * f), Math.round(g * f), Math.round(b * f), 255], (row * P.width + cell * P.cellPixels + px) * 4);
        }
      };
      const cells = kind ? CELLS[kind] : MALE_CELLS;
      const cellMuscle = new Map<number, Muscle>();
      const modelMeshes: THREE_NS.Mesh[] = [];
      let paintAll: ((p: Record<Muscle, number>, c: Body3DColors) => void) | null = null;
      const bandColor = new Map<Muscle, THREE_NS.Color>();
      if (model) {
        model.traverse((o) => {
          const mesh = o as THREE_NS.Mesh;
          if (!mesh.isMesh) return;
          mesh.frustumCulled = false;
          mesh.material = new THREE.MeshStandardMaterial({ map: palette, roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
          modelMeshes.push(mesh);
        });
        // Stand it on the plinth at Daybeat's scale.
        const box = new THREE.Box3().setFromObject(model);
        const k = FIGURE_HEIGHT / (box.max.y - box.min.y);
        model.scale.setScalar(k);
        const c = box.getCenter(new THREE.Vector3());
        model.position.set(-c.x * k, -box.min.y * k, -c.z * k);
        figure.add(model);
        paintAll = (p, c) => {
          // In dark mode the theme's skin and muscle tones are deep browns; the figure keeps lighter ones to stay readable.
          const hsl = { h: 0, s: 0, l: 0 };
          const darkTheme = new THREE.Color(c.skin).getHSL(hsl).l < 0.35;
          const base = new THREE.Color(darkTheme ? "#9c9182" : c.muscle), light = new THREE.Color(darkTheme ? "#c8bfae" : c.skin);
          const tendon = base.clone().lerp(light, 0.6);
          for (const [layer, [a, b]] of Object.entries(LAYER_CELLS)) for (let i = a; i <= b; i++) paint(i, layer === "muscles" ? base : layer === "connective" ? tendon : light);
          for (let i = 496; i < P.cells; i++) paint(i, base);
          cellMuscle.clear();
          bandColor.clear();
          // Least trained first, so a cell two groups share shows the busier one.
          const order = (Object.keys(cells) as Muscle[]).sort((x, y) => (p[x] ?? 0) - (p[y] ?? 0));
          for (const m of order) {
            const band = weeklyBand(p[m]);
            const col = band === "none" ? base.clone() : new THREE.Color(({ low: c.low, some: c.some, good: c.good, high: c.high })[band]);
            bandColor.set(m, col);
            for (const cell of cells[m]) { paint(cell, col); cellMuscle.set(cell, m); }
          }
          palette.needsUpdate = true;
        };
      } else {
        for (const p of SKIN_MID) place(p, false, skinMat);
        for (const m of [false, true]) for (const p of SKIN_SIDE) place(p, m, skinMat);
        for (const [mu, p] of MUSCLE_MID) place(p, false, toon(colors.muscle), mu);
        for (const m of [false, true]) for (const [mu, p] of MUSCLE_SIDE) place(p, m, toon(colors.muscle), mu);
      }
      // A round plinth to stand on.
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.08, 48), toon(colors.muscle));
      plinth.position.y = -0.04;
      const plinthInk = new THREE.Mesh(plinth.geometry, inkMat);
      plinthInk.scale.setScalar(1.04);
      plinth.add(plinthInk);
      figure.add(plinth);

      let sel: Muscle | null = null;
      api.current = {
        recolor(p, c, s) {
          sel = s;
          if (paintAll) paintAll(p, c);
          const fill = (m: Muscle) => ({ none: c.muscle, low: c.low, some: c.some, good: c.good, high: c.high })[weeklyBand(p[m])];
          for (const mesh of muscleMeshes) {
            const mat = mesh.material as THREE_NS.MeshToonMaterial;
            mat.color.set(fill(mesh.userData.muscle as Muscle));
            mat.emissive.set(c.pick);
            mat.emissiveIntensity = 0;
          }
          skinMat.color.set(c.skin);
          inkMat.color.set(c.line);
        },
        turn() { target += Math.PI; idleAt = performance.now(); },
      };
      api.current.recolor(perWeek, colors, selected);

      // Spin: drag to turn (and tilt a little); it eases on, and turns slowly on its own when left alone.
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      let rotY = 0.35, target = 0.35, tilt = 0, vel = 0, idleAt = performance.now() - 5000;
      let down: { x: number; y: number; moved: boolean } | null = null;
      const canvas = renderer.domElement;
      const ray = new THREE.Raycaster();
      const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, moved: false }; vel = 0; idleAt = performance.now(); };
      const onMove = (e: PointerEvent) => {
        if (!down) return;
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) down.moved = true;
        if (!down.moved) return;
        target += dx * 0.012;
        vel = dx * 0.012;
        tilt = Math.max(-0.35, Math.min(0.35, tilt + dy * 0.004));
        down.x = e.clientX;
        down.y = e.clientY;
        idleAt = performance.now();
      };
      const onUp = (e: PointerEvent) => {
        if (down && !down.moved) {
          const r = canvas.getBoundingClientRect();
          ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
          if (paintAll) {
            const hit = ray.intersectObjects(modelMeshes, false)[0];
            const m = hit?.uv ? cellMuscle.get(Math.floor(hit.uv.x * P.cells)) : undefined;
            if (m) latest.current.onPick(m);
          } else {
            const hit = ray.intersectObjects(muscleMeshes, false)[0];
            if (hit) latest.current.onPick(hit.object.userData.muscle as Muscle);
          }
        }
        down = null;
        idleAt = performance.now();
      };
      canvas.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);

      const size = () => {
        const w = el.clientWidth, h = el.clientHeight;
        renderer.setSize(w, h, false);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      size();
      const ro = new ResizeObserver(size);
      ro.observe(el);
      let visible = true;
      const io = new IntersectionObserver(([en]) => (visible = en.isIntersecting));
      io.observe(el);

      const lit = new Set<Muscle>();
      const pickColor = new THREE.Color(colors.pick);
      let raf = 0;
      const tick = (now: number) => {
        raf = requestAnimationFrame(tick);
        if (!visible) return;
        if (!down) {
          target += vel;
          vel *= 0.92;
          if (!still && now - idleAt > 3500) target += 0.004;
          tilt *= 0.96;
        }
        rotY += (target - rotY) * 0.12;
        figure.rotation.y = rotY;
        figure.rotation.x = tilt;
        const pulse = 0.25 + 0.2 * Math.sin(now / 260);
        const shine = 0.4 + 0.12 * Math.sin(now / 700);
        for (const mesh of muscleMeshes) {
          const mat = mesh.material as THREE_NS.MeshToonMaterial;
          const m = mesh.userData.muscle as Muscle;
          mat.emissiveIntensity = m === sel ? pulse : glow.current.has(m) ? shine : 0;
        }
        if (paintAll) {
          // The picked muscle pulses towards the pick colour; ones with a fresh record shine gold.
          let dirty = false;
          for (const [m, col] of bandColor) {
            const amt = m === sel ? pulse * 1.6 : glow.current.has(m) ? shine * 0.8 : 0;
            if (!amt && !lit.has(m)) continue;
            const c2 = amt ? col.clone().lerp(pickColor, Math.min(1, amt)) : col;
            for (const cell of cells[m]) paint(cell, c2);
            if (amt) lit.add(m); else lit.delete(m);
            dirty = true;
          }
          if (dirty) palette.needsUpdate = true;
        }
        renderer.render(scene, camera);
      };
      raf = requestAnimationFrame(tick);
      latest.current.onReady(true);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        canvas.removeEventListener("pointerdown", onDown);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        scene.traverse((o) => {
          const m = o as THREE_NS.Mesh;
          if (m.geometry && m.geometry !== sphere) m.geometry.dispose();
        });
        sphere.dispose();
        renderer.dispose();
        canvas.remove();
        api.current = null;
      };
    })();
    return () => { disposed = true; cleanup(); };
    // Built once; colours and the picked muscle update through api.recolor below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { api.current?.recolor(perWeek, colors, selected); }, [perWeek, colors, selected]);
  const first = useRef(turn);
  useEffect(() => { if (turn !== first.current) api.current?.turn(); }, [turn]);

  return <div ref={host} className="absolute inset-0 cursor-grab active:cursor-grabbing" aria-hidden />;
}
