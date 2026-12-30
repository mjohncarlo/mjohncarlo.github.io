const nav = document.querySelector(".site-nav");
const hero = document.querySelector("#hero");
const root = document.documentElement;

function setNavVisible(isVisible) {
    nav.classList.toggle("site-nav-visible", isVisible);
}

// "Home": while the hero is still on the page, the link just scrolls up to it.
// Once the pen animation has played, the hero is gone for the rest of the tab,
// so forget that it played and reload at the top to show it again.
function handleHomeClick(event) {
    if (!root.classList.contains("hero-gone")) {
        return;
    }

    event.preventDefault();
    try {
        sessionStorage.removeItem("pen-animation-played");
        sessionStorage.setItem("pen-replay", "1");
    } catch {}
    location.replace(location.pathname + location.search);
}

// The menu appears while the opening still holds the page in place. Links used then have to end
// the opening first: it shortens the page as it goes, which would stop the scroll halfway.
function handleLinkClick(event) {
    if (!root.classList.contains("has-pen")) {
        return;
    }

    event.preventDefault();
    const { hash } = event.currentTarget;
    if (hash === "#hero") {
        scrollTo({ top: 0 });
        return;
    }

    const pin = document.querySelector(".pen-pin");
    scrollTo({ top: pin.offsetTop + pin.querySelector(".pen-pin-spacer").offsetHeight + 1, behavior: "instant" });
    const go = () => {
        if (root.classList.contains("has-pen")) requestAnimationFrame(go);
        else document.querySelector(hash).scrollIntoView();
    };
    go();
}

// Keep the underline under the section the middle of the screen is in.
function trackCurrentSection(links) {
    const byId = new Map(links.map((link) => [link.hash.slice(1), link]));
    const sections = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) {
                return;
            }
            links.forEach((link) => {
                const current = link === byId.get(entry.target.id);
                link.classList.toggle("is-current", current);
                if (current) link.setAttribute("aria-current", "location");
                else link.removeAttribute("aria-current");
            });
        });
    }, { rootMargin: "-50% 0px -50% 0px" });

    sections.forEach((section) => observer.observe(section));
}

if (nav) {
    const links = [...nav.querySelectorAll(".site-nav-links a")];
    nav.querySelector(".site-nav-home")?.addEventListener("click", handleHomeClick);
    links.forEach((link) => link.addEventListener("click", handleLinkClick));

    if ("IntersectionObserver" in window) {
        trackCurrentSection(links);

        if (hero) {
            // shown once the hero is out of view, or as soon as the opening reveals the introduction
            let heroInView = true;
            const update = () => setNavVisible(!heroInView || root.classList.contains("pen-revealed"));

            new IntersectionObserver(([entry]) => {
                heroInView = entry.isIntersecting;
                update();
            }).observe(hero);
            new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ["class"] });
        } else {
            setNavVisible(true);
        }
    } else {
        setNavVisible(true);
    }
}
