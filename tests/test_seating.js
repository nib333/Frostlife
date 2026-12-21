/* Where the players sit in the around-the-table layout.
 * run: node tests/test_seating.js */
"use strict";
const { ok, same, throws, section, done } = require("./lib/harness.js");
const S = require("./lib/qmljs.js").load("seating.js");

/* A seat map drawn as text: rows far to near, "|" a tall box, "." a gap,
 * "T" the player's own tax box, other seats 1-based. */
function drawn(count, player) {
    const { columns, boxes } = S.seatMap(count, player);
    return [0, 1].map((row) => Array.from({ length: columns }, (_, column) => {
        const b = boxes.find((x) => x.column === column && (x.row === row || x.tall));
        return !b ? "." : (b.seat === player ? "T" : String(b.seat + 1)) + (b.tall ? "|" : "");
    }).join(" ")).join(" / ");
}

/* Does every seat share an edge with the bar? */
function touchesBar(s, i) {
    const grid = s.areas.map((row) => row.split(" "));
    const near = (r, c) => [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
        .some(([y, x]) => grid[y] && grid[y][x] === "bar");
    return grid.some((row, r) => row.some((a, c) => a === "s" + i && near(r, c)));
}

section("seat maps");
same([1, 3, 0, 2, 2, 0, 3, 1, 1, 3, 0, 2, 2, 0, 3, 1],
     [0, 1, 2, 3].map((p) => S.seatMap(4, p).boxes.map((b) => b.seat)).reduce((a, b) => a.concat(b), []),
     "4 players: far left, far right, near left, near right, as each player sees the table");
same([0, 1].map((p) => drawn(2, p)), ["2 / T", "1 / T"], "2 players");
same([0, 1, 2].map((p) => drawn(3, p)), ["2 3| / T 3|", "3| 1 / 3| T", "1| T| 2| / 1| T| 2|"], "3 players");
same([0, 1, 2, 3, 4].map((p) => drawn(5, p)), [
    "2 4 5| / T 3 5|", "5| 3 1 / 5| 4 T", "2 4 5| / 1 T 5|", "5| 3 1 / 5| T 2", "1 T| 2 / 3 T| 4"],
    "5 players");
same([0, 1, 2, 3, 4, 5].map((p) => drawn(6, p)), [
    "2 4 6 / T 3 5", "5 3 1 / 6 4 T", "2 4 6 / 1 T 5", "5 3 1 / 6 T 2", "2 4 6 / 1 3 T", "5 3 1 / T 4 2"],
    "6 players");
let allGood = true;
for (let n = 2; n <= 6; n++) for (let p = 0; p < n; p++) {
    const { columns, boxes } = S.seatMap(n, p);
    const seats = boxes.map((b) => b.seat).sort((a, b) => a - b).join();
    const cells = [];
    boxes.forEach((b) => { if (b.tall) cells.push(b.column + ":0", b.column + ":1"); else cells.push(b.column + ":" + b.row); });
    if (seats !== [...Array(n).keys()].join() || new Set(cells).size !== cells.length || columns > 3) allGood = false;
}
ok(allGood, "every count: each seat once, the own seat once, nothing overlapping, at most 3 columns");

section("the bar and the edges");
for (let n = 2; n <= 6; n++) {
    const s = S.SEATINGS[n];
    ok(s.faces.length === n && [...Array(n).keys()].every((i) => touchesBar(s, i)), n + " players: every seat touches the bar");
    same([...new Set(s.regions.join(" ").split(" "))], n === 2 ? ["top", "bottom"] : ["left", "right"],
         n + " players: the die has a face for " + (n === 2 ? "each end" : "each long side, and no third one"));
}
same(S.edgesOf(2), ["top", "bottom"], "2 players sit at the ends");
same(S.edgesOf(5), ["left", "right", "bottom"], "5 players: both sides and the bottom");
ok(S.SEATINGS[5].bar === "column" && S.SEATINGS[6].bar === "column" && S.SEATINGS[4].bar === "row",
   "a spine for 5 and 6, a bar across for 2-4");
throws(() => S.seatingOf(7), "no seating for 7 players");

section("turning (landscape)");
const mapsOf = (n, s) => [...Array(n).keys()].map((p) => {
    const ax = { left: { ahead: [1, 0], right: [0, 1] }, right: { ahead: [-1, 0], right: [0, -1] },
        bottom: { ahead: [0, -1], right: [1, 0] }, top: { ahead: [0, 1], right: [-1, 0] } }[s.faces[p]];
    const [px, py] = s.at[p];
    const r = (v) => Math.round(v * 100) || 0;
    return s.at.map(([x, y]) => [r((x - px) * ax.right[0] + (y - py) * ax.right[1]),
                                 r((x - px) * ax.ahead[0] + (y - py) * ax.ahead[1])]);
});
for (let n = 2; n <= 6; n++) {
    ok(S.seatingOf(n) === S.SEATINGS[n] && S.seatingOf(n, 0) === S.SEATINGS[n], n + ": no turn is the portrait seating itself");
    const four = S.turnSeating(S.seatingOf(n, 3), 1);
    ok(["columns", "rows", "bar", "areas", "faces", "regions"].every((k) =>
        JSON.stringify(four[k]) === JSON.stringify(S.SEATINGS[n][k])), n + ": four turns come back");
    same(S.seatingOf(n, -1), S.seatingOf(n, 3), n + ": −1 turn is 3 turns");
    let sameView = true, touch = true;
    for (const t of [1, 2, 3]) {
        const s = S.seatingOf(n, t);
        if (JSON.stringify(mapsOf(n, s)) !== JSON.stringify(mapsOf(n, S.SEATINGS[n]))) sameView = false;
        for (let i = 0; i < n; i++) if (!touchesBar(s, i)) touch = false;
    }
    ok(sameView, n + ": every seat sees the others where they were, at every turn");
    ok(touch, n + ": turned, every seat still touches the bar");
}
const s4 = S.seatingOf(4, 1);
same(s4.areas, ["s1 bar s3", "s0 bar s2"], "4 players, one quarter turn: areas");
same(s4.faces, ["bottom", "top", "bottom", "top"], "and faces");
same([s4.columns, s4.rows, s4.bar], ["1fr 52u 1fr", "1fr 1fr", "column"], "and tracks");
same(S.seatingOf(5, 1).areas, ["s1 s3 s4", "bar bar s4", "s0 s2 s4"], "5 players, one quarter turn");
same(S.seatingOf(4, 3).areas, ["s2 bar s0", "s3 bar s1"], "three quarter turns: the mirror image");
const degrees = { bottom: 0, left: 90, top: 180, right: 270 };
ok([0, 1, 2, 3, 4, -1].every((t) => ((degrees[S.uprightEdge(t)] - 90 * t) % 360 + 360) % 360 === 0),
   "uprightEdge undoes every turn");
same(["bottom", "left", "top", "right"].map(S.rotationFor), [0, 90, 180, -90], "panel rotation per edge");

section("the grid in pixels");
same(S.trackSizes("1fr 52u 1fr", 1000, 2), [448, 104, 448], "fixed tracks scale with the unit, fractions share the rest");
same(S.trackSizes("3fr 52u 2fr", 552, 1), [300, 52, 200], "uneven fractions");
same(S.trackSizes("1fr 52u", 40, 1), [0, 52], "fractions never go negative");
throws(() => S.trackSizes("1fr 52px", 100, 1), "only fr and u tracks");
// a 1080 × 2400 phone, unit = 1080 / 390
const u = 1080 / 390;
const t4 = S.tableLayout(4, 0, 1080, 2400, u);
ok(Math.abs(t4.bar.height - 52 * u) < 1e-9 && t4.bar.width === 1080 && t4.bar.direction === "row", "4 players: the bar runs across");
ok(t4.seats[0].x === 0 && t4.seats[1].x === 540 && t4.seats[2].y === t4.bar.y + t4.bar.height,
   "seats around it");
same(t4.seats.map((s) => s.rotation), [90, -90, 90, -90], "side seats turn toward their players");
const t5 = S.tableLayout(5, 0, 1080, 2400, u);
ok(t5.bar.direction === "column" && Math.abs(t5.bar.width - 44 * u) < 1e-9, "5 players: a spine");
ok(t5.seats[4].width === 1080 && t5.seats[4].rotation === 0, "the fifth player sits upright, full width");
ok(Math.abs(t5.seats[0].height / t5.seats[4].height - 5 / 4) < 1e-9, "heights 5:5:4");
ok(Math.abs(t5.bar.height - (t5.seats[0].height + t5.seats[2].height)) < 1e-9, "the spine reaches the bottom seat");
let fits = true;
for (let n = 2; n <= 6; n++) for (const t of [0, 1, 2, 3]) {
    const L = S.tableLayout(n, t, t % 2 ? 2400 : 1080, t % 2 ? 1080 : 2400, u);
    const W = t % 2 ? 2400 : 1080, H = t % 2 ? 1080 : 2400;
    const area = L.seats.concat([L.bar]).reduce((a, r) => a + r.width * r.height, 0);
    if (Math.abs(area - W * H) > 1e-3) fits = false;
}
ok(fits, "every count and turn: seats and bar tile the whole screen");
const a3 = S.areaRects(S.seatingOf(3), 300, 552, 1);
ok(a3.s2.width === 300 && a3.s2.height === 200 && a3.bar.y === 300, "an area spanning two columns");

section("gaps, touch areas and the camera");
const g = 6, pad = 6;
let tiles = true, cover = true, inside = true;
for (let n = 2; n <= 6; n++) {
    const L = S.tableLayout(n, 0, 1080, 2400, u, g, pad);
    const areas = L.seats.concat([L.bar]);
    // the touch areas tile the screen exactly, gutters included
    const touchArea = areas.reduce((a, r) => a + r.touch.width * r.touch.height, 0);
    if (Math.abs(touchArea - 1080 * 2400) > 1e-3) cover = false;
    for (const r of areas) {
        if (r.x < pad - 1e-9 || r.y < pad - 1e-9 || r.x + r.width > 1080 - pad + 1e-9
            || r.y + r.height > 2400 - pad + 1e-9) inside = false;
        if (r.touch.x > r.x || r.touch.y > r.y || r.touch.x + r.touch.width < r.x + r.width
            || r.touch.y + r.touch.height < r.y + r.height) tiles = false;
    }
}
ok(inside, "every area keeps the margin");
ok(tiles, "every touch area holds its own area");
ok(cover, "the touch areas cover the whole screen, gutters included");
const g4 = S.tableLayout(4, 0, 1080, 2400, u, g, pad);
ok(Math.abs(g4.seats[1].x - (g4.seats[0].x + g4.seats[0].width + g)) < 1e-9, "a gap between neighbours");
ok(Math.abs(g4.bar.height - 52 * u) < 1e-9, "fixed tracks keep their size with gaps");
same(g4.seats.map((s) => s.atTop), [true, true, false, false], "which seats reach the top of the screen");
same(g4.seats.map((s) => S.cutoutEdge(s.face, s.atTop)), ["left", "right", "", ""],
     "the camera sits at a top side seat's local left or right");
const g2 = S.tableLayout(2, 0, 1080, 2400, u, g, pad);
same(g2.seats.map((s) => S.cutoutEdge(s.face, s.atTop)), ["bottom", ""], "and at the top end seat's strip");
ok(S.tableLayout(6, 0, 1080, 2400, u, g, pad).bar.atTop && !g4.bar.atTop, "the spine reaches the top, the bar not");

section("the camera's share of the screen");
const cut = 70;
let lifted = true, tilesAll = true;
for (let n = 2; n <= 6; n++) {
    const plain = S.tableLayout(n, 0, 1080, 2400 - cut, u, g, pad);
    const L = S.tableLayoutCut(n, 0, 1080, 2400, u, g, pad, cut);
    const before = plain.seats.concat([plain.bar]), after = L.seats.concat([L.bar]);
    after.forEach((r, i) => {
        const p = before[i];
        const want = p.atTop ? [p.x, p.y, p.width, p.height + cut] : [p.x, p.y + cut, p.width, p.height];
        if (JSON.stringify([r.x, r.y, r.width, r.height]) !== JSON.stringify(want)) lifted = false;
        if (r.atTop !== p.atTop || r.face !== p.face) lifted = false;
    });
    const area = after.reduce((a, r) => a + r.touch.width * r.touch.height, 0);
    if (Math.abs(area - 1080 * 2400) > 1e-3) tilesAll = false;
}
ok(lifted, "the table sits below the camera, and what reaches the top grows up to the edge");
ok(tilesAll, "the touch areas still cover the whole screen");
same(S.tableLayoutCut(4, 0, 1080, 2400, u, g, pad, 0), S.tableLayout(4, 0, 1080, 2400, u, g, pad), "no cut: the plain table");
ok(S.tableLayoutCut(4, 0, 0, 0, u, g, pad, cut) === null && S.tableLayoutCut(4, 0, 1080, cut, u, g, pad, cut) === null,
   "nothing while the screen has no size");

section("a page that turns with the phone");
same([0, 90, 180, 270, 360, -90].map(S.turnsOf), [0, 1, 2, 3, 0, 3], "the page's rotation as quarter turns of the table");
same([undefined, NaN, 89.6].map(S.turnsOf), [0, 0, 1], "no rotation yet is no turn");
same([0, 1, 2, 3].map(S.uprightRotation), [0, 90, 180, -90], "upright in a turned table: the page's own rotation");
same([0, 1, 2, 3].map(S.cameraEdge), ["top", "left", "bottom", "right"], "where the camera lies on the page");
ok([0, 1, 2, 3].every((t) => S.seatingOf(2, t).faces[0] === S.cameraEdge(t)),
   "that is the edge the top seat of two is drawn at when the grid itself is turned");

section("the bar's buttons");
// 4 players: the bar across the table, 1080 px less two 12 px margins, 52 units thick
const bw = 1056, bt = 52 * u;
const b0 = S.barButtons(5, "row", 0, bw, bt, u, 0);
ok(Math.abs(b0.width - 60 * u) < 1e-9 && Math.abs(b0.height - 48 * u) < 1e-9 && b0.rotation === 0,
   "across the page: 60 × 48 units, upright");
const share = (bw - 5 * 60 * u) / 5;
ok(b0.cells.every((c, i) => Math.abs(c.x - (share * (i + 0.5) + 60 * u * i)) < 1e-9
                            && Math.abs(c.y - (bt - 48 * u) / 2) < 1e-9),
   "spread along the bar with half a share at each end, centred across it");
const b1 = S.barButtons(5, "row", 1, bw, bt, u, 0);
ok(Math.abs(b1.width - 60 * u) < 1e-9 && Math.abs(b1.height - 44 * u) < 1e-9 && b1.rotation === 90,
   "a quarter turn: the reader's 44 × 60 units, lying along the bar, content turned upright");
const gap = (bw - 5 * 60 * u) / 6;
ok(b1.cells.every((c, i) => Math.abs(c.x - (gap * (5 - i) + 60 * u * (4 - i))) < 1e-9),
   "with equal gaps, and the first button at the reader's top: the far end of the bar");
const b3 = S.barButtons(5, "row", 3, bw, bt, u, 0);
ok(b3.rotation === -90 && b3.cells.every((c, i) => Math.abs(c.x - (gap * (i + 1) + 60 * u * i)) < 1e-9),
   "the other quarter turn: the same, in the bar's own order");
same(S.barButtons(5, "row", 2, bw, bt, u, 0).cells.map((c) => c.x), b0.cells.map((c) => c.x).reverse(),
     "upside down: the portrait bar in reverse");
// 6 players: the spine, 44 units thick, 2400 px less the margins, 70 px of camera
const st = 44 * u, sl = 2376, cam = 70;
const s0 = S.barButtons(5, "column", 0, st, sl, u, cam);
const sgap = (sl - cam - 5 * 60 * u) / 6;
ok(Math.abs(s0.width - 44 * u) < 1e-9 && Math.abs(s0.height - 60 * u) < 1e-9
   && s0.cells.every((c, i) => Math.abs(c.y - (cam + sgap * (i + 1) + 60 * u * i)) < 1e-9 && Math.abs(c.x) < 1e-9),
   "the spine: 44 × 60 units with equal gaps, below the camera");
const s1 = S.barButtons(5, "column", 1, st, sl, u, cam);
const sshare = (sl - cam - 5 * 60 * u) / 5;
ok(Math.abs(s1.width - 44 * u) < 1e-9 && Math.abs(s1.height - 60 * u) < 1e-9 && s1.rotation === 90
   && s1.cells.every((c, i) => Math.abs(c.y - (cam + sshare * (i + 0.5) + 60 * u * i)) < 1e-9),
   "a quarter turn: the reader sees a bar across, 60 wide and as thick as the spine, in the spine's own order");
same(S.barButtons(5, "column", 3, st, sl, u, cam).cells.map((c) => c.y), s1.cells.map((c) => c.y).reverse(),
     "the other quarter turn: reversed, so the first button is at the reader's left");
let barFits = true, readerOrder = true;
for (const dir of ["row", "column"])
    for (let t = 0; t < 4; t++) {
        const row = dir === "row", w = row ? bw : st, h = row ? bt : sl;
        const B = S.barButtons(5, dir, t, w, h, u, cam);
        const clear = row ? 0 : cam;
        B.cells.forEach((c, i) => {
            if (c.x < -1e-9 || c.y < clear - 1e-9 || c.x + B.width > w + 1e-9 || c.y + B.height > h + 1e-9) barFits = false;
            if (i && Math.abs(row ? c.x - B.cells[i - 1].x : c.y - B.cells[i - 1].y) < B[row ? "width" : "height"] - 1e-9) barFits = false;
        });
        // the first button's centre, turned onto the page: left of or above the last one's
        const turnPt = (c) => {
            let x = c.x + B.width / 2, y = c.y + B.height / 2, W = w, H = h;
            for (let k = 0; k < t; k++) { const nx = y, ny = W - x; x = nx; y = ny; const s = W; W = H; H = s; }
            return [x, y];
        };
        const a = turnPt(B.cells[0]), z = turnPt(B.cells[4]);
        if (!(a[0] < z[0] - 1 || a[1] < z[1] - 1) || a[0] > z[0] + 1 || a[1] > z[1] + 1) readerOrder = false;
    }
ok(barFits, "every bar and turn: the buttons lie inside the bar, clear of the camera, without overlapping");
ok(readerOrder, "every bar and turn: the first button is the reader's leftmost or topmost");
ok(S.barButtons(5, "column", 0, st, 200, u, 0).height === 40, "a short spine: the buttons give way");

done();
