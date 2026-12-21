/* The SVG icons in qml/icons/ are exactly what tools/make_icons.js
 * writes, and that is what the QML shows: the icons drawn on a panel in
 * both inks, the bar's in its inks (gold only for a result), some in
 * every panel colour, the overlays' in theirs, nothing stale and
 * nothing in an ink it is never shown in.
 * run: node tests/test_icons.js */
"use strict";
const fs = require("fs");
const path = require("path");
const { ok, section, done } = require("./lib/harness.js");
const gen = require("../tools/make_icons.js");
const qmljs = require("./lib/qmljs.js");
const Table = qmljs.load("table.js");
const Overlay = qmljs.load("overlay.js");
const G = require("../qml/js/gamestate.js");

const dir = path.join(__dirname, "..", "qml", "icons");
const want = gen.files();
const have = fs.readdirSync(dir).filter((f) => f.endsWith(".svg"));

section("icons");
const overlayIcons = Object.keys(gen.OVERLAY_ICONS).reduce((all, ink) => all.concat(gen.OVERLAY_ICONS[ink]), []);
const barInks = Object.keys(gen.BAR_INKS).filter((ink) => ink !== gen.BAR_RESULT_INK);
ok(Object.keys(want).length === gen.PANEL_ICONS.length * 2
       + gen.BAR_ICONS.length * barInks.length + gen.BAR_RESULT_ICONS.length
       + gen.ON_ICONS.length * gen.ON_COLOURS.length + overlayIcons.length,
   "two inks per panel icon, the bar's at rest and pressed, gold for its results, every panel colour for the ones on an ink fill, and the overlays' own");
ok(gen.PANEL_ICONS.every((n) => n in gen.ICONS) && gen.BAR_ICONS.every((n) => n in gen.ICONS)
   && gen.BAR_RESULT_INK in gen.BAR_INKS && gen.BAR_RESULT_ICONS.every((n) => gen.BAR_ICONS.indexOf(n) >= 0)
   && gen.ON_ICONS.every((n) => n in gen.ICONS)
   && overlayIcons.every((n) => n in gen.ICONS), "all of those icons exist");
const INK = /^(black|white|bar|accent|gold|ink|warn|on-[a-z]+)\.svg$/;
ok(Object.keys(gen.ICONS).every((n) => Object.keys(want).some((f) =>
       f.indexOf(n + "-") === 0 && INK.test(f.slice(n.length + 1)))),
   "every icon is written in at least one ink");

section("what the QML shows");
const has = (name, ink) => (name + "-" + ink + ".svg") in want;
const both = (name) => has(name, "black") && has(name, "white");
const onAll = (name) => gen.ON_COLOURS.every((c) => has(name, "on-" + c));
// table.js: the open panel's tiles and the strip's counters
const tileIcons = Table.COUNTER_TILES.concat(Table.STATUS_TILES).map((t) => t[0]);
ok(tileIcons.length === 7 && tileIcons.every((n) => both(n) && onAll(n)),
   "every counter and status tile has its icon in both inks and, switched on, in every panel colour");
const pl = G.createGame(2, 40).players[0];
const navIcons = ["damage", "counters", "both"].reduce((all, sheet) =>
    all.concat(Table.openTiles(pl, sheet).filter((t) => t.kind === "nav").map((t) => t.icon)), []);
ok(navIcons.length === 4 && navIcons.every(both) && onAll("custom"),
   "the tiles that turn the page or open the custom view have theirs");
// the names the QML files ask for themselves
ok(["dead", "check", "edit", "down", "next", "custom", "status-off"].every(both)
   && onAll("status-on") && onAll("close"),
   "the skull, the picker's tick, Edit, the arrows, the custom view's tiles and the tick that closes");
ok(gen.BAR_ICONS.every((n) => has(n, "bar") && has(n, "accent")) && has("coin", "gold") && has("d20", "gold"),
   "the bar's buttons at rest and pressed, the coin and the d20 with a result");
const redoable = G.createGame(2, 40);
G.applyAction(redoable, { type: "life", player: 0, delta: -1 });
G.undo(redoable);
const menuIds = Overlay.menuItems(redoable).map((it) => it.id);
ok(menuIds.indexOf("redo") >= 0 && menuIds.every((id) => has(id, "accent"))
   && has("cross", "ink") && has("close", "ink") && has("settings", "accent") && has("cross", "accent")
   && has("dead", "warn") && has("monarch", "gold"),
   "the menu card's entries (Redo too), Close, the quick New game's buttons and End game's marks");
ok(!has("coin-rim", "gold") && !has("undo", "gold") && !has("status-on", "black") && !has("close", "white")
   && !has("menu", "black") && !has("history", "white"),
   "nothing in an ink it is never shown in");

section("files");
ok(Object.keys(gen.OVERLAY_ICONS).every((ink) => ink in gen.OVERLAY_INKS && !(ink in gen.INKS)
       && gen.OVERLAY_ICONS[ink].every((n) => !(ink in gen.BAR_INKS) || gen.BAR_ICONS.indexOf(n) < 0)),
   "an overlay ink never writes a file that another list already writes");
ok(["newgame", "endgame", "reset", "history", "settings", "tools", "stats", "undo", "redo"]
       .every((n) => (n + "-accent.svg") in want), "every entry of the menu card has its icon in the accent");
ok(/stroke="#0e161d" stroke-width="2.6"/.test(want["cross-ink.svg"]) && /fill="#ff5c38"/.test(want["dead-warn.svg"]),
   "the dark ink is a little heavier; the skull over the table is filled");
ok(gen.ON_COLOURS.length === 10 && /stroke="#7fa4ec"/.test(want["close-on-blue.svg"]),
   "an icon on the ink is the panel's own colour");
ok(have.length === Object.keys(want).length && have.every((f) => f in want), "no missing or stale files");
ok(Object.keys(want).every((f) => have.indexOf(f) >= 0 && fs.readFileSync(path.join(dir, f), "utf8") === want[f]),
   "every file matches the generator (run node tools/make_icons.js after editing it)");
ok(/fill-rule="evenodd"/.test(want["dead-black.svg"]) && (want["dead-black.svg"].match(/M/g) || []).length === 4,
   "the skull is filled, with its eyes and nose cut out");
ok(Object.keys(want).every((f) => /baseProfile="tiny"/.test(want[f]) && !/class=|style=/.test(want[f])),
   "plain SVG Tiny attributes only (no CSS), for the phone's SVG renderer");

done();
