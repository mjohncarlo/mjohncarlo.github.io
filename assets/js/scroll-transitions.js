/*
 * Scroll transitions for Skills and everything below it.
 * 1. Rise: Skills waits just under the first screen, then moves up faster than the page, so it
 *    closes the space under the introduction instead of dragging it along.
 * 2. Ink: each heading, text and card draws itself in once, as it comes into view.
 */
const root = document.documentElement;
const WRITE_MS = 700; // time to write one heading

const about = document.querySelector(".portfolio-section");
const intro = document.querySelector(".intro");
const sections = [...document.querySelectorAll(".intro ~ section")];

let wait = 0; // px Skills is held back by at the top of the page
let request = 0;

function rise() {
    request = 0;
    const scrolled = root.classList.contains("has-pen") ? 0 : Math.max(0, -about.getBoundingClientRect().top);
    const t = wait ? Math.min(1, scrolled / (wait * 1.25)) : 1;
    const held = wait * (1 - t) ** 2;
    for (const section of sections) section.style.transform = held > 0.1 ? `translateY(${held.toFixed(1)}px)` : "";
}

function measure() {
    const top = sections[0].offsetTop - about.offsetTop;
    wait = matchMedia("(min-width: 992px)").matches ? Math.max(0, innerHeight - top + 16) : 0;
    rise();
}

const requestRise = () => (request ||= requestAnimationFrame(rise));

/* Times each pen stroke so a heading is written from its first letter to its last. */
function timeStrokes(heading) {
    const paths = [...heading.querySelectorAll("path")];
    const lengths = paths.map((path) => path.getTotalLength());
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let at = 0;
    paths.forEach((path, i) => {
        const time = (lengths[i] / total) * WRITE_MS;
        path.setAttribute("pathLength", 1);
        path.style.setProperty("--at", `${at.toFixed(0)}ms`);
        path.style.setProperty("--for", `${Math.max(20, time).toFixed(0)}ms`);
        at += time;
    });
}

if (!matchMedia("(prefers-reduced-motion: reduce)").matches && sections.length) {
    const kinds = {
        "ink-heading": ".intro ~ section h2",
        "ink-text": ".intro ~ section .section-intro, .chat-intro h2, .chat-intro .section-intro",
        "ink-card": ".skill-card, .tools-card, .timeline-card, .chat",
    };
    const observer = new IntersectionObserver((entries) => {
        if (root.classList.contains("has-pen")) return; // the opening shows the page zoomed out
        for (const { target, isIntersecting, boundingClientRect } of entries) {
            const passed = !isIntersecting && boundingClientRect.bottom < 0;
            if (!isIntersecting && !passed) continue;
            observer.unobserve(target);
            if (target.matches(".ink-heading")) timeStrokes(target);
            target.classList.toggle("still", passed);
            target.classList.add("in");
        }
    }, { rootMargin: "0px 0px -10% 0px" });

    for (const [kind, selector] of Object.entries(kinds)) {
        for (const element of document.querySelectorAll(selector)) {
            element.classList.add("ink", kind);
            observer.observe(element);
        }
    }

    // the opening has ended: look again at everything still waiting
    let opening = false;
    new MutationObserver(() => {
        const playing = root.classList.contains("has-pen");
        if (opening && !playing) {
            document.querySelectorAll(".ink:not(.in)").forEach((element) => {
                observer.unobserve(element);
                observer.observe(element);
            });
            measure();
        }
        opening = playing;
    }).observe(root, { attributes: true, attributeFilter: ["class"] });

    new ResizeObserver(measure).observe(intro);
    addEventListener("resize", measure);
    addEventListener("scroll", requestRise, { passive: true });
    measure();
}
