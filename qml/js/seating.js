/*
 * seating.js — where the players sit in the around-the-table layout,
 * for 2-6 players. Pure JavaScript, ES5, no QML dependencies.
 *
 * Seats keep the places and numbers they have in the classic layout
 * (pairs from the top, an odd last player alone at the bottom, two
 * players one above the other), so switching layouts moves nobody.
 *
 * Each count is a grid. `columns` and `rows` are track lists ("1fr
 * 52u 1fr": fractions of what is left, or fixed sizes in layout units);
 * `areas` has one cell per seat (s0, s1, ...) and one for the centre
 * bar, which every seat touches: a row across the phone for 2-4
 * players, a column along it (the spine) for 5 and 6. `faces` is the
 * edge of the phone each player sits at: "left" and "right" are the
 * long sides, "top" and "bottom" the short ends. `at` is each seat's
 * place on the table in grid units, used only to work out how the
 * others sit as one player sees them (seatMap). `regions` divides the
 * big die or coin into one face per edge (areas, top to bottom).
 *
 * These are the portrait seatings. Landscape is the same table turned a
 * quarter turn as a whole (turnSeating), so every player still sees the
 * others where they were, and seatMap needs no turn.
 */

var SEATINGS = {
    2: { columns: "1fr", rows: "1fr 52u 1fr", bar: "row",
         areas: ["s0", "bar", "s1"],
         faces: ["top", "bottom"], at: [[0, 0], [0, 1]],
         regions: ["top", "bottom"] },
    3: { columns: "1fr 1fr", rows: "3fr 52u 2fr", bar: "row",
         areas: ["s0 s1", "bar bar", "s2 s2"],
         faces: ["left", "right", "bottom"], at: [[0, 0], [1, 0], [0.5, 1]],
         regions: ["left right", "bottom bottom"] },
    4: { columns: "1fr 1fr", rows: "1fr 52u 1fr", bar: "row",
         areas: ["s0 s1", "bar bar", "s2 s3"],
         faces: ["left", "right", "left", "right"], at: [[0, 0], [1, 0], [0, 1], [1, 1]],
         regions: ["left right"] },
    5: { columns: "1fr 44u 1fr", rows: "5fr 5fr 4fr", bar: "column",
         areas: ["s0 bar s1", "s2 bar s3", "s4 s4 s4"],
         faces: ["left", "right", "left", "right", "bottom"],
         at: [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 2]],
         regions: ["left right", "bottom bottom"] },
    6: { columns: "1fr 44u 1fr", rows: "1fr 1fr 1fr", bar: "column",
         areas: ["s0 bar s1", "s2 bar s3", "s4 bar s5"],
         faces: ["left", "right", "left", "right", "left", "right"],
         at: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
         regions: ["left right"] }
};

function cellsOf(row) { return row.trim().split(/\s+/); }
function quarter(n) { return ((Math.round(n) % 4) + 4) % 4; }

/* The seating for `count` players, turned `turns` quarter turns
 * counterclockwise (0 = portrait as above). */
function seatingOf(count, turns) {
    var s = SEATINGS[count];
    if (!s) throw new Error("no table seating for " + count + " players");
    return turnSeating(s, turns || 0);
}

/* ---- landscape: the portrait table turned ----
 * One counterclockwise quarter turn moves what was at the top edge to
 * the left, the left to the bottom, and so on. A point (x, y) of a
 * W-wide table goes to (y, W - x): the old columns, last first, become
 * the rows, and the old rows the columns. The bar turns with the grid,
 * so every seat still touches it. */
var CCW = { top: "left", left: "bottom", bottom: "right", right: "top" };

function turnAreas(areas) {
    var grid = areas.map(cellsOf), columns = grid[0].length, out = [];
    for (var r = 0; r < columns; r++)
        out.push(grid.map(function (row) { return row[columns - 1 - r]; }).join(" "));
    return out;
}

function turnOnce(s) {
    var width = 0;
    s.at.forEach(function (p) { if (p[0] > width) width = p[0]; });
    return {
        columns: s.rows,
        rows: cellsOf(s.columns).reverse().join(" "),
        bar: s.bar === "row" ? "column" : "row",
        areas: turnAreas(s.areas),
        faces: s.faces.map(function (f) { return CCW[f]; }),
        at: s.at.map(function (p) { return [p[1], width - p[0]]; }),
        regions: turnAreas(s.regions).map(function (row) {
            return cellsOf(row).map(function (e) { return CCW[e]; }).join(" ");
        })
    };
}

function turnSeating(seating, turns) {
    var s = seating;
    for (var i = 0; i < quarter(turns); i++) s = turnOnce(s);
    return s;
}

/* The edge whose facing undoes `turns`: something in a turned grid
 * drawn facing that edge is upright on the screen. */
function uprightEdge(turns) { return ["bottom", "left", "top", "right"][quarter(turns)]; }

/* The rotation, in degrees clockwise, that makes a panel's local bottom
 * edge lie along `edge` of the screen (its player reads it upright). */
function rotationFor(edge) {
    return { bottom: 0, left: 90, top: 180, right: -90 }[edge];
}

/* ---- seat map ----
 * Looking across the table from each edge: which way is ahead and
 * which is the player's right, in screen directions (y grows down). */
var AXES = {
    left: { ahead: [1, 0], right: [0, 1] },
    right: { ahead: [-1, 0], right: [0, -1] },
    bottom: { ahead: [0, -1], right: [1, 0] },
    top: { ahead: [0, 1], right: [-1, 0] }
};

/* Every seat as `player` sees the table: columns from their left to
 * their right, and in each column the far seat above the near one. A
 * column with one seat only (someone at an end of the table, or the
 * player between two others) is one tall box. The player's own seat is
 * their commander tax.
 *   → { columns, boxes: [{ seat, column, row, tall }] }  row 0 = far,
 *     in reading order: the far row, then the near one */
function seatMap(count, player) {
    var s = seatingOf(count);
    var axes = AXES[s.faces[player]];
    var px = s.at[player][0], py = s.at[player][1];
    function dot(v, w) { return v[0] * w[0] + v[1] * w[1]; }
    var seen = s.at.map(function (p, seat) {
        var rel = [p[0] - px, p[1] - py];
        return { seat: seat, side: Math.round(dot(rel, axes.right) * 100), depth: dot(rel, axes.ahead) };
    });
    var sides = [];
    seen.forEach(function (v) { if (sides.indexOf(v.side) < 0) sides.push(v.side); });
    sides.sort(function (a, b) { return a - b; });
    var boxes = [];
    sides.forEach(function (side, column) {
        var here = seen.filter(function (v) { return v.side === side; })
                       .sort(function (a, b) { return b.depth - a.depth; });
        if (here.length > 2) throw new Error("three seats in one column");
        here.forEach(function (v, row) {
            boxes.push({ seat: v.seat, column: column, row: row, tall: here.length === 1 });
        });
    });
    boxes.sort(function (a, b) { return a.row - b.row || a.column - b.column; });
    return { columns: sides.length, boxes: boxes };
}

/* The edges with someone at them, in a fixed order. */
function edgesOf(count, turns) {
    var faces = seatingOf(count, turns).faces;
    return ["left", "right", "top", "bottom"].filter(function (e) { return faces.indexOf(e) >= 0; });
}

/* ---- the grid in pixels (QML has no grid layout) ----
 * Track sizes for a track list over `total` px: fixed tracks ("52u")
 * take 52 × unit, and the fractions ("3fr") share what is left. */
function trackSizes(spec, total, unit) {
    var tracks = cellsOf(spec).map(function (t) {
        var m = /^(\d+(?:\.\d+)?)(fr|u)$/.exec(t);
        if (!m) throw new Error("bad track: " + t);
        return { n: Number(m[1]), fr: m[2] === "fr" };
    });
    var fixed = 0, frs = 0;
    tracks.forEach(function (t) { if (t.fr) frs += t.n; else fixed += t.n * unit; });
    var free = Math.max(0, total - fixed);
    return tracks.map(function (t) { return t.fr ? free * t.n / frs : t.n * unit; });
}

/* Every area of a grid as a rectangle: { name: { x, y, width, height } }.
 * An area must be a rectangle of cells. */
function areaRects(layout, width, height, unit) {
    var cols = trackSizes(layout.columns, width, unit);
    var rows = trackSizes(layout.rows, height, unit);
    function starts(sizes) {
        var at = [0];
        for (var i = 0; i < sizes.length; i++) at.push(at[i] + sizes[i]);
        return at;
    }
    var cx = starts(cols), ry = starts(rows), span = {};
    layout.areas.forEach(function (row, r) {
        var cells = cellsOf(row);
        if (cells.length !== cols.length) throw new Error("row " + r + " has " + cells.length + " cells");
        cells.forEach(function (name, c) {
            var a = span[name];
            if (!a) span[name] = { c0: c, c1: c, r0: r, r1: r };
            else {
                a.c0 = Math.min(a.c0, c); a.c1 = Math.max(a.c1, c);
                a.r0 = Math.min(a.r0, r); a.r1 = Math.max(a.r1, r);
            }
        });
    });
    var out = {};
    Object.keys(span).forEach(function (name) {
        var a = span[name];
        out[name] = { x: cx[a.c0], y: ry[a.r0],
                      width: cx[a.c1 + 1] - cx[a.c0], height: ry[a.r1 + 1] - ry[a.r0] };
    });
    return out;
}

/* The table for `count` players in a width × height screen, turned
 * `turns` quarter turns, with `unit` px per layout unit:
 *   { seats: [{ x, y, width, height, face, rotation }], bar: { x, y,
 *     width, height, direction } }   direction "row" | "column" */
function tableLayout(count, turns, width, height, unit) {
    var s = seatingOf(count, turns);
    var rects = areaRects(s, width, height, unit);
    var seats = s.faces.map(function (face, i) {
        var r = rects["s" + i];
        return { x: r.x, y: r.y, width: r.width, height: r.height,
                 face: face, rotation: rotationFor(face) };
    });
    var b = rects.bar;
    return { seats: seats,
             bar: { x: b.x, y: b.y, width: b.width, height: b.height, direction: s.bar } };
}

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        SEATINGS: SEATINGS,
        seatingOf: seatingOf,
        turnSeating: turnSeating,
        uprightEdge: uprightEdge,
        rotationFor: rotationFor,
        seatMap: seatMap,
        edgesOf: edgesOf,
        trackSizes: trackSizes,
        areaRects: areaRects,
        tableLayout: tableLayout
    };
}
