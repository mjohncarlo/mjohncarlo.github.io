// Pencil-sketch page scrollbar.
// Replaces the native scrollbar on devices with a fine pointer (mouse/trackpad).
// Wheel, keyboard and touch scrolling stay native; this only draws the bar and
// handles dragging the thumb or clicking the track.

const fine = window.matchMedia("(pointer: fine)");
const SCALE = 1; // 1 drawing unit = 1px; the bar is 16 units wide
const WIDTH = 16 * SCALE;
const MIN_THUMB = 44;

/* ---------- drawing helpers (16-unit-wide coordinate space) ---------- */

const f = (n) => (+n).toFixed(2);

function rng(seed) {
    let s = seed;
    return () => {
        s |= 0;
        s = (s + 0x6d2b79f5) | 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const jitter = (points, amount, r) => points.map(([x, y]) => [x + (r() - 0.5) * amount, y + (r() - 0.5) * amount]);

// Catmull-Rom spline through the points, as an SVG path.
function curve(p, closed) {
    const n = p.length;
    const at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    const segments = closed ? n : n - 1;
    for (let i = 0; i < segments; i++) {
        const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
        d += ` C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
    }
    return d + (closed ? "Z" : "");
}

function line(x1, y1, x2, y2, steps, amount, r) {
    const p = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        p.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
    return curve(jitter(p, amount, r));
}

function pill(cx, w, y0, h, step) {
    const r = w / 2, top = y0 + r, bottom = Math.max(top + 0.1, y0 + h - r), p = [], rad = Math.PI / 180;
    for (let a = 180; a <= 360; a += 30) p.push([cx + r * Math.cos(a * rad), top + r * Math.sin(a * rad)]);
    for (let y = top + step; y < bottom - step / 2; y += step) p.push([cx + r, y]);
    for (let a = 30; a < 180; a += 30) p.push([cx + r * Math.cos(a * rad), bottom + r * Math.sin(a * rad)]);
    p.push([cx - r, bottom]);
    for (let y = bottom - step; y > top + step / 2; y -= step) p.push([cx - r, y]);
    return p;
}

const stroke = (width, opacity) =>
    `fill="none" stroke="currentColor" stroke-width="${width}" stroke-opacity="${opacity}" stroke-linecap="round" stroke-linejoin="round"`;

// Paper-grain filter that breaks strokes up like graphite.
const grain = (id, h, opacity) =>
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-6" y="-8" width="28" height="${f(h + 16)}"><feTurbulence type="fractalNoise" baseFrequency="1.5" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 ${opacity}" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;

function trackArt(h) {
    const r = rng(13);
    return `${grain("sketch-track-grain", h, -0.6)}<g filter="url(#sketch-track-grain)"><path d="${line(8, 2, 8.4, h - 2, Math.ceil(h / 16), 1.4, r)}" ${stroke(0.6, 0.35)}/><path d="${line(7.5, 6, 8, h - 6, Math.ceil(h / 22), 1.2, r)}" ${stroke(0.45, 0.2)}/></g>`;
}

function thumbArt(h) {
    const r = rng(14);
    const passes = [0.85, 0.6, 0.42]
        .map((o) => `<path d="${curve(jitter(pill(8 + (r() - 0.5) * 0.9, 10 + (r() - 0.5) * 1.2, 1.5 + (r() - 0.5), h - 3, 6), 1.1, r), true)}" ${stroke(0.7, o)}/>`)
        .join("");
    return `${grain("sketch-thumb-grain", h, -0.5)}<path d="${curve(jitter(pill(8, 10, 1.5, h - 3, 6), 0.6, r), true)}" fill="currentColor" fill-opacity="0.07"/><g filter="url(#sketch-thumb-grain)">${passes}</g>`;
}

const svg = (px, inner) =>
    `<svg width="${WIDTH}" height="${f(px)}" viewBox="0 0 16 ${f(px / SCALE)}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${inner}</svg>`;

/* ---------- the bar ---------- */

const root = document.documentElement;
const bar = document.createElement("div");
bar.className = "sketch-scrollbar";
bar.setAttribute("aria-hidden", "true");
bar.innerHTML = '<div class="sketch-scrollbar-track"></div><div class="sketch-scrollbar-thumb"><div class="sketch-scrollbar-art"></div></div>';
const track = bar.querySelector(".sketch-scrollbar-track");
const thumb = bar.querySelector(".sketch-scrollbar-thumb");
const art = bar.querySelector(".sketch-scrollbar-art");

let trackHeight = -1;
let thumbHeight = -1;
let frame = 0;

function maxScroll() {
    return root.scrollHeight - window.innerHeight;
}

function position() {
    frame = 0;
    const max = maxScroll();
    const progress = max > 0 ? window.scrollY / max : 0;
    thumb.style.transform = `translateY(${f(progress * (bar.clientHeight - thumb.offsetHeight))}px)`;
}

function layout() {
    const barHeight = bar.clientHeight;
    if (!barHeight) {
        return;
    }

    const max = maxScroll();
    bar.hidden = max <= 0;
    const nextThumb = Math.round(Math.min(barHeight, Math.max(MIN_THUMB, (barHeight * window.innerHeight) / root.scrollHeight)));

    if (barHeight !== trackHeight) {
        trackHeight = barHeight;
        track.innerHTML = svg(barHeight, trackArt(barHeight / SCALE));
    }

    if (nextThumb !== thumbHeight) {
        thumbHeight = nextThumb;
        thumb.style.height = `${nextThumb}px`;
        art.innerHTML = svg(nextThumb, thumbArt(nextThumb / SCALE));
    }

    position();
}

function requestPosition() {
    if (!frame) {
        frame = requestAnimationFrame(position);
    }
}

function startDrag(event) {
    event.preventDefault();
    event.stopPropagation();
    thumb.setPointerCapture(event.pointerId);
    bar.classList.add("is-dragging");
    root.classList.add("sketch-scrollbar-dragging");

    const startY = event.clientY;
    const startScroll = window.scrollY;
    const ratio = maxScroll() / Math.max(1, bar.clientHeight - thumb.offsetHeight);

    const move = (moveEvent) => {
        window.scrollTo({ top: startScroll + (moveEvent.clientY - startY) * ratio, behavior: "instant" });
    };
    const end = () => {
        bar.classList.remove("is-dragging");
        root.classList.remove("sketch-scrollbar-dragging");
        thumb.removeEventListener("pointermove", move);
        thumb.removeEventListener("pointerup", end);
        thumb.removeEventListener("pointercancel", end);
    };

    thumb.addEventListener("pointermove", move);
    thumb.addEventListener("pointerup", end);
    thumb.addEventListener("pointercancel", end);
}

function jumpTo(event) {
    const rect = bar.getBoundingClientRect();
    const y = event.clientY - rect.top - thumb.offsetHeight / 2;
    const progress = Math.max(0, Math.min(1, y / Math.max(1, bar.clientHeight - thumb.offsetHeight)));
    window.scrollTo({ top: progress * maxScroll(), behavior: "smooth" });
}

let mounted = false;
const resizeObserver = new ResizeObserver(layout);

function mount() {
    if (mounted) {
        return;
    }
    mounted = true;
    document.body.append(bar);
    root.classList.add("has-sketch-scrollbar");
    window.addEventListener("scroll", requestPosition, { passive: true });
    window.addEventListener("resize", layout);
    resizeObserver.observe(document.body);
    layout();
}

function unmount() {
    if (!mounted) {
        return;
    }
    mounted = false;
    bar.remove();
    root.classList.remove("has-sketch-scrollbar");
    window.removeEventListener("scroll", requestPosition);
    window.removeEventListener("resize", layout);
    resizeObserver.disconnect();
    trackHeight = -1;
    thumbHeight = -1;
}

thumb.addEventListener("pointerdown", startDrag);
bar.addEventListener("pointerdown", jumpTo);

function sync() {
    if (fine.matches) {
        mount();
    } else {
        unmount();
    }
}

fine.addEventListener("change", sync);
sync();
