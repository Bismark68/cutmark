// CUTMARK portfolio
// A card with data-video in index.html plays that file from this site and ignores its Vimeo link.
// For any other card, paste your Vimeo links (or just the numbers) here, in card order:
//   1 LAPO podcast clip, 2 sermon short (Fruitful), 3 NALA founder story, 4 video ad
// Any of these work: "123456789", "https://vimeo.com/123456789", "https://vimeo.com/123456789/abc123def0" (unlisted)
const VIMEO_IDS = ["https://vimeo.com/1256774670", "https://vimeo.com/1256774810", "https://vimeo.com/1258118028", ""];

// Reads an ID, a vimeo.com link or an unlisted link (with its privacy hash) into { id, hash }.
function parseVimeo(value) {
  const v = String(value || "").trim();
  const m = v.match(/(?:vimeo\.com\/(?:video\/)?)?(\d{6,})(?:[\/?](?:h=)?([0-9a-f]{6,}))?/i);
  return m ? { id: m[1], hash: m[2] || "" } : null;
}

const mons = [...document.querySelectorAll(".mon")];

// Only one monitor is "on air" at a time: the red tally marks what is live now.
function putOnAir(mon) {
  mons.forEach((m) => m.classList.toggle("is-live", m === mon));
  if (mon && mon.id) history.replaceState(null, "", "#" + mon.id);
}

// Load each clip's first moments only once its card is on screen, so a tap starts it quickly.
const nearby = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.preload = "metadata";
  nearby.unobserve(e.target);
}));

// Weak internet gets the "-lite" copy of each clip, decided up front where the browser can tell us.
const net = navigator.connection;
let lite = Boolean(net && (net.saveData || net.downlink < 1.5 || /2g|3g/.test(net.effectiveType)));
const clipSrc = (file) => (lite ? file.replace(".mp4", "-lite.mp4") : file);

// Small MP4 served from this site: no player to download. Tap plays, tap again pauses.
function addClip(mon, screen, picture) {
  const label = screen.getAttribute("aria-label");
  const video = document.createElement("video");
  video.className = "clip";
  video.playsInline = true;
  video.preload = "none";
  video.poster = screen.dataset.still;
  video.src = clipSrc(screen.dataset.video);
  picture.before(video);
  nearby.observe(video);

  const state = (name) => {
    screen.classList.toggle("is-loading", name === "loading");
    screen.classList.toggle("is-playing", name === "playing");
    screen.setAttribute("aria-label", name === "idle" ? label : label.replace("Play", "Pause"));
  };
  // Still stuck after 2 s: carry on from the same moment in the lite copy.
  let stuck;
  const rescue = () => {
    if (video.paused || video.src.endsWith("-lite.mp4")) return;
    lite = true;
    const at = video.currentTime;
    video.src = clipSrc(screen.dataset.video);
    video.currentTime = at;
    video.play().catch(() => state("idle"));
  };
  const watch = () => { clearTimeout(stuck); stuck = setTimeout(rescue, 2000); };
  video.addEventListener("waiting", () => { state("loading"); watch(); });
  video.addEventListener("playing", () => { clearTimeout(stuck); state("playing"); });
  video.addEventListener("pause", () => state("idle"));
  video.addEventListener("ended", () => { video.currentTime = 0; });

  screen.addEventListener("click", () => {
    putOnAir(mon);
    if (!video.paused) { video.pause(); return; }
    document.querySelectorAll("video.clip").forEach((v) => { if (v !== video) v.pause(); });
    if (video.error) video.load(); // connection dropped earlier: try again
    if (lite && video.currentTime === 0 && !video.src.endsWith("-lite.mp4")) video.src = clipSrc(screen.dataset.video);
    state("loading");
    watch();
    video.play().catch(() => state("idle"));
  });
}

mons.forEach((mon) => {
  const screen = mon.querySelector(".screen");
  const slot = Number(screen.dataset.slot);
  const vimeo = parseVimeo(VIMEO_IDS[slot] || screen.dataset.vimeoId);
  const id = vimeo ? vimeo.id : "";

  // a still from the real edit sits on every screen; the glare follows the pointer in the tilt
  if (screen.dataset.still) screen.insertAdjacentHTML("afterbegin", `<span class="still" style="background-image:url('${screen.dataset.still}')"></span>`);
  mon.querySelector(".tilt")?.insertAdjacentHTML("beforeend", '<span class="glare"></span>');

  if (!id && !screen.dataset.video) {
    // Empty slot with nothing to show yet: keep it off the public page (no "coming soon" filler).
    if (!screen.dataset.still) { mon.hidden = true; return; }
    // Real edit, Vimeo link not added yet: send people to watch it on TikTok instead of a dead button.
    const title = mon.querySelector("h3").textContent;
    screen.insertAdjacentHTML("beforeend", '<span class="nosignal has-still"><strong>Watch on TikTok ↗</strong></span>');
    screen.setAttribute("aria-label", "Watch on TikTok: " + title + " (opens in a new tab)");
    screen.addEventListener("click", () => { putOnAir(mon); window.open("https://www.tiktok.com/@cutmark.edits", "_blank", "noopener"); });
    return;
  }

  const picture = document.createElement("span");
  picture.className = "picture";
  screen.appendChild(picture);
  if (screen.dataset.video) { addClip(mon, screen, picture); return; }

  // Thumbnail for a sharp preview; the player itself loads only on tap (fast on mobile data).
  fetch("https://vimeo.com/api/oembed.json?width=640&url=" + encodeURIComponent("https://vimeo.com/" + id + (vimeo.hash ? "/" + vimeo.hash : "")))
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => { if (d && d.thumbnail_url) picture.style.backgroundImage = `url("${d.thumbnail_url}")`; })
    .catch(() => {});

  screen.addEventListener("click", () => {
    putOnAir(mon);
    if (screen.querySelector("iframe")) return;
    const iframe = document.createElement("iframe");
    iframe.src = `https://player.vimeo.com/video/${id}?${vimeo.hash ? "h=" + vimeo.hash + "&" : ""}autoplay=1&badge=0&byline=0&portrait=0&title=0&dnt=1`;
    iframe.allow = "autoplay; fullscreen; picture-in-picture";
    iframe.title = mon.querySelector("h3").textContent;
    picture.replaceWith(iframe);
  });
});

// Deep links: /#work-lapo opens the wall on that monitor.
const linked = location.hash && document.querySelector(location.hash + ".mon");
if (linked) {
  linked.classList.add("is-live");
  linked.scrollIntoView({ block: "center", inline: "start" });
}

// Portrait fallback: if the photo is missing, keep the monitor clean.
const portrait = document.querySelector(".program img");
if (portrait) portrait.addEventListener("error", () => { portrait.closest("picture").remove(); });

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const springEase = getComputedStyle(document.documentElement).getPropertyValue("--spring").trim() || "cubic-bezier(0.16, 1, 0.3, 1)";

// One red tally line glides to the current section's nav link.
// It always starts from where it is on screen right now, so a fast scroll redirects it mid-glide instead of jumping.
const links = [...document.querySelectorAll(".bar nav a")];
const navEl = document.querySelector(".bar nav");
const line = navEl && navEl.querySelector(".tally-line");
let liveHash = null, lineAnim = null;
function moveLine(link) {
  if (!line) return;
  const to = link
    ? `translateX(${link.offsetLeft}px) scaleX(${link.offsetWidth})`
    : `translateX(${line.style.transform ? new DOMMatrix(getComputedStyle(line).transform).m41 : 0}px) scaleX(0)`;
  const from = getComputedStyle(line).transform;
  if (lineAnim) lineAnim.cancel();
  line.style.transform = to;
  if (reduceMotion.matches || from === "none") return;
  lineAnim = line.animate([{ transform: from }, { transform: to }], { duration: 560, easing: springEase });
}
function setLive(hash) {
  if (hash === liveHash) return;
  liveHash = hash;
  let current = null;
  links.forEach((a) => { const on = a.getAttribute("href") === hash; a.classList.toggle("is-live", on); if (on) current = a; });
  moveLine(current);
}
window.addEventListener("resize", () => { const a = links.find((l) => l.classList.contains("is-live")); if (a && line) line.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth})`; });

if ("IntersectionObserver" in window) {
  // The wall: each monitor powers on as it enters view, left to right across a row.
  const wallIO = new IntersectionObserver((entries) => {
    const fresh = entries.filter((e) => e.isIntersecting).map((e) => e.target);
    fresh.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
      .forEach((m, i) => { m.style.setProperty("--d", `${Math.min(i, 3) * 90}ms`); m.classList.add("is-on"); wallIO.unobserve(m); });
  }, { threshold: 0.25 });
  mons.forEach((m) => wallIO.observe(m));

  // Run of show: the step in the middle of the screen is cued.
  const steps = [...document.querySelectorAll(".rundown li")];
  const cueIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) steps.forEach((s) => s.classList.toggle("is-cued", s === e.target)); });
  }, { rootMargin: "-40% 0px -45% 0px" });
  steps.forEach((s) => cueIO.observe(s));
} else {
  mons.forEach((m) => m.classList.add("is-on"));
}

if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) setLive("#" + e.target.id); });
  }, { rootMargin: "-45% 0px -50% 0px" });
  links.forEach((a) => { const t = document.querySelector(a.getAttribute("href")); if (t) io.observe(t); });
  window.addEventListener("scroll", () => {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) setLive("#contact");
    else if (window.scrollY < 200) setLive("");
  }, { passive: true });
}

// ---------- 3D tilt: the monitor follows the pointer like a real object (spring back on leave) ----------
if (!matchMedia("(pointer: coarse)").matches && !reduceMotion.matches) {
  mons.forEach((mon) => {
    const tilt = mon.querySelector(".tilt"); if (!tilt) return;
    let raf = 0;
    tilt.addEventListener("pointermove", (e) => {
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        tilt.style.transition = "transform .12s ease-out";
        tilt.style.transform = `rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 12}deg) translateZ(10px)`;
        tilt.style.setProperty("--gx", `${x * 100}%`); tilt.style.setProperty("--gy", `${y * 100}%`);
      });
    });
    tilt.addEventListener("pointerleave", () => { cancelAnimationFrame(raf); tilt.style.transition = ""; tilt.style.transform = ""; });
  });
}

// ---------- headings: words rise into place (GSAP), unsplit text stays the accessible name ----------
const splitEls = [...document.querySelectorAll(".split")];
function splitWords(el) {
  if (el.dataset.split) return;
  el.dataset.split = "1";
  el.setAttribute("aria-label", el.textContent.trim());
  el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="w" aria-hidden="true"><span>${w}</span></span>`).join(" ");
}
if (window.gsap && !reduceMotion.matches) {
  splitEls.forEach(splitWords);
  const rise = (el, delay = 0) => gsap.fromTo(el.querySelectorAll(".w > span"), { yPercent: 110 }, { yPercent: 0, duration: 0.9, ease: "expo.out", stagger: 0.045, delay });
  const hero = document.querySelector(".hero .split");
  if (hero) {
    rise(hero, 0.35);
    gsap.fromTo([".hero-sub", ".hero .actions"], { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.8, ease: "expo.out", stagger: 0.1, delay: 1.0 });
  }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { rise(e.target); io.unobserve(e.target); } }), { threshold: 0.6 });
  splitEls.filter((el) => el !== hero).forEach((el) => { gsap.set(el.querySelectorAll(".w > span"), { yPercent: 110 }); io.observe(el); });
}

// ---------- one smooth-scroll engine (Lenis), desktop only; native momentum on touch ----------
if (window.Lenis && !reduceMotion.matches && !matchMedia("(pointer: coarse)").matches) {
  const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 });
  const tick = (t) => { lenis.raf(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
    const target = document.querySelector(a.getAttribute("href"));
    if (target) {
      e.preventDefault();
      lenis.scrollTo(target, { offset: -60, duration: 1.4 });
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
      history.replaceState(null, "", a.getAttribute("href"));
    }
  }));
}

// Safety net: if the 3D studio has not started within 4 s (blocked script, old device), show the still poster.
setTimeout(() => { if (!document.documentElement.classList.contains("webgl")) document.documentElement.classList.add("no-webgl"); }, 4000);

// ---------- Copy email: works even where mailto: doesn't launch (Instagram / TikTok in-app browsers) ----------
const toast = document.querySelector(".toast");
let toastTimer = 0;
function showToast(msg) {
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("is-shown");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-shown"), 2200);
}
function legacyCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
  ta.remove(); return ok;
}
document.querySelectorAll(".copy-email").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const text = btn.dataset.copy;
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = legacyCopy(text); }
    showToast(ok ? "Copied: " + text : "Copy blocked here. The email is " + text);
  });
});
