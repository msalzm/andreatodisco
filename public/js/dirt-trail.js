// Crumbs of soil come loose from the underside of the anchor on the hero photo
// while the visitor moves the mouse (or drags a finger).
(() => {
  const SOIL = ["#4a3a2c", "#5b4636", "#6e5440", "#7a5c45", "#8b6b4f", "#a68a6d"];
  const PEBBLE = ["#9c8468", "#b29a7c", "#7d6a55"];

  const GRAVITY = 1100;     // px/s²
  const TRICKLE_EVERY = [500, 1800]; // ms between little bursts
  const LOOSE_PER_SEC = 7;  // single crumbs in between bursts

  const canvas = document.createElement("canvas");
  canvas.className = "dirt-crumbs";
  canvas.setAttribute("aria-hidden", "true");
  // Styled here rather than in the CSS: if the canvas ever renders without
  // these (e.g. a stale cached stylesheet), it sits in the page at its full
  // pixel size and makes the page scroll. Above the photo, below the nav/title.
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;display:block;" +
    "pointer-events:none;z-index:1;mix-blend-mode:multiply;";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  // ---------------------------------------------------------------------------
  // Photo geometry
  //
  // For each photo: its pixel size and the outline of the anchor's underside in
  // 0–1 image coordinates (traced from the photo; redo it if a photo changes).
  // The narrow set must match the image the CSS swaps in at ≤1024px.
  const photo = document.querySelector(".hero-img");
  const narrow = matchMedia("(max-width: 1024px)");
  const PHOTOS = {
    wide: {
      size: [3075, 1684],
      drip: [[.1688,.6388],[.1854,.6768],[.2021,.7072],[.2188,.7338],[.2354,.749],[.2521,.7643],[.2687,.7757],[.2854,.7833],[.3021,.7909],[.3187,.7985],[.3354,.8061],[.3521,.8137],[.3688,.8213],[.3854,.8251],[.4021,.8327],[.4188,.8441],[.4354,.8517],[.4521,.8669],[.4688,.8745],[.4854,.8897],[.5021,.9354],[.5188,.8783],[.5354,.8669],[.5521,.8631],[.5687,.8479],[.5854,.8365],[.6021,.8289],[.6188,.8175],[.6354,.8289],[.6521,.8099],[.6687,.7985],[.6854,.7947],[.7021,.7833],[.7188,.8099],[.7354,.7681],[.7521,.7529],[.7688,.7338],[.7854,.711],[.8021,.6806],[.8187,.6426]],
    },
    narrow: {
      size: [3070, 3977],
      drip: [[.1667,.8197],[.1833,.8348],[.2,.8476],[.2167,.8584],[.2333,.867],[.25,.8734],[.2667,.8777],[.2833,.8798],[.3,.8841],[.3167,.8863],[.3333,.8884],[.35,.8927],[.3667,.897],[.3833,.8991],[.4,.9056],[.4167,.9056],[.4333,.912],[.45,.9206],[.4667,.9185],[.4833,.927],[.5,.9464],[.5167,.9227],[.5333,.9206],[.55,.9142],[.5667,.9142],[.5833,.9142],[.6,.9056],[.6167,.897],[.6333,.8991],[.65,.8906],[.6667,.8863],[.6833,.8841],[.7,.8798],[.7167,.8927],[.7333,.8755],[.75,.867],[.7667,.8605],[.7833,.8498],[.8,.8369],[.8167,.8219]],
    },
  };
  let place = null; // where the photo lands on screen, mirroring object-fit: cover

  const currentPhoto = () => (narrow.matches ? PHOTOS.narrow : PHOTOS.wide);

  // Turn a computed object-position component ("45%", "center", "12px") into a 0–1 fraction.
  function posFraction(v, free) {
    if (v.endsWith("%")) return parseFloat(v) / 100;
    if (v === "left" || v === "top") return 0;
    if (v === "right" || v === "bottom") return 1;
    if (v.endsWith("px") && free) return parseFloat(v) / free;
    return 0.5;
  }

  function layout() {
    if (!photo) { place = null; return; }
    const [iw, ih] = currentPhoto().size;
    const r = photo.getBoundingClientRect();
    const scale = Math.max(r.width / iw, r.height / ih);
    const w = iw * scale;
    const h = ih * scale;
    const [px = "50%", py = "50%"] = getComputedStyle(photo).objectPosition.split(" ");
    place = {
      x: r.left + (r.width - w) * posFraction(px, r.width - w),
      y: r.top + (r.height - h) * posFraction(py, r.height - h),
      w,
      h,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }
  resize();
  addEventListener("resize", resize);

  // ---------------------------------------------------------------------------
  // Crumbs falling off the anchor

  const crumbs = [];
  const trickles = [];
  let nextTrickle = 0;

  // Crumbs only come loose while the pointer moves; faster movement shakes
  // more loose. `shake` jumps up on movement and dies down within ~half a second.
  let shake = 0;
  let lastPointer = null;
  addEventListener("pointermove", (e) => {
    if (lastPointer) {
      const d = Math.hypot(e.clientX - lastPointer.x, e.clientY - lastPointer.y);
      shake = Math.min(1, shake + d / 150);
    }
    lastPointer = { x: e.clientX, y: e.clientY };
  });

  // Size relative to how big the anchor is on screen.
  const unit = () => (place ? Math.min(1.5, Math.max(0.6, place.w / 1400)) : 1);

  function dripPoint() {
    const [u, v] = pick(currentPhoto().drip);
    return { x: place.x + u * place.w, y: place.y + v * place.h };
  }

  function spawnCrumb(at, big) {
    // Mostly fine grains, with the odd bigger chunk (the power skews toward small).
    const s = unit() * (big ? rand(2.2, 3.4) : rand(0.4, 1) + Math.random() ** 4 * 3);
    const n = 5 + ((Math.random() * 3) | 0);
    const shape = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const r = s * rand(0.6, 1.1);
      shape.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    crumbs.push({
      x: at.x + rand(-2, 2) * unit(),
      y: at.y - rand(0, 2),
      vx: rand(-12, 12),
      vy: rand(0, 25),
      rot: rand(0, Math.PI * 2),
      vr: rand(-6, 6),
      shape,
      c: big ? pick(PEBBLE) : pick(SOIL),
    });
  }

  function updateCrumbs(now, dt) {
    shake *= Math.exp(-dt * 5);
    if (!place) return;

    // While the cursor moves, now and then a little clump breaks loose and trickles down.
    if (shake > 0.25 && now >= nextTrickle) {
      trickles.push({ at: dripPoint(), left: (4 + Math.random() * 12 * shake) | 0, next: now });
      nextTrickle = now + rand(...TRICKLE_EVERY) / (0.5 + shake);
    }
    for (let i = trickles.length - 1; i >= 0; i--) {
      const t = trickles[i];
      if (now < t.next) continue;
      spawnCrumb(t.at, Math.random() < 0.08);
      t.next = now + rand(15, 70);
      if (--t.left <= 0) trickles.splice(i, 1);
    }
    // Single crumbs in between.
    if (Math.random() < LOOSE_PER_SEC * shake * dt) spawnCrumb(dripPoint(), false);

    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i];
      c.vy += GRAVITY * dt;
      c.vx *= 1 - 0.8 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      if (c.y > innerHeight + 20) crumbs.splice(i, 1);
    }
  }

  function drawCrumbs() {
    for (const c of crumbs) {
      const cos = Math.cos(c.rot);
      const sin = Math.sin(c.rot);
      ctx.fillStyle = c.c;
      ctx.beginPath();
      c.shape.forEach(([px, py], i) => {
        const x = c.x + px * cos - py * sin;
        const y = c.y + px * sin + py * cos;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }

  // ---------------------------------------------------------------------------

  let prev = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000); // clamp after a hidden tab
    prev = now;

    updateCrumbs(now, dt);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    drawCrumbs();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
