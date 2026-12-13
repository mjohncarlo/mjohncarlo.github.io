// Project gallery, plus the "What I've Built" statement transition.
// The gallery starts after INTRO screens of scrolling, which the statement
// transition uses to shrink the oversized heading into place.
import { projects } from "./projects.js";

const INTRO = 1.6; // screens of scrolling spent on the statement transition

const section = document.querySelector("#projects");
const pin = section.querySelector(".projects-pin");
const heading = pin.querySelector(".statement");
const upper = heading.querySelector(".statement-upper");
const mixed = heading.querySelector(".statement-text");
const intro = pin.querySelector(".section-intro");
const cue = pin.querySelector(".statement-cue");
const gallery = document.querySelector("#project-gallery");
let activeProjectId = projects[0]?.id;
let metrics = null;
let frame = 0;

/* ---------- gallery ---------- */

function introLength() {
    return window.innerHeight * INTRO;
}

function scrollPerProject() {
    return window.innerHeight * 0.6;
}

function getTrack() {
    return gallery.querySelector(".project-gallery-track");
}

function updateSectionHeight() {
    section.style.height = `${window.innerHeight + introLength() + scrollPerProject() * projects.length}px`;
}

function projectIndexFromScroll() {
    const progress = window.scrollY - section.offsetTop - introLength();
    const index = Math.floor(progress / scrollPerProject());
    return Math.min(Math.max(index, 0), projects.length - 1);
}

function scrollTrackToPanel(panel, behavior = "smooth") {
    const track = getTrack();
    const panelLeft = panel.getBoundingClientRect().left - track.getBoundingClientRect().left + track.scrollLeft;
    const panelRight = panelLeft + panel.offsetWidth;
    let target = track.scrollLeft;

    if (panelLeft < track.scrollLeft) {
        target = panelLeft;
    } else if (panelRight > track.scrollLeft + track.clientWidth) {
        target = panelRight - track.clientWidth;
    }

    track.scrollTo({ left: target, behavior });
}

function scrollPageToProject(projectId) {
    const index = projects.findIndex((project) => project.id === projectId);
    window.scrollTo({ top: section.offsetTop + introLength() + scrollPerProject() * index + 1, behavior: "smooth" });
}

function linkMarkup(url, className, label) {
    if (!url) {
        return "";
    }

    return `<a href="${url}" class="${className}" target="_blank" rel="noopener noreferrer">${label}</a>`;
}

function projectMarkup(project) {
    const isFeatured = project.id === activeProjectId;
    const destinationLink = linkMarkup(project.destinationUrl, "btn btn-sm btn-light", "View Project");
    const sourceLink = linkMarkup(project.sourceUrl, "btn btn-sm btn-outline-light", "Source Code");

    return `<article class="project-panel${isFeatured ? " project-panel-featured" : ""}" data-project-id="${project.id}" tabindex="${isFeatured ? "-1" : "0"}" role="button" aria-label="View ${project.title}">
        <div class="project-panel-button">
            <img src="${project.imageUrl}" alt="${project.title} project preview" class="project-image">
            <span class="project-panel-overlay"></span>
            <span class="project-panel-content">
                <span class="project-panel-title">${project.title}</span>
                <span class="project-panel-description">${project.description}</span>
                <span class="project-panel-actions">${destinationLink}${sourceLink}</span>
            </span>
        </div>
    </article>`;
}

function renderProjects() {
    gallery.innerHTML = `<div class="project-gallery-track">${projects.map(projectMarkup).join("")}</div>`;
}

function selectProject(panel) {
    if (!panel || panel.dataset.projectId === activeProjectId) {
        return;
    }

    activeProjectId = panel.dataset.projectId;
    gallery.querySelectorAll(".project-panel").forEach((projectPanel) => {
        const isActive = projectPanel === panel;
        projectPanel.classList.toggle("project-panel-featured", isActive);
        projectPanel.tabIndex = isActive ? -1 : 0;
    });

    panel.addEventListener("transitionend", () => {
        if (panel.dataset.projectId === activeProjectId) {
            scrollTrackToPanel(panel);
        }
    }, { once: true });
}

function handleGalleryClick(event) {
    const panel = event.target.closest(".project-panel");
    if (panel && panel.dataset.projectId !== activeProjectId) {
        scrollPageToProject(panel.dataset.projectId);
    }
}

function handleGalleryKeydown(event) {
    if ((event.key === "Enter" || event.key === " ") && event.target.matches(".project-panel")) {
        event.preventDefault();
        scrollPageToProject(event.target.dataset.projectId);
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

    gallery.querySelectorAll(".project-panel").forEach((panel, index) => {
        const shown = easeOut(segment(0.7 + index * 0.08, 0.9 + index * 0.05));
        panel.style.opacity = shown.toFixed(3);
        panel.style.transform = `translateY(${((1 - shown) * 48).toFixed(2)}px)`;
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
    const project = projects[projectIndexFromScroll()];
    selectProject(gallery.querySelector(`[data-project-id="${project.id}"]`));
}

function handleResize() {
    updateSectionHeight();
    measure();
    render();
    const activePanel = gallery.querySelector(".project-panel-featured");
    if (activePanel) {
        scrollTrackToPanel(activePanel, "instant");
    }
}

if (gallery && projects.length > 0) {
    gallery.addEventListener("click", handleGalleryClick);
    gallery.addEventListener("keydown", handleGalleryKeydown);
    renderProjects();
    updateSectionHeight();
    measure();
    render();
    handlePageScroll();
    window.addEventListener("scroll", handlePageScroll, { passive: true });
    window.addEventListener("resize", handleResize);
    document.fonts?.ready.then(() => {
        measure();
        render();
    });
}
