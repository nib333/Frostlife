/* The player colours: every id has a shade, the ink is the better of
 * black and white, text and outlines keep their contrast, and the
 * colours stay clearly apart, also with colour blindness.
 * run: node tests/test_palette.js */
"use strict";
const { ok, same, section, done } = require("./lib/harness.js");
const G = require("../qml/js/gamestate.js");
const P = require("../qml/js/palette.js");

const ids = G.COLOURS.map((c) => c.id);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

const linear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toByte = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
const luminance = (rgb) => rgb.map(linear).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
};

/* Colour blindness at full strength, Machado, Oliveira and Fernandes
 * (2009), in linear RGB. */
const VISION = {
    normal: null,
    protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
    tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.1476], [0.004733, 0.691367, 0.3039]]
};
const seenWith = (rgb, m) => {
    if (!m) return rgb;
    const l = rgb.map(linear);
    return m.map((row) => toByte(Math.min(1, Math.max(0, row.reduce((s, k, j) => s + k * l[j], 0)))));
};
const lab = (rgb) => {
    const [r, g, b] = rgb.map(linear);
    const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
        0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883].map(f);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};
/* CIEDE2000 colour difference. */
const rad = Math.PI / 180;
function deltaE(c1, c2) {
    const [L1, a1, b1] = lab(c1), [L2, a2, b2] = lab(c2);
    const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
    const G7 = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
    const [p1, p2] = [a1 * (1 + G7), a2 * (1 + G7)];
    const [C1, C2] = [Math.hypot(p1, b1), Math.hypot(p2, b2)];
    const hue = (b, a) => (Math.atan2(b, a) / rad + 360) % 360;
    const [h1, h2] = [hue(b1, p1), hue(b2, p2)];
    let dh = h2 - h1;
    if (C1 * C2 === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
    const dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 * rad);
    const Lb = (L1 + L2) / 2, Cp = (C1 + C2) / 2;
    let hb = h1 + h2;
    if (C1 * C2 !== 0) hb = Math.abs(h1 - h2) <= 180 ? hb / 2 : hb < 360 ? (hb + 360) / 2 : (hb - 360) / 2;
    const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad)
        + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
    const SL = 1 + 0.015 * (Lb - 50) ** 2 / Math.sqrt(20 + (Lb - 50) ** 2);
    const SC = 1 + 0.045 * Cp, SH = 1 + 0.015 * Cp * T;
    const RT = -2 * Math.sqrt(Cp ** 7 / (Cp ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hb - 275) / 25) ** 2)) * rad);
    const [l, c, h] = [(L2 - L1) / SL, (C2 - C1) / SC, dH / SH];
    return Math.sqrt(l * l + c * c + h * h + RT * c * h);
}

const fill = (id) => hex(P.fillOf(id)), tile = (id) => hex(P.tileOf(id));
const ink = (id) => hex(P.inkOf(id)), anti = (id) => hex(P.antiOf(id));

section("every colour id has a shade");
same(Object.keys(P.SHADES), ids, "the same ids, in picker order");
ok(new Set(ids.map(P.fillOf)).size === 10, "ten different fills");
ok(ids.every((id) => /^#[0-9a-f]{6}$/.test(P.fillOf(id)) && /^#[0-9a-f]{6}$/.test(P.tileOf(id))),
   "fills and tiles are #rrggbb");
ok(P.fillOf("no-such-id") === P.fillOf("blue"), "an unknown id draws as Blue instead of failing");

section("the colours read as their names");
const lch = (id) => { const [L, a, b] = lab(fill(id)); return { L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }; };
ok(lch("white").L >= 92 && lch("white").C <= 4, "White is white");
ok(lch("grey").C <= 5 && lch("grey").L > 45 && lch("grey").L < 65, "Grey is a mid grey");
ok(lch("gold").h > 80 && lch("gold").h < 100 && lch("gold").C >= 50, "Gold is yellow, not brown");
ok(luminance(fill("black")) < 0.01, "Black is near-black");
ok(P.edgeOf("black") === "#4a525a" && P.edgeOf("blue") === "", "only Black's panel gets an edge line");
ok(P.onDarkOf("black") === "#bec6cc" && P.onDarkOf("red") === P.fillOf("red"), "Black draws light on the dark overlays");

section("ink");
for (const id of ids) {
    const best = contrast(BLACK, fill(id)) >= contrast(WHITE, fill(id)) ? BLACK : WHITE;
    same(ink(id), best, id + ": the ink is the better of black and white");
    ok(contrast(ink(id), anti(id)) === 21, id + ": anti is the other one");
    ok(contrast(ink(id), fill(id)) >= 4.5, id + ": text on the panel ≥ 4.5:1");
    ok(contrast(ink(id), tile(id)) >= 4.5, id + ": text on a tile ≥ 4.5:1");
}

section("tiles");
for (const id of ids) {
    ok(contrast(fill(id), tile(id)) >= 1.25, id + ": a tile is visible on its panel");
    ok(deltaE(fill(id), tile(id)) < 20, id + ": and still the same colour");
    const [, a1, b1] = lab(fill(id)), [, a2, b2] = lab(tile(id));
    if (Math.hypot(a1, b1) > 10)
        ok(Math.abs(Math.atan2(b1, a1) - Math.atan2(b2, a2)) * 180 / Math.PI < 12, id + ": the same hue");
}

section("clearly different, also with colour blindness");
for (const [vision, m] of Object.entries(VISION)) {
    let worst = Infinity, pair = "";
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const d = deltaE(seenWith(fill(ids[i]), m), seenWith(fill(ids[j]), m));
        if (d < worst) { worst = d; pair = ids[i] + "/" + ids[j]; }
    }
    ok(worst >= 13, vision + ": every pair at least 13 apart (closest " + pair + " " + worst.toFixed(2) + ")");
}

section("ink names");
ok(Object.keys(P.SHADES).every((id) => P.inkNameOf(id) !== P.antiNameOf(id)
    && (P.inkNameOf(id) === "black") === (P.inkOf(id) === P.BLACK_INK)), "ink and anti name the two icon inks");
ok(P.inkNameOf("black") === "white" && P.inkNameOf("gold") === "black", "black panels take white icons");

done();
