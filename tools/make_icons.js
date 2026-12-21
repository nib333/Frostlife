/* Writes the table layout's icons to qml/icons/, one SVG per icon and
 * ink, and only the ones some QML shows. Every panel's ink is black or
 * white (js/palette.js), so the icons drawn on a panel (PANEL_ICONS)
 * come as <name>-black.svg and <name>-white.svg and cover every panel
 * with no recolouring at runtime. A few more come in each panel colour
 * (ON_ICONS), for controls that are filled with the ink. The bar's
 * icons have the bar's inks (BAR_ICONS; gold only for a result), and
 * the cards and areas that open over the table their own
 * (OVERLAY_ICONS). The icons are 24×24 round-capped strokes, width 2;
 * the skull ("dead") is the one filled shape, its eyes and nose cut out
 * by the even-odd rule.
 *
 * run: node tools/make_icons.js   (tests/test_icons.js checks the files
 * match this list, so edit here and regenerate; the script writes
 * files but removes none, so delete a file it no longer lists) */
"use strict";
const fs = require("fs");
const path = require("path");
const Palette = require("../qml/js/palette.js");

const ICONS = {
    poison: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
    energy: "M13 3 5 14h6l-1 7 8-11h-6z",
    experience: "M12 4l2.4 5 5.6.7-4.1 3.8 1 5.5-4.9-2.7-4.9 2.7 1-5.5L4 9.7 9.6 9z",
    rad: "M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8.5 5.9a7 7 0 0 1 7 0M19 12a7 7 0 0 1-3.5 6.1M8.5 18.1A7 7 0 0 1 5 12",
    monarch: "M4 18h16l1-10-5 4-4-7-4 7-5-4z",
    initiative: "M6 21V4h12l-3 4 3 4H6",
    blessing: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
    custom: "M12 5v14M5 12h14",
    dead: "M12 2.5A8.5 8.5 0 0 0 7 17.9V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2.1A8.5 8.5 0 0 0 12 2.5z"
        + "M6.4 11.6a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0zM13 11.6a2.3 2.3 0 1 0 4.6 0 2.3 2.3 0 1 0-4.6 0z"
        + "M12 14.6l-1.4 2.4h2.8z",
    close: "M5 12.5l4.5 4.5L19 7.5",
    check: "M3.5 13.5l4 4L21 4",       // the chosen colour: a short hook and a long arm
    undo: "M9 7 5 11l4 4M5 11h9a5 5 0 0 1 0 10h-3",
    redo: "M15 7l4 4-4 4M19 11h-9a5 5 0 0 0 0 10h3",
    newgame: "M19 12a7 7 0 1 1-2.1-5M17 3v4h-4",
    endgame: "M6 21V4M6 5h12v8H6M10 5v8M14 5v8M6 9h12",
    reset: "M19 6v12l-9-6zM6 6v12",
    history: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
    settings: "M4 8h8M16 8h4M4 16h4M12 16h8M14 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM10 14a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
    tools: "M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01",
    stats: "M5 20v-7M12 20V5M19 20v-10M3 20h18",
    coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
    "coin-rim": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z",
    cross: "M6 6l12 12M18 6 6 18",
    d20: "M12 2l8.7 5v10L12 22l-8.7-5V7z",
    edit: "M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5",
    down: "M5 9l7 7 7-7",
    next: "M9 5l7 7-7 7",
    back: "M15 5l-7 7 7 7",
    "status-off": "M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z",
    "status-on": "M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM8.5 12.2l2.5 2.5 4.5-5",
    menu: "M5 7h14M5 12h14M5 17h14"
};
const FILLED = ["dead"];
// drawn small or as the one mark on a control: a heavier stroke
const STROKES = { check: 4.4, down: 3, close: 2.6 };
const INKS = { black: "#000000", white: "#ffffff" };
// What is drawn on a player's colour, in the panel's ink: the strip's
// counters, the statuses after the name, the skull, tiles that are not
// on, the picker's tick and the small arrows. An icon that is only ever
// in the bar, on a card or on an ink-filled control is not here.
const PANEL_ICONS = ["poison", "energy", "experience", "rad", "monarch", "initiative", "blessing",
                     "custom", "dead", "check", "edit", "down", "next", "back", "status-off"];
// On a control filled with the panel's ink (a tile that is on, the
// tick) the icon is the panel's own colour: <name>-on-<colour id>.svg
const ON_ICONS = ["poison", "energy", "experience", "rad", "monarch", "initiative", "blessing",
                  "custom", "status-on", "close"];
const ON_COLOURS = Object.keys(Palette.SHADES);
// the centre bar's icons on the canvas: at rest, pressed, and showing a
// result (gold: only the coin once flipped and the d20 once rolled)
const BAR_ICONS = ["undo", "newgame", "coin", "coin-rim", "d20", "menu"];
const BAR_INKS = { bar: "#dbe6ed", accent: "#8cc4ea", gold: "#f0d27a" };
const BAR_RESULT_INK = "gold";
const BAR_RESULT_ICONS = ["coin", "d20"];

// What opens over the table (the menu card, quick New game, End game):
// tiles' icons in the accent; on an accent-filled button in the dark
// ink, a little heavier; an eliminated player's skull and the likely
// winner's crown in their own colours. (Undo and New game in the accent
// are the bar's.)
const OVERLAY_INKS = { accent: "#8cc4ea", ink: "#0e161d", warn: "#ff5c38", gold: "#f0d27a" };
const OVERLAY_ICONS = {
    accent: ["endgame", "reset", "history", "settings", "tools", "stats", "redo", "cross"],
    ink: ["cross", "close"],
    warn: ["dead"],
    gold: ["monarch"]
};
const OVERLAY_STROKES = { ink: 2.6 };

function svg(name, ink, stroke) {
    const paint = FILLED.indexOf(name) >= 0
        ? 'fill="' + ink + '" fill-rule="evenodd" stroke="none"'
        : 'fill="none" stroke="' + ink + '" stroke-width="' + (stroke || STROKES[name] || 2) + '" stroke-linecap="round" stroke-linejoin="round"';
    return '<svg xmlns="http://www.w3.org/2000/svg" version="1.2" baseProfile="tiny" '
        + 'width="24" height="24" viewBox="0 0 24 24">\n'
        + '<path ' + paint + ' d="' + ICONS[name] + '"/>\n</svg>\n';
}

function files() {
    const out = {};
    for (const name of PANEL_ICONS)
        for (const ink of Object.keys(INKS)) out[name + "-" + ink + ".svg"] = svg(name, INKS[ink]);
    for (const name of BAR_ICONS)
        for (const ink of Object.keys(BAR_INKS)) {
            if (ink === BAR_RESULT_INK && BAR_RESULT_ICONS.indexOf(name) < 0) continue;
            out[name + "-" + ink + ".svg"] = svg(name, BAR_INKS[ink]);
        }
    for (const name of ON_ICONS)
        for (const id of ON_COLOURS) out[name + "-on-" + id + ".svg"] = svg(name, Palette.fillOf(id));
    for (const ink of Object.keys(OVERLAY_ICONS))
        for (const name of OVERLAY_ICONS[ink])
            out[name + "-" + ink + ".svg"] = svg(name, OVERLAY_INKS[ink], OVERLAY_STROKES[ink]);
    return out;
}

module.exports = { ICONS, INKS, PANEL_ICONS, BAR_ICONS, BAR_INKS, BAR_RESULT_INK, BAR_RESULT_ICONS,
                   ON_ICONS, ON_COLOURS, OVERLAY_ICONS, OVERLAY_INKS, files };

if (require.main === module) {
    const dir = path.join(__dirname, "..", "qml", "icons");
    fs.mkdirSync(dir, { recursive: true });
    const all = files();
    for (const f of Object.keys(all)) fs.writeFileSync(path.join(dir, f), all[f]);
    console.log(Object.keys(all).length + " icons written to qml/icons/");
}
