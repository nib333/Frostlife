/* What the around-the-table panels show: boxes, levels, spacing,
 * warning marks, labels, the custom view and the strip.
 * run: node tests/test_table.js */
"use strict";
const { ok, same, section, done } = require("./lib/harness.js");
const G = require("../qml/js/gamestate.js");
const T = require("./lib/qmljs.js").load("table.js");

section("boxes");
let allSeats = true;
for (let n = 2; n <= 6; n++) {
    const g = G.createGame(n, 40);
    for (let p = 0; p < n; p++) {
        const boxes = T.boxModel(g, p);
        if (boxes.length !== n || boxes.filter((b) => b.self).map((b) => b.seat).join() !== String(p)) allSeats = false;
    }
}
ok(allSeats, "each player's boxes hold every seat, with their own as the tax");
let g = G.createGame(4, 40);
const parts = (seat, keep) => T.boxModel(g, 0, keep).filter((b) => b.seat === seat)[0].parts.length;
same([0, 1, 2, 3].map((s) => parts(s)), [1, 1, 1, 1], "one part each without partners");
G.applyAction(g, { type: "partners", player: 1, value: true });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 2, slot: 1, delta: 3 });
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: 1 });
same([0, 1, 2, 3].map((s) => parts(s)), [2, 2, 2, 1], "split for partners, or while the second value is above 0");
ok(parts(3, (s) => s === 3) === 2, "or while the view keeps it split");
same([0, 1, 15, 16, 20, 21, 30].map(T.damageLevel), ["none", "hit", "hit", "warn", "warn", "lethal", "lethal"],
     "warning at 16-20, lethal at 21");
g = G.createGame(4, 40);
G.applyAction(g, { type: "cmdDamage", player: 0, source: 1, slot: 0, delta: 15 });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 1, slot: 1, delta: 16 });
same(T.boxModel(g, 0).filter((b) => b.seat === 1)[0].parts.map((p) => p.level), ["hit", "warn"], "per commander");
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTax", delta: 2 });
same(T.boxModel(g, 0).filter((b) => b.self)[0].parts, [{ slot: 0, value: 2, level: "tax" }], "the own box is tax, in casts");
g = G.createGame(4, 40);
delete g.players[0].counters.cmdTaxPartner;
same(T.boxModel(g, 0).filter((b) => b.self)[0].parts, [{ slot: 0, value: 0, level: "none" }],
     "an old save without the partner tax still gives a box");

section("open-panel spacing");
ok(T.openMetrics(388).label === 11 && T.openMetrics(388).box === 72, "a roomy panel: 11-unit labels, 72-unit boxes");
ok(T.openMetrics(366).label === 11, "366 units: still 11");
ok(T.openMetrics(286).label === 10 && T.openMetrics(286).tile > 44, "286 units: 10-unit labels, tiles above 44");
let adds = true;
for (const w of [286, 320, 366, 388, 478]) {
    const m = T.openMetrics(w);
    if (m.paged || Math.abs(m.pad * 2 + m.box * 2 + m.tile * 4 + m.gap * 4 + m.mid - w) > 1e-6) adds = false;
}
ok(adds, "one page: the columns add up to the width");
const panels = [[286, 2, false], [366, 2, false], [246, 2, true], [352, 1, false], [382, 1, false],
    [343, 2, false], [466, 2, false], [352, 3, false], [382, 3, false],
    [223, 3, true], [296, 3, true], [208, 3, true], [276, 3, true]];
for (const [w, columns, paged] of panels) {
    const m = T.openMetrics(w, columns);
    let good = m.paged === paged && m.tile >= 44 && m.box >= 44;
    if (paged) good = good && m.pageTile >= 44 && Math.abs(m.pad * 2 + m.box * columns + m.tile + m.gap * columns - w) < 1e-6;
    ok(good, w + " units, " + columns + " box columns: " + (paged ? "two pages" : "one page") + ", every target ≥ 44");
}

section("numbers and labels");
ok(T.numberFont("5", 48, 14) === 14 && T.numberFont("+14", 21, 14) < 14, "numbers shrink to fit, never past the max");
ok(T.numberFont("88", 20, 30, 0.5) === 20, "the measured digit width is used when given");
same(T.boxLabels("Player 3"), ["Player 3", "P3"], "a default name shortens to P3");
same(T.boxLabels("Rowan"), ["Rowan"], "an own name stays");
same(T.halfLabels("Rowan", 2), ["Row 2", "Ro 2", "Ro2", "R2"], "half labels, longest first");
same(T.halfLabels("Player 3", 1), ["P3 · 1", "P3a", "3a"], "default names keep their number");
same(T.halfLabels("\ud83d\ude00ab", 1)[3], "\ud83d\ude001", "a surrogate pair counts as one character");

section("warning marks");
const strip = (level, text, room) => T.warningFit({ level, text, room, max: 14,
    markRoom: level === "lethal" ? 16 : room / (text.length + 1), readable: T.READABLE_STRIP, numberOptional: true });
const open = (level, text, room, stack) => T.warningFit({ level, text, room,
    max: stack ? 16 : 20, markRoom: level === "lethal" ? 18 : 8, readable: T.READABLE_OPEN, stack: !!stack });
same(strip("warn", "17", 46), { mode: "beside", font: 14 }, "a whole 4-player box: the mark beside the number");
same(strip("lethal", "21", 46), { mode: "beside", font: 14 }, "also at 21");
same(strip("warn", "17", 20), { mode: "badge", font: 14 }, "a narrow half: 16-20 gets a corner badge");
ok(strip("lethal", "21", 20).mode === "skull" && strip("lethal", "21", 32).mode === "skull", "21+ there: one skull");
ok(strip("warn", "17", 32).mode === "beside", "a 5-6 player box still fits 17!");
same(strip("hit", "12", 20), { mode: "plain", font: 14 }, "no warning: plain");
ok(open("lethal", "21", 64).mode === "beside", "open panel: beside when it fits");
ok(open("lethal", "121", 30).mode === "badge" && open("lethal", "121", 30).font > 0, "open panel always shows the number");
ok(open("warn", "17", 26, true).mode === "stacked", "an open half stacks the mark");
same(open("warn", "17", 14, true), { mode: "badge", font: 12 }, "a very narrow open half: badge");

section("custom view");
const kinds = (pl) => T.customItems(pl).map((i) => i.kind + " " + i.name);
same(T.READY_COUNTERS, [{ name: "Speed", max: 4 }, { name: "Ring", max: 4 }], "Speed and Ring, 0-4");
same(kinds(G.createGame(4, 40).players[0]), ["add-counter Speed", "add-counter Ring", "own Own name"],
     "no ready-made statuses");
g = G.createGame(4, 40);
G.applyAction(g, { type: "addCustomCounter", player: 0, name: "ring" });
G.applyAction(g, { type: "addCustomStatus", player: 0, name: "Speed" });
same(kinds(g.players[0]), ["counter ring", "status Speed", "add-counter Speed", "own Own name"],
     "a typed name counts as added whatever its case, only for its own kind");
for (let i = 0; i < 7; i++) G.applyAction(g, { type: "addCustomCounter", player: 0, name: "c" + i });
ok(T.customItems(g.players[0]).every((i) => i.kind !== "add-counter"), "nothing to add at 8 counters");
same(T.customGrid(286, 150, 3), { cols: 4, rows: 2 }, "the grid fits the room");
same(T.customGrid(150, 400, 3), { cols: 3, rows: 4 }, "at least 3 across, at most 4 down");
same(T.pageSlice(5, 6, 0), { page: 0, pages: 1, start: 0, end: 5 }, "one page if it fits");
same(T.pageSlice(9, 6, 1), { page: 1, pages: 2, start: 5, end: 9 }, "otherwise More takes the last cell");
same(T.pageSlice(9, 6, 2), { page: 0, pages: 2, start: 0, end: 5 }, "and wraps around");

section("strip and chips");
g = G.createGame(3, 40);
G.applyAction(g, { type: "counter", player: 0, counter: "rad", delta: 2 });
G.applyAction(g, { type: "counter", player: 0, counter: "poison", delta: 1 });
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTax", delta: 1 });
G.applyAction(g, { type: "addCustomCounter", player: 0, name: "Speed", max: 4 });
G.applyAction(g, { type: "customCounter", player: 0, index: 0, delta: 1 });
same(T.counterItems(g.players[0]).map((c) => c.key || c.name), ["poison", "rad", "Speed"],
     "nonzero counters in order, rad included, tax left out (it is a box)");
G.applyAction(g, { type: "blessing", player: 0, value: true });
G.applyAction(g, { type: "monarch", player: 0 });
G.applyAction(g, { type: "addCustomStatus", player: 0, name: "Rule" });
G.applyAction(g, { type: "customStatus", player: 0, index: 0 });
same(T.statusItems(g.players[0]).map((s) => s.type), ["monarch", "blessing", "custom"], "statuses in order");
same(T.fitRow([20, 20, 20], 64, 2, 10), { shown: 3, overflow: 0 }, "all fit: no badge");
same(T.fitRow([20, 20, 20, 20], 64, 2, 10), { shown: 2, overflow: 2 }, "too many: room for the +N badge");
ok(T.isCompact(208, 150) && !T.isCompact(286, 174), "the compact strip below a 170-unit short side");

section("closed panel");
let m = T.stripMetrics(2, 286);
same([m.compact, m.height, m.space, m.cellW, m.rowH, m.boxesW, m.boxesH], [false, 58, 64, 54, 24, 111, 51],
     "the usual strip: two columns of boxes, 111 units wide");
m = T.stripMetrics(3, 150);
same([m.compact, m.height, m.space, m.rowH, m.boxesW, m.gap], [true, 48, 52, 21, 126, 10],
     "the compact strip under a 170-unit side");
let life = T.lifeFit(300, 200, 40, false);
ok(life.size === (200 - 28 - 64) * 0.89 && T.lifeFit(300, 400, 40, false).size === 300 * 0.42,
   "life fills its band, or 42% of the width");
ok(life.skull === 0 && life.delta === 24, "no skull while alive");
ok(T.lifeFit(286, 900, 40, false).size === 286 * 0.42 && T.lifeFit(900, 900, 40, false).size === 160,
   "never past 160 units");
life = T.lifeFit(286, 300, 40, true);
ok(life.skull > 0 && life.size * (2 * 0.572 + 0.62 + 0.1) <= 286 * 0.72 + 1e-9,
   "eliminated: a skull, and number and skull within 72% of the width");
ok(T.lifeFit(300, 300, 120, false).delta === 17 && T.lifeFit(400, 300, 120, false).delta === 24,
   "the delta shrinks beside a three-digit total in a narrow panel");

g = G.createGame(4, 40);
const box = (b, seat) => b.find((x) => x.seat === seat);
let boxes = T.boxModel(g, 0);
let p = T.stripPart(box(boxes, 1), box(boxes, 1).parts[0], 54, 24);
same([p.mode, p.dot], ["empty", true], "an empty box: a dot says whose it is");
p = T.stripPart(box(boxes, 0), box(boxes, 0).parts[0], 54, 24);
same([p.mode, p.dot], ["empty", false], "an empty tax box: no dot");
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTax", delta: 2 });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 1, slot: 0, delta: 7 });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 2, slot: 0, delta: 17 });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 3, slot: 0, delta: 21 });
boxes = T.boxModel(g, 0);
p = T.stripPart(box(boxes, 0), box(boxes, 0).parts[0], 54, 24);
same([p.mode, p.text, p.font], ["plain", "+4", 14], "tax shows as +2 per cast");
p = T.stripPart(box(boxes, 1), box(boxes, 1).parts[0], 54, 24);
same([p.mode, p.text], ["plain", "7"], "damage below 16 is plain");
p = T.stripPart(box(boxes, 2), box(boxes, 2).parts[0], 54, 24);
same([p.mode, p.text], ["beside", "17"], "16-20 in a whole box: the ! beside the number");
p = T.stripPart(box(boxes, 3), box(boxes, 3).parts[0], 54, 24);
same([p.mode, p.text], ["beside", "21"], "21+ in a whole box: the skull beside the number");
G.applyAction(g, { type: "partners", player: 3, value: true });
boxes = T.boxModel(g, 0);
p = T.stripPart(box(boxes, 3), box(boxes, 3).parts[0], 40, 21);
same([p.mode, p.skull > 0], ["skull", true], "21+ in a narrow half: the skull alone");
G.applyAction(g, { type: "cmdDamage", player: 0, source: 3, slot: 1, delta: 17 });
boxes = T.boxModel(g, 0);
p = T.stripPart(box(boxes, 3), box(boxes, 3).parts[1], 40, 21);
ok(p.mode === "badge" && p.font <= 21 - T.STRIP_BADGE - 2, "16-20 in a narrow half: a corner badge, the number below it");

section("open panel: what a seat remembers");
const P = require("../qml/js/press.js");
let pn = T.freshPanel();
same([pn.open, pn.view, pn.sign, pn.page, pn.sheet, pn.quietUntil], [false, "counters", 1, 0, "damage", 0],
     "a fresh panel is closed, on +1, on its first pages");
same(T.CLOSED_PANEL, T.freshPanel(), "a seat with nothing remembered reads the same");
pn = T.panelStep(pn, "open", null, 1000);
ok(pn.open && pn.quietUntil === 0, "opening doesn't hold back the next tap");
pn = T.panelStep(pn, "switch", null, 1000);
ok(pn.sign === -1 && T.panelStep(pn, "switch", null, 1000).sign === 1, "the switch flips between +1 and -1");
pn = T.panelStep(pn, "look", null, 1000);
same([pn.view, pn.quietUntil], ["look", 1000 + P.TAP_GUARD_MS], "the picker opens and ignores a double tap's second tap");
pn = T.panelStep(pn, "back", null, 2000);
ok(pn.view === "counters" && pn.quietUntil === 1300, "the tick there goes back to the counters");
pn.page = 2;
pn = T.panelStep(pn, "custom", null, 2000);
same([pn.view, pn.page, pn.quietUntil], ["custom", 0, 2300], "the custom view starts on its first page");
pn = T.panelStep(pn, "more", null, 3000);
ok(pn.page === 1 && pn.quietUntil === 2300, "More turns the page at once");
pn = T.panelStep(pn, "reveal", 2, 3000);
ok(pn.page === 2 && pn.quietUntil === 3300, "a tile that was just added moves the others: quiet again");
pn = T.panelStep(pn, "page", "counters", 4000);
same([pn.view, pn.sheet, pn.quietUntil], ["counters", "counters", 4300], "a two-page panel turns to its tiles");
pn.sign = -1;
same(T.panelStep(pn, "close", null, 5000), T.freshPanel(), "the tick forgets everything: +1 and the first pages again");
let unknownStep = false;
try { T.panelStep(T.freshPanel(), "nope", null, 0); } catch (e) { unknownStep = true; }
ok(unknownStep, "an unknown step is an error");

section("open panel: halves that stay");
g = G.createGame(4, 40);
pn = T.panelStep(T.freshPanel(), "open", null, 0);
const openParts = (seat) => T.openBoxes(g, 0, pn).filter((b) => b.seat === seat)[0].parts.length;
G.applyAction(g, { type: "cmdDamage", player: 0, source: 2, slot: 1, delta: 1 });
T.noteSplits(g, 0, pn);
G.applyAction(g, { type: "cmdDamage", player: 0, source: 2, slot: 1, delta: -1 });
T.noteSplits(g, 0, pn);
ok(openParts(2) === 2 && T.boxModel(g, 0).filter((b) => b.seat === 2)[0].parts.length === 1,
   "a second value lowered to 0 keeps its half while the panel is open");
ok(openParts(1) === 1, "other boxes are not split");
pn = T.panelStep(pn, "close", null, 0);
ok(openParts(2) === 1, "until the tick");
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: 1 });
T.noteSplits(g, 0, pn);
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: -1 });
ok(openParts(0) === 2, "the same for a second tax");

section("open panel: what each control does");
g = G.createGame(4, 40);
const ctl = (control, sign, hold) => T.controlAction(g, 1, control, sign, hold);
same(ctl({ kind: "damage", seat: 2, slot: 1 }, 1, false),
     { action: { type: "cmdDamage", source: 2, slot: 1, player: 1, delta: 1 }, step: true }, "damage: a tap is 1");
ok(ctl({ kind: "damage", seat: 2, slot: 0 }, -1, true).action.delta === -5, "held: 5, the switch gives the sign");
same([ctl({ kind: "tax", slot: 0 }, 1, false).action, ctl({ kind: "tax", slot: 1 }, 1, true).action],
     [{ type: "counter", counter: "cmdTax", player: 1, delta: 1 },
      { type: "counter", counter: "cmdTaxPartner", player: 1, delta: 1 }], "tax: holding repeats by 1, for both values");
ok(ctl({ kind: "counter", key: "rad" }, 1, true).action.delta === 5
   && ctl({ kind: "custom-counter", index: 0 }, -1, false).action.delta === -1, "counters and own counters: 1, held 5");
same(ctl({ kind: "status", key: "monarch" }, -1, false), { action: { type: "monarch", player: 1 }, step: false },
     "a status toggles whatever the switch says");
ok(ctl({ kind: "status", key: "blessing" }, 1, false).action.value === true, "the blessing is set to what it isn't");
G.applyAction(g, { type: "blessing", player: 1, value: true });
ok(ctl({ kind: "status", key: "blessing" }, 1, false).action.value === false, "and back");
same(ctl({ kind: "custom-status", index: 2 }, 1, false).action, { type: "customStatus", index: 2, player: 1 },
     "an own status toggles");
same(ctl({ kind: "add-counter", index: 1 }, 1, false).action,
     { type: "addCustomCounter", name: "Ring", max: 4, player: 1 }, "Ring is added as a counter up to 4");
same(ctl({ kind: "colour", id: "pink" }, 1, false).action, { type: "colour", colour: "pink", player: 1 }, "a colour applies");
G.applyAction(g, { type: "colour", player: 1, colour: "pink" });
ok(ctl({ kind: "colour", id: "pink" }, 1, false) === null, "choosing the same again does nothing");
ok(ctl({ kind: "colour", id: "red" }, 1, false) !== null && g.players[1].colour === "pink",
   "choosing your seat colour makes it yours");
// every action goes through the engine as it is
g = G.createGame(4, 40);
let applied = true;
[{ kind: "damage", seat: 0, slot: 0 }, { kind: "tax", slot: 0 }, { kind: "tax", slot: 1 },
 { kind: "counter", key: "poison" }, { kind: "counter", key: "rad" }, { kind: "status", key: "initiative" },
 { kind: "status", key: "blessing" }, { kind: "add-counter", index: 0 }, { kind: "custom-counter", index: 0 },
 { kind: "colour", id: "teal" }].forEach((c) => {
    try { G.applyAction(g, T.controlAction(g, 1, c, 1, true).action); } catch (e) { applied = false; }
});
ok(applied, "the engine takes every one of them");
same([g.players[1].cmdDamage[0][0], g.players[1].counters.cmdTax, g.players[1].counters.cmdTaxPartner,
      g.players[1].counters.poison, g.players[1].counters.rad, g.players[1].initiative, g.players[1].cityBlessing,
      g.players[1].customCounters, g.players[1].colour],
     [5, 1, 1, 5, 5, true, true, [{ name: "Speed", value: 4, max: 4 }], "teal"], "with the right result");
ok(!G.stepAllowed(g, T.controlAction(g, 1, { kind: "custom-counter", index: 0 }, 1, false).action)
   && !G.stepAllowed(g, T.controlAction(g, 1, { kind: "counter", key: "energy" }, -1, true).action),
   "a + at Speed's 4 and a − at 0 are skipped (no empty undo steps)");

section("open panel: layout");
let roomy = T.openLayout(402, 191, 2), low = T.openLayout(402, 150, 2);
same([roomy.padY, roomy.rowGap, low.padY, low.rowGap], [8, 6, 3, 3], "a low panel has less space around its rows");
ok(roomy.bodyTop === 8 + 44 + 6 && roomy.bodyH === 191 - 16 - 44 - 6 && roomy.rowH * 2 + roomy.gap === roomy.bodyH,
   "a 44-unit head, then two rows that fill the rest");
let fitsAll = true, pagedOk = true;
for (const [w, h, columns] of [[286, 174, 2], [366, 240, 2], [352, 180, 1], [382, 400, 1], [343, 150, 2],
                              [466, 185, 2], [352, 184, 3], [246, 160, 2], [223, 150, 3], [296, 170, 3], [208, 150, 3]]) {
    const m = T.openLayout(w, h, columns);
    const sheets = m.paged ? ["damage", "counters"] : ["both"];
    for (const sheet of sheets) {
        const tg = T.tileGrid(m, sheet);
        const right = m.pad + tg.x + tg.cols * tg.tileW + (tg.cols - 1) * m.gap;
        if (Math.abs(right - (w - m.pad)) > 1e-6 || tg.tileW < 44 - 1e-9) fitsAll = false;
        if (tg.boxes !== (sheet !== "counters")) pagedOk = false;
        if (T.openTiles(G.createGame(4, 40).players[0], sheet).length > tg.cols * 2) pagedOk = false;
    }
    if (m.switchW !== (m.paged ? 72 : w < 300 ? 92 : 112)) pagedOk = false;
}
ok(fitsAll, "boxes and tiles end at the panel's padding, every tile at least 44 units wide");
ok(pagedOk, "a two-page panel shows its boxes or its tiles, and has a narrower switch");
g = G.createGame(4, 40);
const tileKeys = (sheet) => T.openTiles(g.players[0], sheet).map((t) => t.kind === "nav" ? t.what + (t.arg ? ":" + t.arg : "") : t.key);
same(tileKeys("both"), ["poison", "energy", "experience", "rad", "monarch", "initiative", "blessing", "custom"],
     "one page: four counters, three statuses, Custom");
same(tileKeys("damage"), ["page:counters", "custom"], "two pages: Counters and Custom beside the boxes");
same(tileKeys("counters"), ["poison", "energy", "experience", "rad", "monarch", "initiative", "blessing", "page:damage"],
     "then the tiles, with Damage to go back");
G.applyAction(g, { type: "counter", player: 0, counter: "poison", delta: 3 });
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTax", delta: 1 });
G.applyAction(g, { type: "monarch", player: 0 });
G.applyAction(g, { type: "addCustomCounter", player: 0, name: "Storm" });
G.applyAction(g, { type: "addCustomStatus", player: 0, name: "Cursed" });
G.applyAction(g, { type: "customStatus", player: 0, index: 0 });
let tl = T.openTiles(g.players[0], "both");
same([tl[0].value, tl[0].on, tl[1].on, tl[4].on, tl[5].on, tl[7].value, tl[7].on], [3, true, false, true, false, 1, true],
     "a tile is on above 0 or when its status is; Custom counts what is on");
tl = T.openTiles(g.players[0], "damage");
same([tl[0].value, tl[0].label, tl[0].on], [2, "Counters", false], "Counters counts counters and statuses, not the tax");

section("open panel: boxes");
g = G.createGame(4, 40);
G.applyAction(g, { type: "cmdDamage", player: 0, source: 1, slot: 0, delta: 17 });
G.applyAction(g, { type: "cmdDamage", player: 0, source: 2, slot: 0, delta: 21 });
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTax", delta: 3 });
boxes = T.boxModel(g, 0);
p = T.openPart(box(boxes, 3), box(boxes, 3).parts[0], 72);
same([p.text, p.mode, p.font, p.marked], ["0", "plain", 20, false], "an empty box shows its 0");
p = T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 72);
same([p.mode, p.font, p.skull, p.badge], ["beside", 20, 16, 16], "16-20 in a whole box: the ! beside the number");
ok(T.openPart(box(boxes, 2), box(boxes, 2).parts[0], 72).mode === "beside", "21+ too: the skull beside it");
same(T.openPart(box(boxes, 0), box(boxes, 0).parts[0], 72).text, "+6", "tax shows as +2 per cast");
G.applyAction(g, { type: "partners", player: 1, value: true });
boxes = T.boxModel(g, 0);
p = T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 72);
same([p.mode, p.split, p.font <= 16, p.skull, p.badge], ["stacked", true, true, 14, 13], "in a half the mark goes above");
ok(T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 44).mode === "badge", "or onto the corner of a narrow half");
p = T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 72, undefined, 61);
same([p.mode, p.snug, p.frame, p.mark + p.numberH + p.gap + p.labelH], ["stacked", false, 6, 49],
     "a high half: mark, number and name at their usual spacing, inside the frame");
p = T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 72, undefined, 54.5);
ok(p.mode === "stacked" && p.snug && p.mark + p.numberH + p.gap + p.labelH <= 54.5 - p.frame * 2 && p.font <= 15,
   "a lower one (6 players): closer together, still inside the frame");
p = T.openPart(box(boxes, 1), box(boxes, 1).parts[0], 72, undefined, 47);
ok(p.mode === "badge" && p.numberH + p.gap + p.labelH + 5 <= 47 - p.frame, "too low for that: the corner badge");
p = T.openPart(box(boxes, 2), box(boxes, 2).parts[0], 72, undefined, 47);
ok(p.mode === "beside" && p.snug && p.numberH + p.gap + p.labelH <= 47 - p.frame * 2,
   "a low whole box keeps its mark beside the number, closer to the name");
ok(!T.openPart(box(boxes, 3), box(boxes, 3).parts[0], 72, undefined, 47).snug, "an unmarked box has no frame to clear");
same(T.openLabels(box(boxes, 0), box(boxes, 0).parts[0], "Player 1"), ["My tax"], "labels: the own box");
same(T.openLabels(box(boxes, 2), box(boxes, 2).parts[0], "Player 3"), ["Player 3", "P3"], "a whole box: the name");
same(T.openLabels(box(boxes, 1), box(boxes, 1).parts[1], "Rowan"), ["Row 2", "Ro 2", "Ro2", "R2"], "a half: name and number");
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: 1 });
boxes = T.boxModel(g, 0);
same(T.openLabels(box(boxes, 0), box(boxes, 0).parts[1], "x"), ["Tax 2", "Tx2", "T2"], "two taxes are numbered");
same([T.firstFit([50, 30, 10], 60), T.firstFit([50, 30, 10], 30), T.firstFit([50, 30, 10], 5)], [0, 1, 2],
     "the longest label that fits, else the shortest");

section("open panel: head");
let hm = T.openLayout(402, 191, 2);
let hf = T.headFit(hm, "40", false, [60, 20]);
same([hf.font, hf.name, hf.nameW, hf.lookW, hf.switchW, hf.gap], [30, 0, 60, 106, 112, 8], "room for the whole name");
hf = T.headFit(hm, "40", false, [400, 30]);
same([hf.name, hf.nameW], [1, 30], "a default name shortens to P3");
hf = T.headFit(hm, "40", false, [400]);
ok(hf.name === 0 && hf.nameW < 400 && hf.nameW >= 18, "a long own name is cut off");
hm = T.openLayout(250, 150, 3);
hf = T.headFit(hm, "-123", true, [160, 20]);
ok(hf.name === -1 && hf.lookW === 44 && hf.font < 26 && hf.skull <= 16 && hf.gap === 4,
   "no room: the name goes, then life, skull and switch give way");
let headsFit = true;
for (const [w, h, columns] of [[286, 174, 2], [246, 160, 2], [223, 150, 3], [208, 150, 3], [352, 184, 3], [402, 191, 2]])
    for (const life of ["0", "40", "120", "-99", "-1234"]) for (const dead of [false, true]) {
        const m = T.openLayout(w, h, columns);
        const f = T.headFit(m, life, dead, [70, 22]);
        const used = 2 + life.length * T.DIGIT_EM * f.font + f.whoGap + (f.skull ? f.skull + f.whoGap : 0) + f.lookW
            + f.gap * 2 + f.switchW + 44;
        // five characters in the narrowest two-page panel is past what the steps can do
        if (used > m.inner + 0.5 && !(life.length >= 5 && w < 230)) headsFit = false;
        if (f.font < 16 || f.lookW < 44 || f.switchW < 60) headsFit = false;
    }
ok(T.DIGIT_EM > 0.5, "(the digit width is known)");
ok(headsFit, "life, colour button, switch and tick fit every panel, no target under 44 units");

section("open panel: custom view and picker");
hm = T.openLayout(286, 174, 2);
let cl = T.customLayout(hm, 5, 0);
ok(cl.tileW >= 66 && cl.tileH >= 44 && cl.cols * cl.tileW + (cl.cols - 1) * cl.gap === hm.inner
   && Math.abs(cl.rows * cl.tileH + (cl.rows - 1) * cl.gap - hm.bodyH) < 1e-9, "the custom grid fills the body");
same([cl.pages, cl.start, cl.end], [1, 0, 5], "one page when everything fits");
cl = T.customLayout(hm, 13, 1);
same([cl.pages, cl.page, cl.start, cl.end], [2, 1, cl.cells - 1, 13], "else pages, the last cell for More");
same([T.revealPage(8, 13, 8), T.revealPage(3, 13, 8), T.revealPage(7, 8, 8)], [1, 0, 0], "a new tile's page");
let look = T.lookLayout(T.openLayout(402, 191, 2));
same([look.cols, look.rows, look.titled, look.cells.length], [6, 2, true, 12], "the picker: 6 by 2 under a title");
same(look.cells.map((c) => c.kind === "colour" ? c.id : c.kind),
     ["white", "blue", "black", "red", "green", "back", "gold", "grey", "purple", "teal", "pink", "edit"],
     "the five Magic colours and the tick on top, Edit name last");
ok(look.cellH >= 44 && look.cellW >= 44, "every swatch at least 44 units");
look = T.lookLayout(T.openLayout(402, 100, 2));
ok(!look.titled && look.top === 0 && look.cellH >= 44, "no title when the rows would get under 44 units");
look = T.lookLayout(T.openLayout(223, 150, 3));
same([look.cols, look.rows, look.titled, look.cells[3].kind, look.cells[11].kind], [4, 3, false, "back", "edit"],
     "a two-page panel: 4 by 3, the tick still top right");
ok(look.cellW >= 44 && look.cellH >= 44, "still 44 units");

ok(T.rollD20(() => 0) === 1 && T.rollD20(() => 0.9999) === 20, "a d20 is 1 to 20");
ok(T.flipCoin(() => 0.2) === "Heads" && T.flipCoin(() => 0.7) === "Tails", "a coin is Heads or Tails");

done();
