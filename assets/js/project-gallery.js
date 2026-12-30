// Projects drum, plus the "What I've Built" statement transition.
// The drum starts after INTRO screens of scrolling, which the statement
// transition uses to shrink the oversized heading into place. After that the
// drum turns one face per stretch of scrolling; once it stops, the other
// faces fade away and only the current project stays.
import { projects } from "./projects.js";

const INTRO = 1.6; // screens of scrolling spent on the statement transition
const GAP = 22; // px between neighbouring faces on the drum
const MIN_FACES = 6; // the drum repeats the projects until it has at least this many faces
const SETTLE_MS = 1500; // how long the drum must be still before the other faces fade

const section = document.querySelector("#projects");
const pin = section.querySelector(".projects-pin");
const heading = pin.querySelector(".statement");
const upper = heading.querySelector(".statement-upper");
const mixed = heading.querySelector(".statement-text");
const intro = pin.querySelector(".section-intro");
const cue = pin.querySelector(".statement-cue");
const gallery = document.querySelector("#project-gallery");
const phone = matchMedia("(max-width: 767.98px), (max-width: 991.98px) and (max-height: 500px)"); // upright or sideways
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const n = projects.length;
const faceCount = n * Math.max(1, Math.ceil(MIN_FACES / n));
let current = -1;
let geometry = [];
let settleTimer = 0;
let metrics = null;
let frame = 0;
let stage, drum, faces, descs, dots, details;

/* ---------- markup ---------- */

function linkMarkup(url, className, label) {
    return url ? `<a href="${url}" class="project-cta ${className}" target="_blank" rel="noopener noreferrer">${label}</a>` : "";
}

function descMarkup(project) {
    const links = linkMarkup(project.destinationUrl, "project-cta-fill", "View Project")
        + linkMarkup(project.sourceUrl, "project-cta-outline", "Source Code");

    return `<article class="project-desc" aria-hidden="true">
        <h3 class="project-desc-title">${project.title}</h3>
        <p class="project-desc-text">${project.description}</p>
        ${links ? `<div class="project-desc-actions">${links}</div>` : ""}
    </article>`;
}

function renderProjects() {
    const faceMarkup = Array.from({ length: faceCount }, (_, j) => {
        const project = projects[j % n];
        // Only the first copy of each cover is announced; the repeats are decoration.
        const repeat = j >= n;
        return `<div class="drum-face" style="background-color: ${project.background || "#212529"}"${repeat ? ' aria-hidden="true"' : ""}>
            <img src="${project.image}" alt="${repeat ? "" : `${project.title} cover`}" class="drum-face-img" decoding="async">
            <span class="drum-face-shade"></span>
        </div>`;
    }).join("");

    const dotMarkup = projects.map((project, i) =>
        `<button type="button" class="project-dot" data-index="${i}" aria-label="Show ${project.title}"><span></span></button>`
    ).join("");

    gallery.innerHTML = `<div class="drum-layout">
        <div class="drum-stage">
            <div class="drum">${faceMarkup}</div>
        </div>
        <div class="project-details">
            <div class="project-descs">${projects.map(descMarkup).join("")}</div>
            <div class="project-dots">${dotMarkup}</div>
        </div>
    </div>`;

    stage = gallery.querySelector(".drum-stage");
    drum = gallery.querySelector(".drum");
    faces = [...gallery.querySelectorAll(".drum-face")];
    descs = [...gallery.querySelectorAll(".project-desc")];
    dots = [...gallery.querySelectorAll(".project-dot")];
    details = gallery.querySelector(".project-details");
}

/* ---------- drum geometry ---------- */

// Fit a cover into the slot as large as it goes, keeping its shape.
function fit(aspect, boxW, boxH) {
    return aspect >= boxW / boxH
        ? { w: Math.round(boxW), h: Math.round(boxW / aspect) }
        : { w: Math.round(boxH * aspect), h: Math.round(boxH) };
}

// Radius at which faces of these heights (plus gaps) close the circle exactly.
function radius(spans) {
    const total = (r) => spans.reduce((sum, c) => sum + 2 * Math.asin(Math.min(1, c / (2 * r))), 0);
    let lo = Math.max(...spans) / 2;
    let hi = 100000;
    for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (total(mid) > 2 * Math.PI) lo = mid; else hi = mid;
    }
    return hi;
}

function layoutDrum() {
    const stageW = stage.clientWidth;
    const stageH = stage.clientHeight;
    // The slot spans the column's width and two thirds of its height,
    // so neighbouring faces still peek over the top and bottom.
    const boxW = Math.max(120, stageW * 0.94);
    const boxH = Math.max(120, stageH * (phone.matches ? 0.84 : 0.68));
    const sizes = projects.map((project) => fit(project.aspect, boxW, boxH));
    const spans = faces.map((_, j) => sizes[j % n].h + GAP);
    const r = radius(spans);
    const deg = 180 / Math.PI;
    let acc = 0;

    geometry = spans.map((span, j) => {
        const theta = 2 * Math.asin(Math.min(1, span / (2 * r)));
        const centre = acc + theta / 2;
        acc += theta;
        const size = sizes[j % n];
        const face = faces[j];
        face.style.width = `${size.w}px`;
        face.style.height = `${size.h}px`;
        face.style.left = `${Math.round((stageW - size.w) / 2)}px`;
        face.style.top = `${Math.round((stageH - size.h) / 2)}px`;
        const z = r * Math.cos(theta / 2);
        face.style.transform = `rotateX(${(-centre * deg).toFixed(3)}deg) translateZ(${z.toFixed(2)}px)`;
        return { centre: centre * deg, z };
    });

    if (current >= 0) {
        turnDrum();
    }
}

function turnDrum() {
    const g = geometry[current];
    drum.style.transform = `translateZ(${(-g.z).toFixed(2)}px) rotateX(${g.centre.toFixed(3)}deg)`;
}

// Shade faces by their distance round the drum; once settled, hide all but the current one.
function shadeFaces(settled) {
    faces.forEach((face, j) => {
        let d = Math.abs(geometry[j].centre - geometry[current].centre) % 360;
        if (d > 180) d = 360 - d;
        const isCurrent = d < 1;
        face.querySelector(".drum-face-shade").style.opacity = isCurrent ? "0" : Math.min(0.85, 0.35 + d / 120).toFixed(3);
        face.style.opacity = isCurrent || !settled ? "1" : "0";
    });
}

function showProject(index) {
    if (index === current) {
        return;
    }

    current = index;
    turnDrum();
    shadeFaces(false);

    descs.forEach((desc, i) => {
        const active = i === index;
        desc.classList.toggle("is-active", active);
        desc.setAttribute("aria-hidden", active ? "false" : "true");
        desc.inert = !active;
    });

    dots.forEach((dot, i) => {
        dot.classList.toggle("is-active", i === index);
        dot.setAttribute("aria-current", i === index ? "true" : "false");
    });

    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => shadeFaces(true), reducedMotion.matches ? 0 : SETTLE_MS);
}

/* ---------- scroll ---------- */

// Phones: the pinned screen's own height (100svh), which stays put when the address bar hides.
function screenHeight() {
    return phone.matches ? pin.offsetHeight : window.innerHeight;
}

function introLength() {
    return screenHeight() * INTRO;
}

function scrollPerProject() {
    return screenHeight() * 0.6;
}

function updateSectionHeight() {
    section.style.height = `${screenHeight() + introLength() + scrollPerProject() * n}px`;
}

function projectIndexFromScroll() {
    const progress = window.scrollY - section.offsetTop - introLength();
    const index = Math.floor(progress / scrollPerProject());
    return Math.min(Math.max(index, 0), n - 1);
}

function scrollPageToProject(index) {
    window.scrollTo({ top: section.offsetTop + introLength() + scrollPerProject() * index + 1, behavior: "smooth" });
}

function handleDotClick(event) {
    const dot = event.target.closest(".project-dot");
    if (dot) {
        scrollPageToProject(Number(dot.dataset.index));
    }
}

/* ---------- statement transition ---------- */

const clamp = (value) => Math.min(Math.max(value, 0), 1);
const lerp = (from, to, amount) => from + (to - from) * amount;
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);
const easeOut = (x) => 1 - (1 - x) ** 3;

function measure() {
    heading.style.transform = "none";
    const pinBox = pin.getBoundingClientRect();
    const headingBox = heading.getBoundingClientRect();
    const upperBox = upper.getBoundingClientRect();
    const width = pinBox.width;
    const height = pinBox.height;

    metrics = {
        x: headingBox.left - pinBox.left,
        y: headingBox.top - pinBox.top,
        w: upperBox.width,
        h: upperBox.height,
        width,
        height,
        scale: Math.min((width * 0.92) / upperBox.width, (height * 0.42) / upperBox.height)
    };
}

function render() {
    frame = 0;
    if (!metrics) {
        return;
    }

    const t = clamp((window.scrollY - section.offsetTop) / introLength());
    const segment = (start, end) => clamp((t - start) / (end - start));
    const move = easeInOut(segment(0.08, 0.72));

    // Scale shrinks geometrically so the size change feels even; the centre glides home.
    const scale = metrics.scale ** (1 - move);
    const centreX = lerp(metrics.width / 2, metrics.x + metrics.w / 2, move);
    const centreY = lerp(metrics.height / 2, metrics.y + metrics.h / 2, move);
    const x = centreX - (scale * metrics.w) / 2 - metrics.x;
    const y = centreY - (scale * metrics.h) / 2 - metrics.y;
    heading.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(4)})`;

    const swap = segment(0.66, 0.8);
    upper.style.opacity = (1 - swap).toFixed(3);
    mixed.style.opacity = swap.toFixed(3);

    const introIn = easeOut(segment(0.6, 0.85));
    intro.style.opacity = introIn.toFixed(3);
    intro.style.transform = `translateY(${((1 - introIn) * 24).toFixed(2)}px)`;

    [stage, details].forEach((el, index) => {
        const shown = easeOut(segment(0.7 + index * 0.08, 0.9 + index * 0.05));
        el.style.opacity = shown.toFixed(3);
        el.style.transform = `translateY(${((1 - shown) * 48).toFixed(2)}px)`;
    });

    cue.style.opacity = (1 - segment(0, 0.06)).toFixed(3);
}

function requestRender() {
    if (!frame) {
        frame = requestAnimationFrame(render);
    }
}

function handlePageScroll() {
    requestRender();
    showProject(projectIndexFromScroll());
}

let lastWidth = window.innerWidth;
let lastPin = pin.offsetHeight;
function handleResize() {
    // The address bar showing or hiding also fires resize: nothing to lay out again.
    if (phone.matches && window.innerWidth === lastWidth && pin.offsetHeight === lastPin) return;
    lastWidth = window.innerWidth;
    lastPin = pin.offsetHeight;
    updateSectionHeight();
    measure();
    layoutDrum();
    render();
}

if (gallery && n > 0) {
    renderProjects();
    gallery.addEventListener("click", handleDotClick);
    updateSectionHeight();
    measure();
    layoutDrum();
    render();
    handlePageScroll();
    window.addEventListener("scroll", handlePageScroll, { passive: true });
    window.addEventListener("resize", handleResize);
    document.fonts?.ready.then(() => {
        measure();
        render();
    });
}
