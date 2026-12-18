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

done();
