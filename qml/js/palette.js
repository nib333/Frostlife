/*
 * palette.js — the shades of the player colours in the table layout.
 * Pure JavaScript, ES5, no QML dependencies. The colour ids, their
 * order and the seat defaults live in gamestate.js (they are what saves
 * hold); this file only says how each id looks, so the shades can be
 * tuned without touching any save.
 *
 * Every colour is used as it is: for the player's panel, their swatch,
 * their dot and their damage boxes in the other panels (fill). Its ink
 * is black or white, whichever has more contrast on it, and is used for
 * everything drawn on that colour; anti is the other one, for the thin
 * contrasting line inside warning outlines. The tile is a slightly
 * lighter or darker shade for tiles in an open panel. onDark is the
 * colour as a line on the dark overlays, where Black needs a light one.
 * tests/test_palette.js checks contrast and colour-blind distances.
 */

var BLACK_INK = "#000000";
var WHITE_INK = "#ffffff";

var SHADES = {
    white:  { fill: "#eeeee9", tile: "#d1d1cd", ink: BLACK_INK },
    blue:   { fill: "#7fa4ec", tile: "#a3bdf1", ink: BLACK_INK },
    black:  { fill: "#0c0e11", tile: "#2c2d30", ink: WHITE_INK, onDark: "#bec6cc" },
    red:    { fill: "#e64626", tile: "#ed7a63", ink: BLACK_INK },
    green:  { fill: "#3e9960", tile: "#74b68d", ink: BLACK_INK },
    gold:   { fill: "#e0be53", tile: "#f0dfa9", ink: BLACK_INK },
    grey:   { fill: "#70797b", tile: "#989fa0", ink: BLACK_INK },
    purple: { fill: "#945bd9", tile: "#b289e4", ink: BLACK_INK },
    teal:   { fill: "#45e4f1", tile: "#3dc9d4", ink: BLACK_INK },
    pink:   { fill: "#e76aa8", tile: "#ee94c0", ink: BLACK_INK }
};

// Black's panel would vanish into the canvas: a hairline shows its edge
var BLACK_PANEL_EDGE = "#4a525a";

function shadeOf(id) { return SHADES[id] || SHADES.blue; }
function fillOf(id) { return shadeOf(id).fill; }
function tileOf(id) { return shadeOf(id).tile; }
function inkOf(id) { return shadeOf(id).ink; }
function antiOf(id) { return shadeOf(id).ink === BLACK_INK ? WHITE_INK : BLACK_INK; }
function onDarkOf(id) { return shadeOf(id).onDark || shadeOf(id).fill; }
/* which of the two inks: "black" or "white" (the icon files' names) */
function inkNameOf(id) { return inkOf(id) === BLACK_INK ? "black" : "white"; }
function antiNameOf(id) { return inkOf(id) === BLACK_INK ? "white" : "black"; }
/* the panel's own edge line, or "" for none */
function edgeOf(id) { return id === "black" ? BLACK_PANEL_EDGE : ""; }

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        SHADES: SHADES,
        BLACK_INK: BLACK_INK,
        WHITE_INK: WHITE_INK,
        BLACK_PANEL_EDGE: BLACK_PANEL_EDGE,
        fillOf: fillOf, tileOf: tileOf, inkOf: inkOf, antiOf: antiOf,
        onDarkOf: onDarkOf, edgeOf: edgeOf, inkNameOf: inkNameOf, antiNameOf: antiNameOf
    };
}
