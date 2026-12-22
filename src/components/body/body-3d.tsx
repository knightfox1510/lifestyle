"use client";

import { useEffect, useRef } from "react";
import type * as THREE_NS from "three";
import { weeklyBand, type Muscle } from "@/modules/body/muscles";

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

/** Anatomy models (glTF, one mesh per muscle). Names map to the muscles Daybeat tracks. */
export type Figure = "male" | "female";
const MODEL_URL: Record<Figure, string> = { male: "/models/body-male.v1.glb", female: "/models/body-female.v1.glb" };
const MODEL_MUSCLE: [RegExp, Muscle][] = [
  [/^Pectoral/, "chest"], [/^Deltoid/, "shoulders"], [/^Biceps/, "biceps"], [/^Triceps/, "triceps"], [/^Forearm_Muscles/, "forearms"],
  [/^Rectus_Abdominis/, "abs"], [/^Oblique/, "obliques"], [/^Quadriceps/, "quads"], [/^Hamstrings/, "hamstrings"], [/^Gluteus/, "glutes"],
  [/^(Gastrocnemius|Tibialis)/, "calves"], [/^Latissimus/, "lats"], [/^Trapezius/, "traps"], [/^Spinal_Erectors/, "lower_back"],
];
// The models are 1.9 units tall; the scene is framed for about 3.5.
const MODEL_SCALE = 1.8;
// The models have no rhomboids, so the upper back is two small pads between the shoulder blades (model units).
const UPPER_BACK: { at: V3; size: V3; rot: V3 } = { at: [0.075, 1.3, -0.152], size: [0.06, 0.075, 0.022], rot: [0.15, -0.25, 0.2] };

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
              const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
              return (await new GLTFLoader().loadAsync(MODEL_URL[kind])).scene;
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
      // An outline of even thickness: the shape pushed out along its normals, drawn inside out.
      const hull = (width: number) => {
        const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(colors.line), side: THREE.BackSide });
        const grow = width > 0 ? `transformed += normalize(normal) * ${width.toFixed(4)};` : `transformed *= ${(1 - width).toFixed(3)};`;
        m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n  ${grow}`); };
        // Shaders are cached by the hook's source, which is the same for every width: key them apart.
        m.customProgramCacheKey = () => `hull:${width}`;
        return m;
      };
      const hulls: THREE_NS.MeshBasicMaterial[] = [];
      // width > 0: push out along normals by that much; width < 0: scale up by -width (for stretched spheres).
      const addModelMesh = (mesh: THREE_NS.Mesh, muscle: Muscle | null, width = muscle ? 0.0035 : 0.006) => {
        mesh.geometry.computeVertexNormals();
        mesh.material = muscle ? toon(colors.muscle) : skinMat;
        const ink = hull(width);
        hulls.push(ink);
        mesh.add(new THREE.Mesh(mesh.geometry, ink));
        if (muscle) {
          mesh.userData.muscle = muscle;
          muscleMeshes.push(mesh);
        }
      };
      if (model) {
        const meshes: THREE_NS.Mesh[] = [];
        model.traverse((o) => { if ((o as THREE_NS.Mesh).isMesh) meshes.push(o as THREE_NS.Mesh); });
        for (const mesh of meshes) addModelMesh(mesh, MODEL_MUSCLE.find(([re]) => re.test(mesh.name))?.[1] ?? null);
        for (const sx of [1, -1]) {
          const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16));
          pad.position.set(UPPER_BACK.at[0] * sx, UPPER_BACK.at[1], UPPER_BACK.at[2]);
          pad.scale.set(...UPPER_BACK.size);
          pad.rotation.set(UPPER_BACK.rot[0], UPPER_BACK.rot[1] * sx, UPPER_BACK.rot[2] * sx);
          addModelMesh(pad, "upper_back", -0.06);
          model.add(pad);
        }
        model.scale.setScalar(MODEL_SCALE);
        figure.add(model);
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
          const fill = (m: Muscle) => ({ none: c.muscle, low: c.low, some: c.some, good: c.good, high: c.high })[weeklyBand(p[m])];
          for (const mesh of muscleMeshes) {
            const mat = mesh.material as THREE_NS.MeshToonMaterial;
            mat.color.set(fill(mesh.userData.muscle as Muscle));
            mat.emissive.set(c.pick);
            mat.emissiveIntensity = 0;
          }
          skinMat.color.set(c.skin);
          inkMat.color.set(c.line);
          for (const h of hulls) h.color.set(c.line);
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
          const hit = ray.intersectObjects(muscleMeshes, false)[0];
          if (hit) latest.current.onPick(hit.object.userData.muscle as Muscle);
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
