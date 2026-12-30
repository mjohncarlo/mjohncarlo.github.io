/*
 * Single-stroke handwriting. Baseline y=100, x-height 50.
 * Each string in `s` is one pen stroke, in drawing order.
 */
export const GLYPHS = {
    J: { w: 42, s: ["M34 22 L34 82 C34 102 10 104 6 86"] },
    C: { w: 52, s: ["M46 34 C38 16 8 18 7 60 C6 102 38 106 48 86"] },
    M: { w: 72, s: ["M8 100 L14 22 L36 78 L58 22 L65 100"] },
    r: { w: 34, s: ["M9 52 L9 100", "M9 70 C13 54 23 49 32 54"] },
    "“": { w: 28, s: ["M11 18 C7 24 6 29 7 35", "M24 17 C20 23 19 28 20 34"] },
    "”": { w: 28, s: ["M9 17 C10 24 8 30 4 35", "M22 16 C23 23 21 29 17 34"] },
    W: { w: 74, s: ["M5 22 L20 100 L37 44 L53 100 L70 20"] },
    f: { w: 34, s: ["M34 27 C24 13 15 23 15 38 L15 100", "M4 54 L29 52"] },
    "?": { w: 46, s: ["M6 38 C6 14 42 13 41 37 C40 55 23 56 23 77", "M23 97 L23.6 100"] },
    S: { w: 50, s: ["M44 32 C40 20 16 17 11 31 C6 46 44 50 44 72 C44 93 13 97 6 82"] },
    k: { w: 40, s: ["M9 18 L9 100", "M35 52 L10 77 L37 100"] },
    i: { w: 18, s: ["M9 54 L9 100", "M9 33 L9.6 35.5"] },
    l: { w: 18, s: ["M10 18 C9 50 8 80 9 100"] },
    s: { w: 36, s: ["M31 58 C25 47 7 48 7 61 C7 75 31 72 31 87 C31 103 8 103 4 92"] },
    T: { w: 52, s: ["M4 25 L49 21", "M27 23 L26 100"] },
    o: { w: 42, s: ["M23 50 C7 50 4 72 6 84 C8 102 35 102 37 82 C39 62 31 50 20 52"] },
    "&": { w: 54, s: ["M48 100 L15 53 C7 39 15 20 27 22 C39 24 39 40 27 50 L11 68 C3 81 9 100 25 100 C37 100 45 87 49 73"] },
    e: { w: 40, s: ["M7 76 L35 74 C37 56 27 50 19 52 C7 54 5 72 7 84 C9 101 29 104 37 92"] },
    c: { w: 37, s: ["M33 59 C27 48 9 50 7 70 C5 92 21 104 35 92"] },
    h: { w: 42, s: ["M9 18 L9 100", "M9 68 C15 51 35 49 35 67 L35 100"] },
    n: { w: 42, s: ["M9 52 L9 100", "M9 68 C15 51 35 49 35 67 L35 100"] },
    g: { w: 42, s: ["M33 58 C27 48 9 50 7 67 C5 85 27 89 33 71", "M33 52 L33 112 C33 131 11 133 5 121"] },
    E: { w: 46, s: ["M41 22 L9 22 L9 100 L43 100", "M9 60 L35 60"] },
    d: { w: 42, s: ["M33 64 C27 50 7 50 7 75 C7 99 29 102 33 82", "M33 18 L33 100"] },
    u: { w: 42, s: ["M7 52 L7 82 C7 104 33 102 33 82", "M33 52 L33 100"] },
    a: { w: 42, s: ["M33 62 C27 48 7 50 7 75 C7 99 29 100 33 80", "M33 52 L33 100"] },
    t: { w: 32, s: ["M13 26 L13 92 C13 102 23 102 28 96", "M3 53 L28 51"] },
};

const SVG_NS = "http://www.w3.org/2000/svg";

function seeded(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Same text + seed always gives the same drawing. */
export function buildWord(text, seed) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.classList.add("pen-word");
    const random = seeded(seed);
    let x = 4;

    for (const char of text) {
        if (char === " ") {
            x += 20;
            continue;
        }
        const glyph = GLYPHS[char];
        if (!glyph) {
            continue;
        }
        const rotate = +((random() - 0.5) * 6).toFixed(2);
        const shift = +((random() - 0.5) * 4).toFixed(1);
        const cx = glyph.w / 2;
        const group = document.createElementNS(SVG_NS, "g");
        group.setAttribute("transform", `translate(${x.toFixed(1)} ${shift}) rotate(${rotate} ${cx} 100)`);

        for (const d of glyph.s) {
            const path = document.createElementNS(SVG_NS, "path");
            path.setAttribute("d", d);
            group.appendChild(path);
        }
        svg.appendChild(group);
        x += glyph.w + 3;
    }

    const width = x + 6;
    svg.setAttribute("viewBox", `0 12 ${width} 128`);
    svg.style.setProperty("--pen-word-ratio", (width / 128).toFixed(4));
    return svg;
}

/* The printed "a" has a hook on top, unlike the handwritten one. */
const PRINTED = { a: ["M8 60 C13 47 33 47 33 66 L33 100", "M33 72 C12 71 6 78 6 87 C7 103 30 102 33 87"] };
const MIDDLE = 0.075; // half a stem of the bold font, in em: from a letter's edge to the middle of its line
const REVEAL = 34; // width of the stroke that uncovers a letter (font size 100)

const points = (d, f) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => f(+x, +y).map((v) => v.toFixed(1)).join(" "));

/*
 * A copy of an element's text in its own font and line breaks, at font size 100, that can be
 * written: each letter is masked by pen strokes, taken from GLYPHS and stretched to fit it.
 */
export function buildPrinted(element) {
    const style = getComputedStyle(element);
    const unit = parseFloat(style.fontSize) / 100;
    const measure = document.createElement("canvas").getContext("2d");
    measure.font = `${style.fontWeight} 100px ${style.fontFamily}`;
    const node = element.firstChild;
    const range = document.createRange();
    range.selectNodeContents(element);
    const box = range.getBoundingClientRect();
    const [width, height] = [box.width / unit, box.height / unit];

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    Object.assign(svg.style, { fontFamily: style.fontFamily, fontWeight: style.fontWeight, fontSize: "100px", fill: style.color });
    const strokes = [];
    const tops = new Set();

    [...node.data].forEach((char, letter) => {
        const shapes = PRINTED[char] ?? GLYPHS[char]?.s;
        if (!shapes) return;
        range.setStart(node, letter);
        range.setEnd(node, letter + 1);
        const rect = range.getBoundingClientRect();
        const m = measure.measureText(char);
        const x = (rect.left - box.left) / unit;
        const y = (rect.top - box.top) / unit + m.fontBoundingBoxAscent;
        tops.add(Math.round(rect.top));

        const text = document.createElementNS(SVG_NS, "text");
        text.setAttribute("x", x);
        text.setAttribute("y", y);
        text.textContent = char;
        const mask = document.createElementNS(SVG_NS, "mask");
        mask.id = `pen-letter-${letter}`;
        for (const [key, value] of Object.entries({ maskUnits: "userSpaceOnUse", x: x - 50, y: y - 120, width: 200, height: 180 })) mask.setAttribute(key, value);
        text.setAttribute("mask", `url(#${mask.id})`);

        const paths = shapes.map((d) => {
            const path = document.createElementNS(SVG_NS, "path");
            path.setAttribute("d", d);
            return path;
        });
        // stretch the strokes from their own box to the middle of the printed letter's lines
        const drawn = paths.flatMap((path) => Array.from({ length: 21 }, (_, i) => path.getPointAtLength((path.getTotalLength() * i) / 20)));
        const fit = (values, from, to) => {
            const [min, max] = [Math.min(...values), Math.max(...values)];
            const [start, end] = [from + MIDDLE * 100, to - MIDDLE * 100];
            return (v) => (max - min < 3 || end <= start ? (from + to) / 2 : start + ((v - min) / (max - min)) * (end - start));
        };
        const fitX = fit(drawn.map((p) => p.x), x - m.actualBoundingBoxLeft, x + m.actualBoundingBoxRight);
        const fitY = fit(drawn.map((p) => p.y), y - m.actualBoundingBoxAscent, y + m.actualBoundingBoxDescent);
        paths.forEach((path, i) => {
            path.setAttribute("d", points(shapes[i], (px, py) => [fitX(px), fitY(py)]));
            Object.assign(path.style, { fill: "none", stroke: "#fff", strokeWidth: REVEAL, strokeLinecap: "round", strokeLinejoin: "round" });
            mask.appendChild(path);
            strokes.push({ path, letter, finishes: i === paths.length - 1 ? text : null });
        });
        svg.append(mask, text);
    });

    return { svg, width, height, strokes, lines: tops.size };
}
