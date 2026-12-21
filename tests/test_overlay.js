/* What opens over the table layout: the big die and coin, the menu
 * card, the quick New game and End game on the table.
 * run: node tests/test_overlay.js */
"use strict";
const { ok, same, section, done } = require("./lib/harness.js");
const G = require("../qml/js/gamestate.js");
const S = require("../qml/js/seating.js");
const O = require("./lib/qmljs.js").load("overlay.js");

const near = (a, b) => Math.abs(a - b) < 1e-6;
// the phone: 1080 × 2400 px, 390 units across
const W = 390, H = 2400 / (1080 / 390);

section("the big die and coin");
const edgesOf = (n) => O.rollLayout(n, "d20", W, H).faces.map((f) => f.edge);
same([2, 3, 4, 5, 6].map(edgesOf),
     [["top", "bottom"], ["left", "right"], ["left", "right"], ["left", "right"], ["left", "right"]],
     "two faces: one for each long side, also at 3 and 5 players; with two players one for each end");
let turned = true;
for (let n = 2; n <= 6; n++)
    for (const f of O.rollLayout(n, "coin", W, H).faces)
        if (f.rotation !== S.rotationFor(f.edge)) turned = false;
ok(turned, "each face is turned to its edge, like the seats there");
const d4 = O.rollLayout(4, "d20", W, H);
ok(near(d4.w, 312) && near(d4.h, 312 * 1.155), "the die is 80 % of the screen's width, a hexagon point up");
ok(near(O.rollLayout(4, "coin", W, H).h, 312), "the coin is round");
ok(near(O.rollLayout(4, "d20", 866, 390).w, 0.46 * 390) && O.rollLayout(4, "d20", 2000, 2000).w === 420,
   "never more than 46 % of the height, or 420 units");
same(d4.faces.map((f) => [f.cx, f.cy].map(Math.round)), [[86, 180], [226, 180]],
     "two long sides: a half each, a little in from the edge");
const d2 = O.rollLayout(2, "d20", W, H);
ok(near(d2.faces[0].cx, 156) && d2.faces[0].cy < d2.h / 2 && d2.faces[1].cy > d2.h / 2
   && near(d2.faces[0].cy + d2.faces[1].cy, d2.h), "two ends: one above the other, mirrored");
for (const kind of ["d20", "coin"])
    same([3, 5, 6].map((n) => O.rollLayout(n, kind, W, H)), [4, 4, 4].map((n) => O.rollLayout(n, kind, W, H)),
         "the " + kind + " at 3, 5 and 6 players is the one at 4: same size, faces and font");
let insideAll = true;
for (let n = 2; n <= 6; n++)
    for (const kind of ["d20", "coin"]) {
        const L = O.rollLayout(n, kind, W, H);
        for (const f of L.faces) if (f.cx <= 0 || f.cx >= L.w || f.cy <= 0 || f.cy >= L.h) insideAll = false;
    }
ok(insideAll, "every face is centred inside the shape");
ok(near(d4.font, 312 * 0.36) && near(O.rollLayout(4, "coin", W, H).font, 312 * 0.2),
   "numbers are larger than words");

section("the upright cards and the camera");
same(O.cardRoom(390, 844, "top", 28), { width: 390, height: 816, dx: 0, dy: 14 },
     "the phone upright: the card's room starts below the camera");
same(O.cardRoom(844, 390, "left", 28), { width: 816, height: 390, dx: 14, dy: 0 },
     "on its side: the camera is at one end of the page");
same(O.cardRoom(844, 390, "right", 28), { width: 816, height: 390, dx: -14, dy: 0 }, "or at the other");
same(O.cardRoom(390, 844, "bottom", 28), { width: 390, height: 816, dx: 0, dy: -14 }, "upside down: below the card");
same(O.cardRoom(390, 844, "top", 0), { width: 390, height: 844, dx: 0, dy: 0 }, "no camera: the whole page");
const side = O.cardRoom(844, 390, "left", 28);
ok(O.menuLayout(9, side.width, side.height).height <= side.height - 2 * O.CARD_MARGIN
   && O.menuLayout(8, side.width, side.height).tileH === O.MENU.row,
   "the menu card fits a page on its side, with Redo too, and three rows keep their full height");
ok(O.quickLayout(6, side.width).height <= side.height - 2 * O.CARD_MARGIN && O.quickLayout(6, side.width).width === 480,
   "so does the quick New game for six");

section("the menu card");
let g = G.createGame(4, 40);
same(O.menuItems(g).map((i) => i.id),
     ["newgame", "endgame", "reset", "history", "settings", "tools", "stats", "undo"],
     "the pulley's entries, in its order; no Redo with nothing to redo");
ok(O.menuItems(g).filter((i) => !i.enabled).map((i) => i.id).join() === "undo", "Undo is greyed with nothing to undo");
ok(O.menuItems(g)[2].label === "Reset (life 40)", "Reset names the starting life");
G.applyAction(g, { type: "life", player: 0, delta: -1 });
ok(O.menuItems(g).every((i) => i.enabled) && O.menuItems(g).length === 8, "after a change Undo is live");
G.undo(g);
same(O.menuItems(g).slice(-2).map((i) => [i.id, i.enabled]), [["undo", false], ["redo", true]], "Redo is there after an undo");
same(["newgame", "endgame", "reset", "undo", "redo", "history", "settings", "tools", "stats"].map(O.menuKind),
     ["quick", "end", "game", "game", "game", "page", "page", "page", "page"],
     "New game and End game stay on the table; the rest act or open a page");
const m8 = O.menuLayout(8, W, H);
ok(near(m8.tileW, (390 - 24 - 24 - 16) / 3) && m8.tileH === 104 && near(m8.width, 366), "three tiles across the phone, 104 units high");
same(m8.cells.map((c) => [Math.round(c.x / (m8.tileW + 8)), Math.round(c.y / 112)]),
     [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2]], "tiles in reading order");
ok(near(m8.close.x, 2 * (m8.tileW + 8)) && m8.close.y === 2 * 112 && m8.height === 3 * 104 + 16 + 24,
   "8 entries: Close fills the last row");
const m9 = O.menuLayout(9, W, H);
ok(near(m9.close.x, 2 * (m9.tileW + 8)) && m9.close.y === 3 * 112 && m9.height === 4 * 104 + 24 + 24,
   "9 entries: Close alone at the right end of a fourth row");
ok(O.menuLayout(9, 2000, H).tileW === 150, "a tile is never wider than 150 units");
const low = O.menuLayout(9, 866, 390);
ok(low.height <= 390 - 24 + 1e-6 && low.tileH >= 72, "on a low screen the rows give way first");

section("quick New game");
const q4 = O.quickLayout(4, W), q5 = O.quickLayout(5, W), q2 = O.quickLayout(2, W);
ok(q4.width === 366 && O.quickLayout(4, 866).width === 480, "the card: the screen's width less a margin, 480 units at most");
same(q5.names.map((p) => [p.x > 100 ? 1 : 0, Math.round((p.y - q5.names[0].y) / 28)]),
     [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], "names in two columns, seat order");
ok(near(q4.nameW * 2 + 14, q4.inner) && near(q4.buttonW * 3 + 16, q4.inner), "names and buttons share the card's inner width");
ok(q5.height - q4.height === 28 && q4.height - q2.height === 28, "a row of names more makes the card that much taller");
ok(q4.buttonsTop + q4.buttonH + 16 === q4.height && q4.buttonH === 72, "the three buttons close the card, 72 units high");
ok(q4.names[0].y === q4.headTop + q4.headH + 12, "the names follow the head line");

section("End game on the table");
g = G.createGame(4, 40);
ok(O.soleSurvivor(g.players) === -1, "nobody is the likely winner while several are alive");
[0, 1, 3].forEach((p) => G.applyAction(g, { type: "life", player: p, delta: -40 }));
ok(g.players[0].dead && O.soleSurvivor(g.players) === 2, "the one player still alive is");
G.applyAction(g, { type: "life", player: 2, delta: -40 });
ok(O.soleSurvivor(g.players) === -1, "and nobody when all are out");
G.undo(g);
G.applyAction(g, { type: "colour", player: 1, colour: "pink" });
const seats = O.seatPlayers(g);
same(seats.map((p) => p.likely), [false, false, true, false], "the likely winner is marked");
same(seats.map((p) => p.dead), [true, true, false, true], "eliminated players are too");
same(seats.map((p) => p.colour), G.playerColours(g.players), "everyone in their own colour");
ok(seats[1].colour === "pink" && seats[0].name === g.players[0].name, "names and chosen colours as on the table");
ok(O.endNameFont("Niko") === 28 && O.endNameFont("Twelve chars") === 28 && O.endNameFont("Thirteen char") === 19,
   "a name of more than 12 letters is written smaller");
ok(O.endNameRoom(280, 0) === 280 - 24 - 13 - 7 && O.endNameRoom(280, 2) === O.endNameRoom(280, 0) - 62
   && O.endNameRoom(40, 2) === 0, "a name gets what its dot and icons leave");
same(O.endCancel("row", 52, false), { width: 110, height: 52, font: 13 }, "Cancel in the bar: wide, and as thick as the bar");
same(O.endCancel("column", 44, false), { width: 44, height: 64, font: 11 }, "in the spine: narrow and taller");
same([O.endCancel("row", 52, true).width, O.endCancel("column", 44, true).width], [44, 110],
     "a quarter turn swaps the two");

done();
