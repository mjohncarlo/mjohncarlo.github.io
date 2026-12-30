/*
 * Scroll-driven pen: the "l" in "carlo" turns into a pen (Blender frames), which then
 * writes the name on the page and flicks it into the profile card while the section is pinned.
 */
import { buildPrinted, buildWord } from "./glyphs.js";

const FRAME_COUNT = 90;
const FRAME_MARGIN = 0.05 / 1.1; // empty space above/below the pen in every render
const POSTURE = (28 * Math.PI) / 180;
const PAUSE_AFTER = 0.35; // screen heights of scroll the section stays still after the last word lands
const SIZE = window.innerWidth >= 768 ? "lg" : "sm";
const PLAYED_KEY = "pen-animation-played"; // sessionStorage: plays once per tab; use localStorage for once ever

const storage = (() => {
    try {
        return window.sessionStorage;
    } catch {
        return null;
    }
})();
const hasPlayed = () => storage?.getItem(PLAYED_KEY) === "1";
function markPlayed() {
    try {
        storage?.setItem(PLAYED_KEY, "1");
    } catch {}
}

const hero = document.querySelector("#hero");
const pin = document.querySelector(".pen-pin");
const section = pin?.querySelector(".portfolio-section");
const page = pin?.querySelector(".pen-page"); // the sketchbook's first page while the pen plays
const spacer = pin?.querySelector(".pen-pin-spacer");
const book = hero?.querySelector(".hero-book");
const bookShadow = hero?.querySelector(".hero-book-shadow");
const BOX_PROPS = ["left", "top", "width", "height", "aspectRatio", "transform", "transformOrigin"];
/*
 * How far the hard cover overhangs the page block on each side, as a fraction of the book's
 * width (style.css: the page block edges are set in 0.48cqw, 0.71cqw on the right).
 */
const OVERHANG = { left: 0.0048, right: 0.0071, top: 0.0048, bottom: 0.0048 };
const canvas = document.querySelector(".pen-canvas");
const floatLayer = document.querySelector(".pen-float");
const headings = [...document.querySelectorAll("[data-pen-text]")];
const card = document.querySelector(".profile-card");
const name = card?.querySelector("h1"); // what the pen writes; the handwritten headings are simply there

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeSine = (t) => 0.5 - Math.cos(Math.PI * t) / 2;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const arc = (t) => Math.sin(Math.PI * t);
const lerpAngle = (a, b, t) => a + (((((b - a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI) * t;

/*
 * Book poses. The book starts as the hero shows it: its own box (measured from the CSS) at the
 * isometric angle. While it turns to face you, its box grows to the viewport, the size of the
 * first page (the About section) under the cover. From then on the cover layer and the page
 * share one transform: facing you zoomed out, then full size (the normal page).
 */
function bookPoses(w, h, isoBox, pageH) {
    return {
        iso: { tx: 0, ty: 0, p: 3.1 * isoBox.w, rx: 52, rz: 26, s: 1 },
        front: { tx: 0, ty: 0.021 * h + (h - pageH) / 2, p: 2.03 * w, rx: 7, rz: 0, s: w < 768 ? 0.9 : 0.86 },
        full: { tx: 0, ty: 0, p: 2.03 * w, rx: 0, rz: 0, s: 1 },
    };
}
const mixPose = (a, b, t) => Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], t)]));
const poseTransform = (q) =>
    `translate(${q.tx.toFixed(1)}px, ${q.ty.toFixed(1)}px) perspective(${q.p.toFixed(0)}px) rotateX(${q.rx.toFixed(2)}deg) rotateZ(${q.rz.toFixed(2)}deg) scale(${q.s.toFixed(4)})`;

const frames = [];
const sprite = new Image();
const frameUrl = (i) => `assets/images/pen/${SIZE}/frame_${String(i + 1).padStart(3, "0")}.webp`;

function loadImage(src) {
    return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = src;
    });
}

function loadFrames(onLoad) {
    const order = [...new Set([12, 4, 2, 1].flatMap((step) => Array.from({ length: Math.ceil(FRAME_COUNT / step) }, (_, k) => k * step)))];
    order.push(FRAME_COUNT - 1);
    const next = async () => {
        while (order.length) {
            const i = order.shift();
            if (!frames[i]) {
                frames[i] = await loadImage(frameUrl(i));
                onLoad();
            }
        }
    };
    for (let k = 0; k < 4; k++) next();
}

function nearestFrame(i) {
    for (let d = 0; d < FRAME_COUNT; d++) {
        if (frames[i - d]) return frames[i - d];
        if (frames[i + d]) return frames[i + d];
    }
    return null;
}

/* Puts the handwritten word in the heading. */
function writeHeading(heading, i) {
    const text = heading.dataset.penText;
    const label = Object.assign(document.createElement("span"), { className: "visually-hidden", textContent: text });
    heading.replaceChildren(label, buildWord(text, 17 + i * 31));
}

/* The copy of an element's text that is written on the page, then flicked onto the element. */
function setupWord(element) {
    const flying = buildPrinted(element);
    floatLayer.replaceChildren(flying.svg);

    const segments = [];
    let previous = null;
    for (const stroke of flying.strokes) {
        const { path } = stroke;
        stroke.length = path.getTotalLength();
        stroke.start = path.getPointAtLength(0);
        stroke.end = path.getPointAtLength(stroke.length);
        Object.assign(path.style, { strokeDasharray: `${stroke.length} ${stroke.length + 2}`, strokeDashoffset: stroke.length, visibility: "hidden" });
        if (previous) {
            const gap = Math.hypot(stroke.start.x - previous.end.x, stroke.start.y - previous.end.y);
            segments.push({ air: true, from: previous.end, to: stroke.start, weight: gap * 0.55 + (stroke.letter !== previous.letter ? 10 : 5) });
        }
        segments.push({ stroke, weight: stroke.length });
        previous = stroke;
    }
    const total = segments.reduce((sum, s) => sum + s.weight, 0);
    return { text: element.textContent, element, flying, ratio: flying.width / flying.height, segments, total, first: flying.strokes[0].start, last: previous.end, drawn: -1 };
}

function textRect(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
}

/* Pen point inside a word at writing progress p (word units), and reveal strokes when `draw` is set. */
function writeWord(word, p, draw = false) {
    p = clamp(p);
    if (draw && p === word.drawn) return null;
    if (draw) word.drawn = p;
    let u = p * word.total;
    let point = null;
    for (const segment of word.segments) {
        const f = clamp(u / segment.weight);
        const current = !point && (u <= segment.weight || segment === word.segments.at(-1));
        if (segment.air) {
            if (current) point = { ...mix(segment.from, segment.to, easeSine(f)), tangentX: 0, lift: arc(f) * 0.6 };
        } else {
            const { path, length, finishes } = segment.stroke;
            if (draw && finishes) finishes.style.mask = f === 1 ? "none" : ""; // no corner left covered
            if (draw) Object.assign(path.style, { strokeDashoffset: (length * (1 - f)).toFixed(2), visibility: f > 0 ? "visible" : "hidden" });
            if (current) {
                const a = path.getPointAtLength(f * length);
                const b = path.getPointAtLength(Math.min(length, f * length + 0.8));
                point = { x: a.x, y: a.y, tangentX: (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1), lift: 0 };
            }
        }
        if (point && !draw) return point;
        u -= segment.weight;
    }
    return point;
}

/*
 * The Blender frames start as a dark ink "l". The title on the cover may be another colour
 * (white on the charcoal cover), so the early frames are tinted toward the title's colour,
 * fading out as the letter becomes the pen.
 */
// morph progress over which the tint fades: the frames go from dark ink (0) through grey (~0.33)
// to the white pen (~0.55), so hold the tint until they are light, then let them show through
const TINT_FADE = [0.4, 0.6];
let inkColor = "#212529";
const tintCanvas = document.createElement("canvas");
function tinted(image, amount) {
    if (amount <= 0) return image;
    const [w, h] = [image.naturalWidth, image.naturalHeight];
    if (tintCanvas.width !== w || tintCanvas.height !== h) Object.assign(tintCanvas, { width: w, height: h });
    const t = tintCanvas.getContext("2d");
    t.globalCompositeOperation = "source-over";
    t.globalAlpha = 1;
    t.clearRect(0, 0, w, h);
    t.drawImage(image, 0, 0);
    Object.assign(t, { globalCompositeOperation: "source-atop", globalAlpha: amount, fillStyle: inkColor });
    t.fillRect(0, 0, w, h);
    tintCanvas.naturalWidth = w; // drawn like the frame images
    tintCanvas.naturalHeight = h;
    return tintCanvas;
}

function drawPen(ctx, pose, length, width) {
    const frame = pose.morph < 1 ? nearestFrame(Math.round(pose.morph * (FRAME_COUNT - 1))) : sprite.naturalWidth ? sprite : null;
    const image = frame && pose.morph < 1 ? tinted(frame, 1 - clamp((pose.morph - TINT_FADE[0]) / (TINT_FADE[1] - TINT_FADE[0]))) : frame;
    ctx.save();
    ctx.globalAlpha = pose.alpha;
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.angle);
    if (image) {
        const scale = length / (image.naturalHeight * (1 - 2 * FRAME_MARGIN));
        const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale];
        Object.assign(ctx, {
            shadowColor: `rgba(33, 37, 41, ${0.25 * pose.morph})`,
            shadowBlur: 5 + pose.lift * 18,
            shadowOffsetX: (2 + pose.lift * 12) * pose.morph,
            shadowOffsetY: (3 + pose.lift * 10) * pose.morph,
        });
        ctx.drawImage(image, -w / 2, -h * (1 - FRAME_MARGIN), w, h);
    } else {
        // stand-in until the images load
        Object.assign(ctx, { fillStyle: pose.morph < 0.5 ? inkColor : "#f1f3f5", strokeStyle: "rgba(33, 37, 41, 0.2)" });
        ctx.beginPath();
        ctx.roundRect(-width / 2, -length, width, length, width / 2);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

/*
 * The hero title sits on a 3D sketchbook cover, so the "l" is measured where the browser
 * actually draws it: invisible zero-size markers are placed at points of the glyph (and at
 * the cover's corners), and their on-screen positions are read back.
 */
const markers = new Map();
function markerPoint(parent, key, left, top, origin) {
    let el = markers.get(key);
    if (!el) {
        el = document.createElement("span");
        el.setAttribute("aria-hidden", "true");
        Object.assign(el.style, { position: "absolute", width: "0", height: "0", pointerEvents: "none" });
        parent.appendChild(el);
        markers.set(key, el);
    }
    Object.assign(el.style, { left: typeof left === "number" ? `${left}px` : left, top: typeof top === "number" ? `${top}px` : top });
    const r = el.getBoundingClientRect();
    return { x: r.left - origin.left, y: r.top - origin.top };
}

const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/* Where the "l" glyph sits on the cover, in hero coordinates, plus the cover's outline. */
function measureLetter() {
    const name = hero.querySelector(".hero-name");
    const slot = hero.querySelector(".l-slot");
    const cover = hero.querySelector(".hero-cover") || hero;
    const fontSize = parseFloat(getComputedStyle(name).fontSize);
    const measure = document.createElement("canvas").getContext("2d");
    measure.font = `${fontSize}px "Covered By Your Grace"`;
    const m = measure.measureText("l");
    const ascent = m.fontBoundingBoxAscent ?? fontSize * 0.9;
    const descent = m.fontBoundingBoxDescent ?? fontSize * 0.3;
    const baseline = slot.offsetTop + (slot.offsetHeight - (ascent + descent)) / 2 + ascent;
    const [top, bottom] = [baseline - m.actualBoundingBoxAscent, baseline + m.actualBoundingBoxDescent];
    const [left, right] = [slot.offsetLeft - m.actualBoundingBoxLeft, slot.offsetLeft + m.actualBoundingBoxRight];

    const origin = hero.getBoundingClientRect();
    const at = (key, x, y) => markerPoint(name, key, x, y, origin);
    const tip = at("tip", (left + right) / 2, top);
    const end = at("foot", (left + right) / 2, bottom);
    const sideL = at("left", left, (top + bottom) / 2);
    const sideR = at("right", right, (top + bottom) / 2);
    const quad = [["0", "0"], ["100%", "0"], ["100%", "100%"], ["0", "100%"]].map(([x, y], i) => markerPoint(cover, `corner${i}`, x, y, origin));

    const height = Math.hypot(tip.x - end.x, tip.y - end.y) || 1;
    const dir = { x: (tip.x - end.x) / height, y: (tip.y - end.y) / height }; // points up the letter

    // the "l" runs off the cover; shrink toward its visible part
    let foot = end;
    const middle = mix(quad[0], quad[2], 0.5);
    quad.forEach((a, i) => {
        const b = quad[(i + 1) % quad.length];
        const inside = Math.sign(cross(a, b, middle));
        const [st, sf] = [cross(a, b, tip), cross(a, b, foot)];
        if (Math.sign(sf) !== inside && Math.sign(st) === inside) foot = mix(tip, foot, st / (st - sf));
    });

    return {
        center: mix(tip, end, 0.5),
        anchor: mix(tip, foot, 0.5),
        height,
        width: Math.hypot(sideR.x - sideL.x, sideR.y - sideL.y) * 0.72,
        dir,
        angle: Math.atan2(dir.x, -dir.y),
        quad,
    };
}

function start() {
    inkColor = getComputedStyle(hero.querySelector(".hero-name")).color || inkColor;
    const ctx = canvas.getContext("2d");
    headings.forEach(writeHeading);
    let words = [];
    let view = {};
    let letter = null;
    let stages = [];
    let pinLength = 0;
    let request = 0;

    const heroTop = () => view.heroTop; // the hero is a fixed layer while the pen plays

    /* Moves the sketchbook (cover layer and first page together) for scroll position s. */
    function setBox(b) {
        // the box is centred on (cx, cy); the transform turns it about (ox, oy) from that centre
        Object.assign(book.style, {
            left: `${(b.cx - b.w / 2).toFixed(1)}px`, top: `${(b.cy - b.h / 2).toFixed(1)}px`,
            width: `${b.w.toFixed(1)}px`, height: `${b.h.toFixed(1)}px`, aspectRatio: "auto",
            transformOrigin: `${(b.w / 2 + b.ox).toFixed(1)}px ${(b.h / 2 + b.oy).toFixed(1)}px`,
        });
    }

    /*
     * The first page's height. Phones: a 5:7 sketchbook page, not the tall shape of the screen,
     * until it zooms in to full size. The margin keeps the pinned scroll length the same.
     */
    function setPageHeight(height) {
        page.style.height = height < view.h ? `${height.toFixed(1)}px` : "";
        page.style.marginBottom = height < view.h ? `${(view.h - height).toFixed(1)}px` : "";
    }

    /* The book around a page of this height: larger by the cover's overhang, turning about the page's centre. */
    function pageBox(height) {
        const { w } = view;
        const bookW = w / (1 - OVERHANG.left - OVERHANG.right);
        const bookH = height + (OVERHANG.top + OVERHANG.bottom) * bookW;
        const [cx, cy] = [bookW / 2 - OVERHANG.left * bookW, bookH / 2 - OVERHANG.top * bookW];
        return { w: bookW, h: bookH, cx, cy, ox: w / 2 - cx, oy: height / 2 - cy };
    }

    function scene(s) {
        const { iso, front, full } = view.poses;
        const turn = easeInOut(clamp(s / view.turnEnd));
        const zoom = easeInOut(clamp((s - view.zoomStart) / (view.zoomEnd - view.zoomStart)));
        const pose = s < view.turnEnd ? mixPose(iso, front, turn) : mixPose(front, full, zoom);
        const transform = poseTransform(pose);
        const height = lerp(view.pageH, view.h, zoom);
        setPageHeight(height);
        setBox(mixPose(view.isoBox, pageBox(height), turn));
        book.style.transform = transform;
        page.style.transform = transform;
        // the page is under the cover; it only takes over once the book is page-sized
        page.style.visibility = s < view.turnEnd ? "hidden" : "";
        bookShadow.style.opacity = String(1 - clamp((turn - 0.7) / 0.3));
        const flip = easeInOut(clamp((s - view.flipStart) / (view.flipEnd - view.flipStart)));
        hero.style.setProperty("--hero-flip", `${(flip * 180).toFixed(2)}deg`);
        hero.style.visibility = s >= view.zoomEnd ? "hidden" : "";
        document.documentElement.classList.toggle("pen-l-hidden", s > view.morphStart);
    }
    const sectionTop = (s) => Math.min(Math.max(0, view.pinTop - s), view.pinTop + pinLength - s);
    const headingBox = (word, s) => ({ ...word.target, y: word.target.y + sectionTop(s) });
    const center = (box, word) => ({ x: box.x + box.w / 2, y: box.y + box.w / word.ratio / 2 });
    const onBox = (box, word, p) => ({ x: box.x + (p.x * box.w) / word.flying.width, y: box.y + (p.y * box.w) / word.flying.width });
    const onMid = (word, p) => onBox(word.mid, word, p);

    function wordBox(word, s) {
        const from = word.mid;
        const to = headingBox(word, s);
        if (s < word.floatStart) return { ...from, r: 0 };
        if (s >= word.floatEnd) return { ...to, r: 0 };
        const t = clamp((s - word.floatStart) / (word.floatEnd - word.floatStart));
        const e = easeInOut(t);
        return { ...mix(from, to, e), y: lerp(from.y, to.y, e) - arc(t) * 0.08 * view.h, w: from.w * Math.pow(to.w / from.w, e), r: arc(t) * -6 };
    }

    function flick(word, s) {
        const box = word.mid;
        const start = { x: box.x + box.w * 0.5, y: box.y + (box.w / word.ratio) * 1.05 };
        const target = center(headingBox(word, s), word);
        const from = center(box, word);
        const d = Math.hypot(target.x - from.x, target.y - from.y) || 1;
        const reach = Math.min(110, 0.12 * view.w);
        return { start, end: { x: start.x + ((target.x - from.x) / d) * reach, y: start.y + ((target.y - from.y) / d) * reach } };
    }

    function letterTip(e, s) {
        const length = lerp(letter.height, view.penLength, e);
        const c = mix(letter.center, letter.anchor, e);
        return { x: view.heroLeft + c.x - (letter.dir.x * length) / 2, y: heroTop(s) + c.y - (letter.dir.y * length) / 2 };
    }

    function layout() {
        const w = window.innerWidth;
        const h = w < 768 ? canvas.offsetHeight : window.innerHeight; // phones: 100svh, steady when the address bar hides
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = w * ratio;
        canvas.height = h * ratio;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

        spacer.style.height = "0px";
        page.style.transform = page.style.height = page.style.marginBottom = "";
        words = [setupWord(name)]; // measured flat; its line breaks can change with the window
        // the hero's own book box, straight from the CSS (centred on left/top by its transform)
        for (const prop of BOX_PROPS) book.style[prop] = "";
        const isoBox = { w: book.offsetWidth, h: book.offsetHeight, cx: book.offsetLeft, cy: book.offsetTop, ox: 0, oy: 0 };
        const pageH = w < 768 ? Math.min(h, w * 1.4) : h;
        const poses = bookPoses(w, h, isoBox, pageH);
        view = { w, h, pageH };
        setPageHeight(pageH);
        // measure the headings and the "l" with the book facing you, cover closed:
        // that is where the pen meets them
        const front = poseTransform(poses.front);
        setBox(pageBox(pageH));
        book.style.transform = front;
        page.style.transform = front;
        hero.style.setProperty("--hero-flip", "0deg");
        hero.style.visibility = "";
        const heroRect = hero.getBoundingClientRect();
        const top = pin.getBoundingClientRect().top; // the page's untransformed top
        const penLength = clamp(h * 0.24, 150, 240);
        view = {
            w, h, pageH, penLength, penWidth: penLength * 0.056, poses, isoBox,
            heroTop: heroRect.top, heroLeft: heroRect.left,
            pinTop: pin.getBoundingClientRect().top + window.scrollY,
        };
        // write in the space beside the profile card, or mid-screen where the card fills the width
        const cardRight = card.getBoundingClientRect().right;
        const paper = page.getBoundingClientRect();
        const left = cardRight < w * 0.6 ? cardRight : paper.left;
        const room = paper.right - left;
        for (const word of words) {
            const rect = textRect(word.element);
            const midWidth = Math.min(room * 0.86, h * 0.13 * word.flying.lines * word.ratio);
            word.target = { x: rect.left, y: rect.top - top, w: rect.width };
            word.mid = { x: left + (room - midWidth) / 2, y: (h - midWidth / word.ratio) / 2, w: midWidth };
            word.flying.svg.style.width = `${rect.width}px`;
            word.drawn = -1;
        }
        letter = measureLetter();

        // Timeline in pixels of scroll: each stage maps t (0..1) to a pen pose.
        stages = [];
        const add = (from, length, f) => (stages.push({ from, to: from + length, f }), from + length);

        // the book turns from isometric to facing you; the pen is not out yet
        let at = add(0, 0.5 * h, (t, s) => ({ ...letterTip(0, s), base: letter.angle, morph: 0, alpha: 0 }));
        view.turnEnd = at;
        view.morphStart = at;

        at = add(at, 0.3 * h, (t, s) => ({ ...letterTip(easeInOut(t), s), base: letter.angle, morph: easeInOut(t), clip: true }));

        // the cover flips up over the spiral while the pen travels to the first heading
        view.flipStart = at;
        view.flipEnd = at + 0.6 * h;
        at = add(at, 0.9 * h, (t, s) => {
            const [a, b, e] = [letterTip(1, s), onMid(words[0], words[0].first), easeInOut(t)];
            const c = { x: (a.x + b.x) / 2 + 0.1 * w, y: Math.min(a.y, b.y) - 0.18 * h };
            return {
                x: (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * c.x + e * e * b.x,
                y: (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * c.y + e * e * b.y,
                base: lerpAngle(letter.angle, POSTURE, easeSine(t)),
                follow: 0.85 * arc(t),
                lift: 1 - easeSine(clamp((t - 0.8) / 0.2)),
            };
        });

        words.forEach((word, i) => {
            if (i > 0) {
                at = add(at, 0.14 * h, (t, s) => ({
                    ...mix(flick(words[i - 1], s).end, onMid(word, word.first), easeSine(t)),
                    base: POSTURE, follow: 0.3 * arc(t), lift: arc(t),
                }));
            }
            word.writeStart = at;
            at = add(at, h * (0.12 + 0.011 * word.text.length), (t) => {
                const p = writeWord(word, t);
                return { ...onMid(word, p), base: POSTURE + (p.tangentX * 4 * Math.PI) / 180, lift: p.lift };
            });
            word.writeEnd = at;
            word.floatStart = at + 0.06 * h;
            word.floatEnd = word.floatStart + 0.26 * h;
            at = add(at, 0.12 * h, (t, s) => {
                const swipe = flick(word, s);
                if (t < 0.5) return { ...mix(onMid(word, word.last), swipe.start, easeSine(t / 0.5)), base: POSTURE, lift: arc(t / 0.5) * 0.7 };
                const e = easeOut((t - 0.5) / 0.5);
                return { ...mix(swipe.start, swipe.end, e), base: POSTURE, follow: 0.45, lift: e * 0.5 };
            });
        });

        const last = words.at(-1);
        const rest = { x: w / 2 - penLength * 0.4, y: h * 0.55 };
        view.end = add(at, 0.3 * h, (t, s) => {
            const e = easeSine(clamp(t / 0.6));
            return {
                ...mix(flick(last, s).end, rest, e),
                base: lerpAngle(POSTURE, Math.PI / 2, e),
                lift: 0.5 * (1 - e) + arc(clamp(t / 0.6)) * 0.4,
                alpha: 1 - clamp((t - 0.6) / 0.4),
            };
        });

        // then the page zooms in to fill the screen, and the right column draws itself in
        view.zoomStart = Math.max(last.floatEnd, view.end) + 0.05 * h;
        view.zoomEnd = view.zoomStart + 0.5 * h;
        view.revealAt = view.zoomEnd;
        pinLength = view.zoomEnd - view.pinTop + PAUSE_AFTER * h;
        spacer.style.height = `${pinLength}px`;
    }

    function poseAt(s) {
        s = Math.max(0, s);
        const stage = stages.find((st) => s <= st.to);
        if (!stage) return null;
        const t = clamp((s - stage.from) / (stage.to - stage.from || 1));
        return { morph: 1, follow: 0, lift: 0, alpha: 1, clip: false, ...stage.f(t, s) };
    }

    function render() {
        request = 0;
        const s = Math.max(0, window.scrollY);
        document.documentElement.classList.toggle("pen-revealed", s >= view.revealAt);
        if (s >= view.pinTop + pinLength) return finish(s);
        scene(s);
        hero.querySelector(".hero-cue")?.classList.toggle("is-off", s > 8);

        for (const word of words) {
            writeWord(word, (s - word.writeStart) / (word.writeEnd - word.writeStart), true);
            const landed = s >= word.floatEnd;
            const flying = s >= word.writeStart && !landed;
            word.element.style.opacity = landed ? "" : "0";
            word.flying.svg.style.opacity = flying ? "1" : "0";
            if (flying) {
                const b = wordBox(word, s);
                word.flying.svg.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) rotate(${b.r.toFixed(2)}deg) scale(${(b.w / word.target.w).toFixed(4)})`;
            }
        }

        ctx.clearRect(0, 0, view.w, view.h);
        const pose = poseAt(s);
        if (!pose || pose.alpha <= 0) return;

        // lean the pen so its tip leads while it travels
        pose.angle = pose.base;
        if (pose.follow > 0) {
            const [before, after] = [poseAt(s - 3) || pose, poseAt(s + 3) || pose];
            const [vx, vy] = [after.x - before.x, after.y - before.y];
            if (Math.hypot(vx, vy) > 0.5) pose.angle = lerpAngle(pose.base, Math.atan2(-vx, vy), pose.follow);
        }

        if (pose.clip) {
            ctx.save();
            ctx.beginPath();
            letter.quad.forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](view.heroLeft + p.x, heroTop(s) + p.y));
            ctx.closePath();
            ctx.clip();
        }
        drawPen(ctx, pose, lerp(letter.height, view.penLength, pose.morph), lerp(letter.width, view.penWidth, pose.morph));
        if (pose.clip) ctx.restore();
    }

    /*
     * Once the section un-pins, the animation is over for good: tear it down, drop the pin and
     * remove the hero, so the page starts at About. Scroll so the About section
     * stays where it was on screen.
     */
    function finish(s) {
        done = true;
        markPlayed();
        window.removeEventListener("scroll", requestRender);
        window.removeEventListener("resize", onResize);
        clearTimeout(resizeTimer);
        cancelAnimationFrame(request);
        for (const word of words) word.element.style.opacity = "";
        canvas.remove();
        floatLayer.remove();
        spacer.style.height = "";
        for (const prop of BOX_PROPS) book.style[prop] = "";
        page.style.transform = page.style.height = page.style.marginBottom = "";
        page.style.visibility = "";
        bookShadow.style.opacity = "";
        hero.style.visibility = "";
        hero.style.removeProperty("--hero-flip");
        document.documentElement.classList.remove("has-pen", "pen-l-hidden");
        document.documentElement.classList.add("hero-gone"); // no hero from here on: the page starts at About
        const pageTop = pin.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: pageTop + (s - view.pinTop - pinLength), behavior: "instant" });
    }

    let done = false;
    const requestRender = () => done || (request ||= requestAnimationFrame(render));
    let resizeTimer = 0;
    const onResize = () => {
        if (view.w < 768 && window.innerWidth === view.w && canvas.offsetHeight === view.h) return; // only the address bar moved
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => (layout(), render()), 150);
    };
    window.addEventListener("scroll", requestRender, { passive: true });
    window.addEventListener("resize", onResize);

    sprite.onload = requestRender;
    sprite.src = "assets/images/pen/pen.webp";
    loadFrames(requestRender);
    layout();
    render();
}

const ready = hero && pin && section && page && spacer && book && bookShadow && canvas && floatLayer && name;
if (ready && hasPlayed()) {
    document.documentElement.classList.add("hero-gone");
    headings.forEach(writeHeading);
    canvas.remove();
    floatLayer.remove();
} else if (ready && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    // Only hide the real "l" once the first Blender frame can replace it.
    Promise.all([document.fonts?.ready, loadImage(frameUrl(0))]).then(([, first]) => {
        if (!first) return;
        frames[0] = first;
        document.documentElement.classList.add("has-pen");
        start();
    });
}
