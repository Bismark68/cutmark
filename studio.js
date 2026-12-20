// CUTMARK studio: one persistent real-time 3D broadcast studio, conducted by native scroll.
// World bible: studio black set, glossy floor, graphite monitors showing real CUTMARK edits,
// one program monitor with the host on air, red tally lamp, tungsten key beams with dust,
// gaffer-tape floor marks for the run of show. Red is only the tally (what is live).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const canvas = document.getElementById("studio");
const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const coarse = matchMedia("(pointer: coarse)").matches;

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
if (!canvas || reduce || !webglOK()) {
  root.classList.add("no-webgl");
} else {
  try { boot(); } catch (err) { console.warn("studio fallback:", err); root.classList.add("no-webgl"); }
}

function boot() {
  const mobile = () => innerWidth < 820;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile() ? 1.4 : 1.75));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040404);
  scene.fog = new THREE.FogExp2(0x040404, 0.055);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.18;

  const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 80);
  const loader = new THREE.TextureLoader();
  const tex = (src) => { const t = loader.load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

  // ---------------- materials ----------------
  const graphite = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.42, metalness: 0.65 });
  const graphiteDark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.6, metalness: 0.4 });
  const tallyMat = new THREE.MeshStandardMaterial({ color: 0x220303, emissive: 0xff2a1f, emissiveIntensity: 0, roughness: 0.3 });

  // ---------------- floor: glossy studio floor ----------------
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(40, 64),
    new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.22, metalness: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // soft contact shadows (radial gradient decal) under objects
  const shadowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, "rgba(0,0,0,.85)"); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();
  const contact = (x, z, w, d) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.005, z); scene.add(m);
  };

  // ---------------- monitors ----------------
  const screens = [];           // { mesh, mat, base, delay, slot }
  function labelTexture(left, right) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 64; const g = c.getContext("2d");
    g.fillStyle = "#141416"; g.fillRect(0, 0, 512, 64);
    g.font = "700 26px Archivo, Arial, sans-serif"; g.fillStyle = "#a3a3a8"; g.textBaseline = "middle";
    g.fillText(left.toUpperCase(), 22, 33);
    g.fillStyle = "#f3f2ef"; g.textAlign = "right"; g.fillText(right, 490, 33);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function monitor({ w, h, src, label, x, y, z, ry, delay, slot }) {
    const g = new THREE.Group();
    const bezel = new THREE.Mesh(new RoundedBoxGeometry(w + 0.12, h + 0.12, 0.09, 3, 0.03), graphite);
    g.add(bezel);
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex(src), emissiveIntensity: 0, roughness: 0.25, metalness: 0 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    screen.position.z = 0.047; g.add(screen);
    if (label) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, (w + 0.12) / 8), new THREE.MeshBasicMaterial({ map: labelTexture(label[0], label[1]) }));
      strip.position.set(0, -h / 2 - 0.06 - (w + 0.12) / 16, 0.046); g.add(strip);
      const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, (w + 0.12) / 8, 0.09), graphite);
      back.position.set(0, strip.position.y, 0); g.add(back);
    }
    // stand
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, y - h / 2, 12), graphiteDark);
    pole.position.y = -(y - h / 2) / 2 - h / 2 - (label ? (w + 0.12) / 8 : 0); g.add(pole);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.03, 24), graphiteDark);
    foot.position.y = -y + 0.015; g.add(foot);
    g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    contact(x, z, w * 1.1, 0.8);
    screens.push({ mesh: screen, mat, base: 1, delay, slot, group: g, hover: 0 });
    return g;
  }

  // the wall: an arc of real edits behind the program monitor
  const wallSet = [
    ["assets/studio/kasapreko.webp", ["Podcast clip", "0:07"]],
    ["assets/studio/katana.webp", ["Motion graphics", "0:06"]],
    ["assets/studio/lapo.webp", ["Podcast clip", "0:32"], 0],
    ["assets/studio/portfolio.webp", ["Showcase reel", "0:31"], 1],
    ["assets/studio/staff.webp", ["Founder clip", "0:25"]],
    ["assets/studio/jackma.webp", ["Talking head", "0:07"], 2],
    ["assets/studio/rawedit.webp", ["Raw / edited", "0:07"]],
    ["assets/studio/kinetic.webp", ["Kinetic type", "0:07"], 3],
  ];
  const R = 7.2, cz = -1.2;
  wallSet.forEach(([src, label, slot], i) => {
    const a = THREE.MathUtils.degToRad(-56 + (112 / (wallSet.length - 1)) * i);
    const x = Math.sin(a) * R, z = cz - Math.cos(a) * R;
    monitor({ w: 1.2, h: 2.13, src, label, x, y: 1.75, z, ry: -a, delay: 0.55 + i * 0.07, slot });
  });

  // program monitor: the host on air
  const program = monitor({ w: 1.9, h: 2.375, src: "assets/studio/program.webp", label: ["Cam 1 · Program", "On air"], x: 0, y: 1.85, z: -1.4, ry: 0, delay: 0.2 });
  const tally = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.1, 0.1, 2, 0.02), tallyMat);
  tally.position.set(0.78, 1.32, 0.02); program.add(tally);
  const tallyLight = new THREE.PointLight(0xff2a1f, 0, 3.2, 2);
  tallyLight.position.set(0.78, 1.45, 0.3); program.add(tallyLight);

  // ---------------- light rig: tungsten key beams with dust ----------------
  const ambient = new THREE.HemisphereLight(0x8a8a9a, 0x050505, 0.06); scene.add(ambient);
  const key = new THREE.SpotLight(0xffe2c4, 0, 22, THREE.MathUtils.degToRad(24), 0.55, 1.6);
  key.position.set(-2.6, 6.2, 2.6); key.target.position.set(0, 1.4, -1.4); scene.add(key, key.target);
  const rim = new THREE.SpotLight(0xc8d4ff, 0, 22, THREE.MathUtils.degToRad(30), 0.7, 1.6);
  rim.position.set(3.4, 5.8, -5.5); rim.target.position.set(0, 1.4, -1.4); scene.add(rim, rim.target);

  const beamMat = (opacity) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOpacity: { value: 0 }, uMax: { value: opacity }, uColor: { value: new THREE.Color(0xffd9b0) } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ vY = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); float a = edge * pow(vY, 1.4) * uOpacity; gl_FragColor = vec4(uColor, a); }`,
  });
  const beams = [];
  function fixture(pos, target, maxOp) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 20, 1, true), graphiteDark);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    const grp = new THREE.Group(); grp.add(can); lens.position.y = -0.21; lens.rotation.x = Math.PI / 2; grp.add(lens);
    grp.position.copy(pos); grp.lookAt(target); grp.rotateX(Math.PI / 2); scene.add(grp);
    const len = pos.distanceTo(target);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.7, len, 32, 1, true), beamMat(maxOp));
    cone.geometry.translate(0, -len / 2, 0);
    const holder = new THREE.Group(); holder.position.copy(pos); holder.lookAt(target); holder.rotateX(-Math.PI / 2); holder.add(cone); scene.add(holder);
    beams.push({ lens: lens.material, mat: cone.material, max: maxOp });
  }
  fixture(new THREE.Vector3(-2.6, 6.2, 2.6), new THREE.Vector3(0, 0.2, -1.4), 0.16);
  fixture(new THREE.Vector3(3.4, 5.8, -5.5), new THREE.Vector3(0.4, 0.2, -2.6), 0.10);
  fixture(new THREE.Vector3(-5.5, 6.0, -6.5), new THREE.Vector3(-3.6, 0.2, -6.8), 0.08);

  // dust in the beams
  const dustCount = mobile() ? 260 : 650;
  const dustPos = new Float32Array(dustCount * 3), dustSeed = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 7; dustPos[i * 3 + 1] = Math.random() * 5.5; dustPos[i * 3 + 2] = -1.5 + (Math.random() - 0.5) * 7;
    dustSeed[i] = Math.random() * 100;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("seed", new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: renderer.getPixelRatio() } },
    vertexShader: `attribute float seed; uniform float uTime; uniform float uPx; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y + uTime*0.06 + seed, 5.5); p.x += sin(uTime*0.25+seed)*0.15; p.z += cos(uTime*0.2+seed*1.3)*0.15;
        vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = (1.2+fract(seed)*1.8)*uPx*(6.0/-mv.z);
        vA = smoothstep(0.0,0.8,p.y)*smoothstep(5.5,3.5,p.y); }`,
    fragmentShader: `uniform float uOpacity; varying float vA; void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*vA*uOpacity; gl_FragColor = vec4(1.0,0.9,0.78,a*0.55); }`,
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  // ---------------- floor marks (run of show) ----------------
  const marks = [];
  function markTexture(n) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    g.translate(128, 128); g.rotate(-0.06);
    g.fillStyle = "rgba(236,234,226,0.92)";
    g.fillRect(-100, -14, 200, 28); g.fillRect(-14, -100, 28, 200);       // gaffer tape cross
    g.fillStyle = "#050505"; g.font = "900 54px Archivo, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(String(n), 0, 2);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  [[-1.6, 1.4], [0.1, 2.1], [1.8, 1.3]].forEach(([x, z], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshStandardMaterial({ map: markTexture(i + 1), transparent: true, roughness: 0.8, emissive: 0xffffff, emissiveMap: markTexture(i + 1), emissiveIntensity: 0.02 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = (i - 1) * 0.25; m.position.set(x, 0.008, z); scene.add(m);
    marks.push(m.material);
  });

  // ---------------- post: bloom on screens + tally ----------------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.42, 0.55, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------------- cinematography: chapter ledger ----------------
  // desktop places the program monitor right of the headline; mobile frames it above the copy.
  const chapters = [
    { d: { p: [-3.3, 1.8, 4.3], t: [-2.35, 1.72, -1.4], f: 34 }, m: { p: [0, 2.0, 6.4], t: [0, 0.55, -1.4], f: 50 } }, // on air
    { d: { p: [3.4, 1.55, 0.4], t: [-2.4, 1.95, -7.4], f: 44 }, m: { p: [2.6, 1.9, 0.6], t: [-1.4, 2.5, -8], f: 60 } },  // the wall
    { d: { p: [-1.4, 6.4, 5.6], t: [-1.0, 0.2, 1.5], f: 38 },   m: { p: [0, 7.4, 5.6], t: [0, 0.2, 1.2], f: 52 } },     // floor marks
    { d: { p: [-5.2, 2.6, 3.4], t: [0.3, 1.6, -3.2], f: 38 },  m: { p: [-3.4, 2.8, 5.4], t: [0.3, 1.7, -3], f: 54 } }, // angle
    { d: { p: [0.6, 3.0, 10.5], t: [0, 1.7, -3.2], f: 34 },    m: { p: [0, 3.4, 13], t: [0, 2.2, -3.2], f: 50 } },     // wide shot
  ];
  const lerp = THREE.MathUtils.lerp;
  const ease = (t) => t * t * (3 - 2 * t);
  const P = new THREE.Vector3(), T = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  // phones: the opening shot is fitted to the space above the headline, measured on the real screen,
  // so short in-app browsers and enlarged system text never put the copy over the monitor.
  const heroCopy = document.querySelector(".hero-copy"), bar = document.querySelector(".bar");
  const fit = { fov: 50, shift: 0 };
  const PROG = { cy: 1.72, h: 2.75, w: 2.02, d: 7.8 }; // program monitor incl. bezel + label strip, distance from the phone pose
  function measureFit() {
    if (!mobile() || !heroCopy) { fit.shift = 0; return; }
    const W = innerWidth, H = innerHeight;
    const top = (bar ? bar.getBoundingClientRect().bottom : 0) + 10;
    const bottom = Math.min(H, heroCopy.getBoundingClientRect().top + scrollY - 14);
    const avail = Math.max(110, bottom - top);
    const byHeight = (PROG.h * H) / (2 * PROG.d * avail);
    const byWidth = (PROG.w * H) / (2 * PROG.d * 0.78 * W);
    fit.fov = THREE.MathUtils.clamp((2 * Math.atan(Math.max(byHeight, byWidth)) * 180) / Math.PI, 30, 85);
    fit.shift = H / 2 - (top + Math.max(top + 110, bottom)) / 2; // px; positive lifts the picture
  }
  measureFit();
  addEventListener("resize", measureFit);
  if (document.fonts) document.fonts.ready.then(measureFit);
  if (window.ResizeObserver && heroCopy) new ResizeObserver(measureFit).observe(heroCopy);
  function pose(i) {
    if (!mobile()) return chapters[i].d;
    if (i === 0) return { p: chapters[0].m.p, t: [0, PROG.cy, -1.4], f: fit.fov };
    return chapters[i].m;
  }
  function setCamera(progress) {
    const i = Math.floor(progress), j = Math.min(i + 1, chapters.length - 1), t = ease(progress - i);
    const a = pose(Math.min(i, chapters.length - 1)), b = pose(j);
    P.copy(tmpA.fromArray(a.p)).lerp(tmpB.fromArray(b.p), t);
    T.copy(tmpA.fromArray(a.t)).lerp(tmpB.fromArray(b.t), t);
    camera.fov = lerp(a.f, b.f, t);
    const arc = Math.sin(Math.PI * t);
    P.y += arc * 1.4; P.z += arc * 2.6;
  }

  // ---------------- input: pointer parallax + monitor hover ----------------
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, ndc: new THREE.Vector2(-2, -2) };
  if (!coarse) {
    addEventListener("pointermove", (e) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1;
      pointer.ndc.set(pointer.x, -pointer.y);
    }, { passive: true });
  }
  const ray = new THREE.Raycaster();

  // ---------------- going live: the intro ----------------
  const live = { lights: 0, screens: 0, tally: 0, dolly: 1 };
  const start = performance.now();
  root.classList.add("webgl");
  if (window.gsap) {
    const tl = gsap.timeline({ delay: 0.15 });
    tl.to(live, { lights: 1, duration: 1.4, ease: "power2.out" }, 0)
      .to(live, { screens: 1, duration: 1.6, ease: "none" }, 0.1)
      .to(live, { tally: 1, duration: 0.35, ease: "steps(3)" }, 1.15)
      .to(live, { dolly: 0, duration: 2.4, ease: "expo.out" }, 0);
  } else { Object.assign(live, { lights: 1, screens: 1, tally: 1, dolly: 0 }); }

  // ---------------- conductor + loop ----------------
  let scrollState = { smooth: 0 };
  const sections = document.querySelectorAll("[data-cam]");
  if (window.createScrollConductor && sections.length) {
    const conductor = window.createScrollConductor({ sections, damping: 4.2, reducedMotion: false, onUpdate(s) { scrollState = s; } });
    conductor.start();
  }

  let visible = true, last = performance.now();
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) { last = performance.now(); requestAnimationFrame(frame); } });

  function frame(now) {
    if (!visible) return;
    const dt = Math.min((now - last) / 1000, 1 / 30); last = now;
    const time = (now - start) / 1000;

    // camera
    setCamera(Math.max(0, Math.min(chapters.length - 1, scrollState.smooth || 0)));
    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-3 * dt));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-3 * dt));
    camera.position.copy(P).add(tmpA.set(pointer.sx * 0.35, -pointer.sy * 0.18, live.dolly * 2.2));
    camera.lookAt(T);
    const openW = mobile() ? 1 - Math.min(1, Math.max(0, scrollState.smooth || 0)) : 0;
    if (openW > 0 && fit.shift) camera.setViewOffset(innerWidth, innerHeight, 0, fit.shift * openW, innerWidth, innerHeight);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    camera.updateProjectionMatrix();

    // light rig
    key.intensity = 38 * live.lights; rim.intensity = 18 * live.lights;
    beams.forEach((b) => { b.mat.uniforms.uOpacity.value = b.max * live.lights * (0.92 + Math.sin(time * 1.3) * 0.04); });
    dustMat.uniforms.uTime.value = time; dustMat.uniforms.uOpacity.value = live.lights;

    // screens power on in sequence, with a small flicker
    ray.setFromCamera(pointer.ndc, camera);
    const hit = coarse ? null : ray.intersectObjects(screens.map((s) => s.mesh))[0];
    screens.forEach((s) => {
      const k = THREE.MathUtils.clamp((live.screens * 1.6 - s.delay) / 0.35, 0, 1);
      const flick = k > 0 && k < 1 ? (Math.sin(time * 90 + s.delay * 40) > 0 ? 1 : 0.35) : 1;
      const target = hit && hit.object === s.mesh ? 1 : 0;
      s.hover += (target - s.hover) * (1 - Math.exp(-10 * dt));
      // opening shot: the program monitor is the star, the wall sits back until the camera reaches it
      const sm = scrollState.smooth || 0;
      const isProgram = s.slot === undefined && s.delay === 0.2;
      const focus = isProgram
        ? Math.max(0.28, 1 - Math.min(1, sm) * 0.72, 0.6 * Math.min(1, Math.max(0, sm - 3)))
        : 0.32 + 0.68 * Math.min(1, sm);
      s.mat.emissiveIntensity = k * flick * focus * (0.95 + s.hover * 0.35);
      s.mesh.scale.y = 0.02 + 0.98 * (k < 0.4 ? k / 0.4 : 1);
    });
    canvas.style.cursor = hit && hit.object && screens.find((s) => s.mesh === hit.object && s.slot !== undefined) ? "pointer" : "";

    // tally lamp
    const t = live.tally * (0.9 + Math.sin(time * 2.2) * 0.1);
    tallyMat.emissiveIntensity = 3.2 * t; tallyLight.intensity = 2.4 * t;

    // floor marks warm up near the process chapter; the cued one glows
    const near = 1 - Math.min(1, Math.abs((scrollState.smooth || 0) - 2));
    const cued = Number(document.querySelector(".rundown li.is-cued")?.dataset.mark ?? -1);
    marks.forEach((m, i) => { const goal = 0.02 + near * (i === cued ? 0.9 : 0.25); m.emissiveIntensity += (goal - m.emissiveIntensity) * (1 - Math.exp(-6 * dt)); });

    composer.render(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // clicking a wall monitor that has a matching card scrolls to it and puts it on air
  canvas.addEventListener("click", () => {
    const hit = ray.intersectObjects(screens.map((s) => s.mesh))[0];
    const s = hit && screens.find((x) => x.mesh === hit.object);
    if (s && s.slot !== undefined) {
      const card = document.querySelectorAll(".mon")[s.slot];
      if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); card.querySelector(".screen")?.click(); }
    }
  });

  addEventListener("resize", () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile() ? 1.4 : 1.75));
    renderer.setSize(innerWidth, innerHeight, false);
    composer.setSize(innerWidth, innerHeight);
    bloom.setSize(innerWidth / 2, innerHeight / 2);
    camera.aspect = innerWidth / innerHeight;
  });

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); root.classList.add("no-webgl"); });
}
