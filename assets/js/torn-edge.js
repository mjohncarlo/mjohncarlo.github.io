// Torn paper edge between the Projects and Contact sections.
// The grey Projects page ends in a pencil-outlined torn edge with a soft shadow beneath.

const el = document.querySelector(".torn-edge");

if (el) {
    const H = 96;          // border height in px
    const B = 48;          // where the torn edge sits
    const GREY = "#f8f9fa";
    const INK = "#212529";

    const f = (n) => (+n).toFixed(2);

    const rng = (seed) => () => {
        seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    function curve(p) {
        const n = p.length, at = (i) => p[Math.max(0, Math.min(n - 1, i))];
        let d = `M${f(p[0][0])} ${f(p[0][1])}`;
        for (let i = 0; i < n - 1; i++) {
            const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
            d += ` C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
        }
        return d;
    }

    function draw(W) {
        const r = rng(23), p = [];
        let y = B;
        for (let x = -10; x <= W + 10; x += 12) {
            y = Math.max(B - 7, Math.min(B + 7, y + (r() - 0.5) * 6));
            p.push([x, y + (r() - 0.5) * 2]);
        }
        const edge = curve(p);
        const last = p[p.length - 1];
        const shape = `M-10 0H${W + 10}L${f(last[0])} ${f(last[1])}` + curve(p.slice().reverse()).replace(/^M[^C]*/, "") + "Z";
        const grain = `<filter id="torn-grain" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 2.6 -0.55" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter>`;
        const soft = `<filter id="torn-soft" filterUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><feGaussianBlur stdDeviation="3"/></filter>`;
        return `${grain}${soft}`
            + `<path class="fd" d="${shape}" transform="translate(0 4)" fill="#000" fill-opacity=".07" filter="url(#torn-soft)"/>`
            + `<path d="${shape}" fill="${GREY}"/>`
            + `<g filter="url(#torn-grain)"><path class="ln" pathLength="1" d="${edge}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-opacity=".6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    }

    let lastW = 0;
    function render() {
        const W = Math.max(320, Math.round(el.clientWidth));
        if (W === lastW) return;
        lastW = W;
        el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${draw(W)}</svg>`;
    }

    render();
    new ResizeObserver(render).observe(el);

    const io = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
            el.classList.add("on");
            io.disconnect();
        }
    }, { threshold: 0.6 });
    io.observe(el);
}
