/* The SVG icons in qml/icons/ are exactly what tools/make_icons.js
 * writes: every icon in both inks, the bar's icons in its three inks
 * too, nothing stale.
 * run: node tests/test_icons.js */
"use strict";
const fs = require("fs");
const path = require("path");
const { ok, section, done } = require("./lib/harness.js");
const gen = require("../tools/make_icons.js");

const dir = path.join(__dirname, "..", "qml", "icons");
const want = gen.files();
const have = fs.readdirSync(dir).filter((f) => f.endsWith(".svg"));

section("icons");
ok(Object.keys(want).length === Object.keys(gen.ICONS).length * 2 + gen.BAR_ICONS.length * 3,
   "two inks per icon, three more for the bar's");
ok(gen.BAR_ICONS.every((n) => n in gen.ICONS), "the bar's icons exist");
ok(have.length === Object.keys(want).length && have.every((f) => f in want), "no missing or stale files");
ok(Object.keys(want).every((f) => have.indexOf(f) >= 0 && fs.readFileSync(path.join(dir, f), "utf8") === want[f]),
   "every file matches the generator (run node tools/make_icons.js after editing it)");
ok(/fill-rule="evenodd"/.test(want["dead-black.svg"]) && (want["dead-black.svg"].match(/M/g) || []).length === 4,
   "the skull is filled, with its eyes and nose cut out");
ok(Object.keys(want).every((f) => /baseProfile="tiny"/.test(want[f]) && !/class=|style=/.test(want[f])),
   "plain SVG Tiny attributes only (no CSS), for the phone's SVG renderer");

done();
