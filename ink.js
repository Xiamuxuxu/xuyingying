const $ = (s) => document.querySelector(s);
const all = (s) => [...document.querySelectorAll(s)];
const sections = all(".ink-zone"),
  steps = all(".rail a");
const ids = steps.map((a) => a.hash);
const material = ["纸面", "江上", "纸鹤", "星河", "灯火"];
const english = ["Paper", "River", "Crane", "Starlight", "Home"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const portal = $(".portal"),
  letters = $(".letters"),
  rail = $(".rail");
const scale = $("#scale"),
  shade = $(".shade");
const render = inkCamera($("#print"));
const count = ids.length;
const clamp = (x) => Math.max(0, Math.min(1, x));
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
let depth = Math.max(0, ids.indexOf(location.hash)),
  target = depth;
let active = -1,
  en = false,
  timer,
  frame = 0,
  previous = 0;
let jumping = false,
  lastPaint = -1;
const home = {};
const page = $(".page");
const texts = all("[data-en]");
for (const el of texts) el.dataset.zh = el.innerHTML;
// One viewport-sized translation layer. The original DOM keeps every hit
// target, the scroll gestures and keyboard focus, including inside the lens.
const translated = document.createElement("div");
translated.className = "peek-copy";
translated.inert = true;
translated.setAttribute("aria-hidden", "true");
const mirror = page.cloneNode(true);
mirror.querySelector("footer").remove();
translated.appendChild(mirror);

const copyOf = {};
for (const el of mirror.querySelectorAll("[id]")) {
  copyOf[el.id] = el;
  el.removeAttribute("id");
}
mirror.querySelectorAll("[data-open]").forEach((el) => el.removeAttribute("data-open"));
mirror.querySelector(".letters").removeAttribute("aria-live");
document.body.appendChild(translated);
const reflections = [...mirror.querySelectorAll(".ink-zone")];
const lens = { x: 0, y: 0, toX: 0, toY: 0, radius: 0, start: 0, fade: 0 };
const footer = page.querySelector("footer");
let lensFloor;
const links = [...page.querySelectorAll(":is(header, main) :is(a, button)")];
const mirroredLinks = [...mirror.querySelectorAll("a,button")];
links.forEach((link, i) => {
  link.addEventListener("pointerenter", () => mirroredLinks[i].classList.add("hovered"));
  link.addEventListener("pointerleave", () => mirroredLinks[i].classList.remove("hovered"));
});
function language() {
  document.documentElement.lang = en ? "en" : "zh-CN";
  translated.lang = en ? "zh-CN" : "en";
  texts.forEach((el) => (el.innerHTML = en ? el.dataset.en : el.dataset.zh));
  translated
    .querySelectorAll("[data-en]")
    .forEach((el) => (el.innerHTML = en ? el.dataset.zh : el.dataset.en));
  $("#language").textContent = copyOf.language.textContent = en ? "中" : "EN";
  $("#language").ariaLabel = en ? "切换中文" : "Switch to English";
  $("nav").ariaLabel = en ? "Navigation" : "主导航";
  $("#more").ariaLabel = en ? "Zoom in" : "放大";
  $("#less").ariaLabel = en ? "Zoom out" : "缩小";
  steps.forEach(
    (step, i) => (step.title = step.ariaLabel = (en ? english : material)[i] + " · " + magnification(i)),
  );
}
function magnification(z) {
  const log = z * 1.25;
  if (log > 6.99) {
    const exponent = Math.floor(log);
    const power = String(exponent).replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)]);
    return (10 ** (log - exponent)).toFixed(1) + "·10" + power + "×";
  }
  const n = 10 ** log;
  return n.toLocaleString("en-US", { maximumFractionDigits: n < 10 ? 2 : 0 }) + "×";
}
function labels() {
  const names = en ? english : material;
  $("#material").textContent = names[active];
  const hint = (isEnglish) =>
    active === 4 ? (isEnglish ? "Keep zooming" : "继续放大") : isEnglish ? "Scroll to zoom" : "滚动放大";
  $("#prompt").textContent = hint(en);
  $(".zoom-hint").ariaLabel = $("#prompt").textContent;
  portal.ariaLabel = (en ? "Zoom towards " : "放大至") + names[(active + 1) % count];
}
function reveal() {
  sections[active].classList.add("revealed");
}
function identify(i) {
  active = i;
  all('nav a[href^="#"],.rail a').forEach((a) => {
    if (a.hash === ids[i]) a.setAttribute("aria-current", "step");
    else a.removeAttribute("aria-current");
  });
  if (location.hash !== ids[i] && (!jumping || Math.round(target) % count === i))
    history.replaceState(null, "", ids[i]);
  labels();
  clearTimeout(timer);
  timer = setTimeout(reveal, reduced.matches ? 0 : 1800);
}
function layout() {
  // Each mirrored link is inert. Match both rows to the taller translation
  // so the underlying target stays aligned even if the title wraps.
  const rows = [...page.querySelectorAll(".post,.work-list > div")];
  const copies = [...mirror.querySelectorAll(".post,.work-list > div")];
  for (const row of [...rows, ...copies]) row.style.minHeight = "";
  const heights = rows.map((row, i) => Math.max(row.offsetHeight, copies[i].offsetHeight));
  rows.forEach((row, i) => (row.style.minHeight = copies[i].style.minHeight = heights[i] + "px"));
  for (const selector of [".work-list", ".posts"]) {
    const list = page.querySelector(selector), twin = mirror.querySelector(selector);
    twin.scrollTop = list.scrollTop;
  }
  const art = portal.getBoundingClientRect();
  home.x = art.left + art.width / 2;
  home.y = art.top + art.height / 2;
  home.unit = art.width / 700;
  lensFloor = footer.getBoundingClientRect().top;
  document.body.style.setProperty("--lens-floor", lensFloor + "px");
  for (const region of page.querySelectorAll("header,main")) {
    const box = region.getBoundingClientRect();
    region.style.setProperty("--region-x", box.left + "px");
    region.style.setProperty("--region-y", box.top + "px");
  }
  mirror.style.transform = "translateY(" + -window.scrollY + "px)";
  mirror.style.setProperty("--scroll-y", window.scrollY + "px");
  clearPeek();
  home.stacked = art.top >= letters.getBoundingClientRect().bottom - 1;
  shade.style.setProperty("--art-top", art.top + "px");
  shade.style.setProperty("--art-size", art.width + "px");
  lastPaint = -1;
  schedule();
}
function compose() {
  const phase = depth % count;
  const nearest = Math.round(depth) % count;
  if (nearest !== active) identify(nearest);
  const travel = depth - Math.round(depth);
  const crossing = smooth(0.28, 0.5, Math.abs(travel));
  // Keep the nearest letter readable even when the zoom stops between marks.
  shade.style.opacity = smooth(0, 0.26, Math.min(phase, count - phase));
  document.body.style.setProperty("--travel", -travel * crossing * 36 + "px");
  for (let i = 0; i < count; i++) {
    const current = active === i;
    if (sections[i].classList.contains("active") === current) continue;
    sections[i].classList.toggle("active", current);
    reflections[i].classList.toggle("active", current);
    sections[i].inert = !current;
  }
  $("#less").disabled = depth < 0.00001;
  const track = phase <= 4 ? phase : 4 * (1 - smooth(4, 5, phase));
  document.body.style.setProperty("--depth", track * 25 + "%");
  const value = magnification(depth);
  if (scale.textContent !== value) scale.textContent = value;
}
// The illustration has its own clock. Only changes in zoom can update
// typography, the scale or the progress rail.
let sceneTime = 0,
  blend = 0,
  currentChapter = -1,
  switched = false,
  nextArtTime = 0,
  lastTick = null;
let wakeTimer;
function schedule() {
  clearTimeout(wakeTimer);
  if (!frame) frame = requestAnimationFrame(draw);
}
function draw(now) {
  frame = 0;
  const dt = Math.min(50, now - previous || 16);
  previous = now;
  const diff = target - depth;
  const step = Math.min(Math.abs(diff) * (1 - Math.exp(-dt / (jumping ? 96 : 68))), dt * 0.0048);
  depth = reduced.matches || Math.abs(diff) < 0.00008 ? target : depth + Math.sign(diff) * step;
  const zoomChanged = depth !== lastPaint;
  if (zoomChanged) compose();
  const following = () => lens.x !== lens.toX || lens.y !== lens.toY;
  if (lens.radius > 0 && (following() || lens.fade < 1)) {
    const ease = 1 - Math.exp(-dt / 44);
    for (const [key, to] of [
      ["x", lens.toX],
      ["y", lens.toY],
    ]) {
      lens[key] += (to - lens[key]) * ease;
      if (Math.abs(to - lens[key]) < 0.25) lens[key] = to;
    }
    // Fade the original out before bringing in the translation. When the
    // lens is already open, soften only the text crossing its fixed rim.
    lens.fade = smooth(0, 420, now - lens.start);
    const lag = Math.hypot(lens.toX - lens.x, lens.toY - lens.y);
    const edge = Math.min(lens.radius * 0.4, lag * 4);
    const root = document.body.style;
    root.setProperty("--text-edge", edge + "px");
    root.setProperty("--original-alpha", 1 - smooth(0, 0.46, lens.fade));
    translated.classList.toggle("following", edge > 0);
    translated.style.setProperty("--lens-alpha", lens.fade);
    mirror.style.opacity = smooth(0.4, 1, lens.fade);
    root.setProperty("--lx", lens.x + "px");
    root.setProperty("--ly", lens.y + "px");
    root.setProperty("--lr", lens.radius + "px");
    document.body.classList.add("peeking");
  }
  const moving = depth !== target;
  const canPlay = !reduced.matches && !document.hidden && !$("dialog[open]");
  const chapter = Math.round(depth);
  // Match the illustration to the text change, including when zooming out.
  // Starting the clock here lets the accent continue through the easing tail.
  if (chapter !== currentChapter || reduced.matches) {
    switched = currentChapter !== -1 && !reduced.matches;
    currentChapter = chapter;
    sceneTime = blend = 0;
    lastTick = null;
  }
  if (canPlay) {
    if (lastTick !== null) sceneTime += (now - lastTick) / 1000;
    blend = clamp(blend + (moving ? -dt / 220 : dt / 320));
  }
  lastTick = canPlay ? now : null;
  if (zoomChanged || (canPlay && now >= nextArtTime)) {
    const delay = render(depth, home, !reduced.matches, sceneTime, blend, switched);
    lastPaint = depth;
    nextArtTime = now + delay;
  }
  if (moving || following() || (lens.radius > 0 && lens.fade < 1)) schedule();
  else if (canPlay) wakeTimer = setTimeout(schedule, Math.max(0, nextArtTime - performance.now() - 6));
}
function clearPeek() {
  lens.radius = 0;
  lens.fade = 0;
  lens.toX = lens.x;
  lens.toY = lens.y;
  document.body.classList.remove("peeking");
}
function seek(z, jump = true) {
  if ($("dialog[open]")) return;
  jumping = jump;
  target = Math.max(0, z);
  clearPeek();
  schedule();
}
function next() {
  seek(Math.floor(target + 0.00001) + 1);
}
portal.onclick = $(".zoom-hint").onclick = next;
$("#less").onclick = () => seek(Math.ceil(target - 0.00001) - 1);
$("#more").onclick = next;
page.querySelectorAll('a[href^="#"]').forEach(
  (a) =>
    (a.onclick = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      const n = ids.indexOf(a.hash);
      // Replay the opening wash from the signature or the first mark.
      if (n === 0 && active === 0 && depth === target) {
        depth = 0;
        currentChapter = -1;
        lastPaint = -1;
      }
      seek(n === 0 ? 0 : n + count * Math.floor(target / count));
    }),
);
window.addEventListener("hashchange", () => seek(ids.indexOf(location.hash)));
$("#language").onclick = () => {
  en = !en;
  language();
  labels();
  layout();
};
window.addEventListener("pointermove", (e) => {
  if (e.clientY >= lensFloor) {
    if (lens.radius) clearPeek();
    return;
  }
  if (
    reduced.matches ||
    e.pointerType === "touch" ||
    e.buttons ||
    $("dialog[open]") ||
    Math.abs(depth - target) > 0.01
  )
    return;
  lens.toX = e.clientX;
  lens.toY = e.clientY;
  if (!lens.radius) {
    lens.x = lens.toX;
    lens.y = lens.toY;
    lens.start = performance.now();
  }
  lens.radius = Math.min(155, innerWidth * 0.27, innerHeight * 0.32);
  schedule();
});
window.addEventListener(
  "pointerdown",
  (e) => {
    if (e.pointerType === "touch" || rail.contains(e.target)) clearPeek();
  },
  { passive: true },
);
window.addEventListener("keydown", clearPeek);
reduced.addEventListener("change", layout);
document.documentElement.addEventListener("pointerleave", clearPeek);
window.addEventListener("blur", clearPeek);
letters.addEventListener("pointerenter", () => {
  clearTimeout(timer);
  timer = setTimeout(reveal, 650);
});
letters.addEventListener("pointerdown", reveal);

// Keep all fractional deltas, including trackpad momentum. Navigation alone targets marks.
function canRead(dir, targetNode) {
  const list = targetNode?.closest?.(".work-list,.posts");
  if (list && list.scrollHeight > list.clientHeight + 1 &&
      (dir > 0 ? list.scrollTop + list.clientHeight < list.scrollHeight - 1 : list.scrollTop > 1)) return true;
  if ($("dialog[open]")) return true;
  const range = document.documentElement.scrollHeight - innerHeight;
  return range > 2 && (dir > 0 ? scrollY < range - 2 : scrollY > 2);
}
function nudge(delta) {
  // Catch the camera on reversal, without waiting for the old easing tail.
  const base = jumping || (target - depth) * delta < 0 ? depth : target;
  seek(base + delta, false);
}
window.addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey || e.metaKey || canRead(e.deltaY, e.target) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    nudge(
      (e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1)) /
        Math.max(680, innerHeight * 0.94),
    );
  },
  { passive: false },
);
let finger = null;
window.addEventListener(
  "touchstart",
  (e) => {
    finger = null;
    if ($("dialog[open]") || e.touches.length !== 1 || rail.contains(e.target)) return;
    const p = e.touches[0];
    finger = { x: p.clientX, y: p.clientY, started: false };
    clearPeek();
  },
  { passive: true },
);
window.addEventListener(
  "touchmove",
  (e) => {
    if (!finger || e.touches.length !== 1 || $("dialog[open]")) return;
    const p = e.touches[0],
      dy = finger.y - p.clientY;
    if (!finger.started && (Math.abs(dy) < 4 || Math.abs(dy) < Math.abs(p.clientX - finger.x))) return;
    if (canRead(dy, e.target)) {
      finger.y = p.clientY;
      return;
    }
    if (e.cancelable) e.preventDefault();
    finger.started = true;
    finger.y = p.clientY;
    nudge(dy / Math.max(290, innerHeight * 0.52));
  },
  { passive: false },
);
window.addEventListener("touchend", () => (finger = null));
window.addEventListener("touchcancel", () => (finger = null));
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || $("dialog[open]")) return;
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (e.key in keys) {
    if (canRead(keys[e.key], e.target)) return;
    e.preventDefault();
    nudge(keys[e.key] * 0.09);
  } else if (["Home", "End", "PageDown", "PageUp", "+", "-"].includes(e.key)) {
    e.preventDefault();
    if (e.key === "Home") seek(0);
    else if (e.key === "End") seek(Math.floor(target / count) * count + 4);
    else if (e.key === "PageDown" || e.key === "+") next();
    else $("#less").click();
  }
});
let drag = null;
rail.addEventListener("dragstart", (e) => e.preventDefault());
rail.onpointerdown = (e) => {
  if (e.button !== 0) return;
  const rect = $(".track").getBoundingClientRect();
  drag = { start: e.clientX, left: rect.left, width: rect.width, cycle: Math.floor(target / count) * count };
};
rail.onpointermove = (e) => {
  if (!drag || (!drag.moved && Math.abs(e.clientX - drag.start) < 4)) return;
  if (!drag.moved) rail.setPointerCapture(e.pointerId);
  drag.moved = true;
  seek(drag.cycle + clamp((e.clientX - drag.left) / drag.width) * 4, false);
};
rail.onpointerleave = () => {
  if (!drag?.moved) drag = null;
};
rail.onpointercancel = rail.onpointerup = () => (drag = null);
all("[data-open]").forEach(
  (btn) =>
    (btn.onclick = () => {
      clearPeek();
      target = depth;
      const d = document.getElementById(btn.dataset.open);
      d.showModal();
      d.scrollTop = 0;
      const strip = d.querySelector(".film");
      if (strip) strip.scrollLeft = 0;
    }),
);
all("dialog").forEach((d) => {
  d.addEventListener("close", schedule);
  d.querySelectorAll(".dismiss").forEach((btn) => (btn.onclick = () => d.close()));
  d.addEventListener("click", (e) => {
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
});
$("#copy").onclick = async () => {
  const email = $(".contact a");
  try {
    await navigator.clipboard.writeText(email.textContent);
    $("#copy").textContent = en ? "Copied" : "已复制";
    copyOf.copy.textContent = en ? "已复制" : "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(email);
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(range);
    $("#copy").textContent = en ? "Selected" : "已选中";
    copyOf.copy.textContent = en ? "已选中" : "Selected";
  }
  setTimeout(() => {
    $("#copy").textContent = en ? "Copy" : "复制";
    copyOf.copy.textContent = en ? "复制" : "Copy";
  }, 1900);
};
language();
layout();
identify(Math.round(depth) % count);
document.addEventListener("visibilitychange", schedule);
window.addEventListener("resize", layout);
window.addEventListener("scroll", layout, { passive: true });
document.fonts.ready.then(layout);
