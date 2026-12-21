.import "gamestate.js" as Engine
.import "seating.js" as Seating
/*
 * overlay.js — what opens over the table layout, decided without any
 * drawing: the big d20 and coin, the menu card, the quick New game and
 * the table's End game. Pure JavaScript, ES5, no QML dependencies (the
 * imports above are plain JS modules too; under node,
 * tests/lib/qmljs.js binds them).
 *
 * The die and the coin show their result twice: once for each long
 * side of the phone, turned to it, or with two players once for each
 * end. End game has one area per seat, laid out like the table. Both
 * are drawn as the table is: where the page has turned with the phone,
 * turned back on it. The menu and the quick New game are one card in
 * the middle of the page, upright for whoever holds the phone, and
 * clear of the camera (cardRoom).
 *
 * Sizes are in layout units, as in table.js: the screen's short side is
 * 390 units. The touch timing (the 300 ms guard, the roll's ticks, tap
 * again to confirm) is in press.js.
 */

var CARD_MARGIN = 12;        // between a card and the edge of the screen
var CARD_PAD = 12;           // inside the menu card
var CARD_RADIUS = 16;
var TILE_RADIUS = 10;

/* ---- the big d20 and coin ---- */

var BIG_SHARE = { width: 0.8, height: 0.46 };   // of the screen
var BIG_MAX = 420;
var BIG_HEX = 1.155;         // a regular hexagon, point up: height over width
var BIG_LINE = 5;            // its outline, and the coin's rim
var BIG_PAD = 0.05;          // of the width: each face keeps off its own edge
var BIG_FONT = { d20: 0.36, coin: 0.2 };        // the faces' font size, of the width
var UNDERLINE = { thick: 0.08, below: 0.12 };   // of the font size

/* The big die or coin for `count` players on a width × height table
 * (the phone held upright):
 *   { w, h, font, faces: [{ edge, cx, cy, rotation }] }
 * w × h is the shape itself, to be centred; each face is centred on
 * (cx, cy) inside it and turned to its edge. The shape is halved
 * (seating.js regions): a face for each long side of the phone, also
 * when someone sits at the bottom end as well (3 and 5 players: a third
 * face is too cramped in the shape); with two players, a face for each
 * end. A word that is wider than its half ("Tails") runs over it, into
 * the other half, never over the outline. */
function rollLayout(count, kind, width, height) {
    var w = Math.max(0, Math.min(BIG_SHARE.width * width, BIG_SHARE.height * height, BIG_MAX));
    var h = kind === "coin" ? w : w * BIG_HEX;
    var regions = Seating.seatingOf(count).regions;
    var edges = [];
    regions.join(" ").split(" ").forEach(function (e) { if (edges.indexOf(e) < 0) edges.push(e); });
    var rects = Seating.areaRects({
        columns: regions[0].indexOf(" ") >= 0 ? "1fr 1fr" : "1fr",
        rows: regions.length > 1 ? "1fr 1fr" : "1fr",
        areas: regions
    }, w, h, 1, 0, 0);
    var shift = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] };
    return {
        w: w, h: h,
        font: w * BIG_FONT[kind === "coin" ? "coin" : "d20"],
        faces: edges.map(function (edge) {
            var r = rects[edge], off = w * BIG_PAD / 2;
            return {
                edge: edge,
                cx: r.x + r.width / 2 + shift[edge][0] * off,
                cy: r.y + r.height / 2 + shift[edge][1] * off,
                rotation: Seating.rotationFor(edge)
            };
        })
    };
}

/* ---- the upright cards ----
 * Where a card may be on a width × height page whose `camera` edge
 * ("top" | "left" | "bottom" | "right", seating.js cameraEdge) holds
 * the camera in its outer `cut`: the room left beside it, and how far
 * the middle of that room is from the middle of the page.
 *   → { width, height, dx, dy } */
function cardRoom(width, height, camera, cut) {
    cut = Math.max(0, cut || 0);
    var across = camera === "left" || camera === "right";
    return {
        width: Math.max(0, width - (across ? cut : 0)),
        height: Math.max(0, height - (across ? 0 : cut)),
        dx: camera === "left" ? cut / 2 : camera === "right" ? -cut / 2 : 0,
        dy: camera === "top" ? cut / 2 : camera === "bottom" ? -cut / 2 : 0
    };
}

/* ---- the menu card ----
 * The pulley menu's own entries, in its order: Undo is greyed when
 * there is nothing to undo, Redo is only there when there is something
 * to redo. */
function menuItems(game) {
    var items = [
        { id: "newgame", label: "New game", enabled: true },
        { id: "endgame", label: "End game", enabled: true },
        { id: "reset", label: "Reset (life " + game.startingLife + ")", enabled: true },
        { id: "history", label: "History", enabled: true },
        { id: "settings", label: "Settings", enabled: true },
        { id: "tools", label: "Tools", enabled: true },
        { id: "stats", label: "Stats", enabled: true },
        { id: "undo", label: "Undo", enabled: Engine.canUndo(game) }
    ];
    if (Engine.canRedo(game)) items.push({ id: "redo", label: "Redo", enabled: true });
    return items;
}

/* What a tile of the menu does: "quick" and "end" stay on the table
 * (the pulley opens their pages instead), "game" changes the game at
 * once, and "page" pushes the page of that name. */
function menuKind(id) {
    if (id === "newgame") return "quick";
    if (id === "endgame") return "end";
    if (id === "reset" || id === "undo" || id === "redo") return "game";
    return "page";
}

var MENU = { columns: 3, column: 150, row: 104, minRow: 72, gap: 8 };

/* The menu card for `count` entries on a width × height screen: three
 * tiles across, Close at the right end of the last row.
 *   { width, height, pad, tileW, tileH, cells: [{ x, y }], close: { x, y } }
 * cells are inside the padding. Rows give way before the card grows
 * past the screen. */
function menuLayout(count, width, height) {
    var cols = MENU.columns, rows = Math.ceil((count + 1) / cols);
    var tileW = Math.max(0, Math.min(MENU.column,
        (width - 2 * CARD_MARGIN - 2 * CARD_PAD - (cols - 1) * MENU.gap) / cols));
    var room = (height - 2 * CARD_MARGIN - 2 * CARD_PAD - (rows - 1) * MENU.gap) / rows;
    var tileH = Math.max(MENU.minRow, Math.min(MENU.row, room));
    function at(column, row) { return { x: column * (tileW + MENU.gap), y: row * (tileH + MENU.gap) }; }
    var cells = [];
    for (var i = 0; i < count; i++) cells.push(at(i % cols, Math.floor(i / cols)));
    return {
        width: cols * tileW + (cols - 1) * MENU.gap + 2 * CARD_PAD,
        height: rows * tileH + (rows - 1) * MENU.gap + 2 * CARD_PAD,
        pad: CARD_PAD, tileW: tileW, tileH: tileH,
        cells: cells, close: at(cols - 1, rows - 1)
    };
}

/* ---- quick New game ---- */

var QUICK = { width: 480, side: 16, top: 14, bottom: 16, gap: 12, head: 26,
              nameH: 22, nameGapX: 14, nameGapY: 6, button: 72, buttonGap: 8 };

/* The quick New game card for `count` players on a `width` wide screen:
 * a head line, the names in two columns, then Start, Change setup and
 * Cancel side by side.
 *   { width, height, side, inner, headTop, headH, nameW, nameH,
 *     names: [{ x, y }], buttonsTop, buttonW, buttonH, buttonGap }
 * names and buttons are from the card's top left corner. */
function quickLayout(count, width) {
    var w = Math.max(0, Math.min(QUICK.width, width - 2 * CARD_MARGIN));
    var inner = w - 2 * QUICK.side;
    var nameW = (inner - QUICK.nameGapX) / 2;
    var rows = Math.ceil(count / 2);
    var namesTop = QUICK.top + QUICK.head + QUICK.gap;
    var buttonsTop = namesTop + rows * QUICK.nameH + (rows - 1) * QUICK.nameGapY + QUICK.gap;
    var names = [];
    for (var i = 0; i < count; i++)
        names.push({ x: QUICK.side + (i % 2) * (nameW + QUICK.nameGapX),
                     y: namesTop + Math.floor(i / 2) * (QUICK.nameH + QUICK.nameGapY) });
    return {
        width: w, height: buttonsTop + QUICK.button + QUICK.bottom,
        side: QUICK.side, inner: inner, headTop: QUICK.top, headH: QUICK.head,
        nameW: nameW, nameH: QUICK.nameH, names: names,
        buttonsTop: buttonsTop, buttonW: (inner - 2 * QUICK.buttonGap) / 3,
        buttonH: QUICK.button, buttonGap: QUICK.buttonGap
    };
}

/* ---- End game on the table ---- */

/* The one player still alive, or -1: the likely winner. They are
 * marked when End game opens, but not selected. */
function soleSurvivor(players) {
    var alive = [];
    players.forEach(function (p, i) { if (!p.dead) alive.push(i); });
    return alive.length === 1 ? alive[0] : -1;
}

/* Every seat's player for the overlays: { name, colour, dead, likely }. */
function seatPlayers(game) {
    var colours = Engine.playerColours(game.players);
    var likely = soleSurvivor(game.players);
    return game.players.map(function (p, i) {
        return { name: p.name, colour: colours[i], dead: !!p.dead, likely: i === likely };
    });
}

var END = { pad: 12, gap: 8, ask: 18, askLine: 24, name: 28, nameLong: 19, nameLine: 36,
            longOver: 12, icon: 24, dot: 10, ring: 1.5, tagGap: 7 };

/* A name's font size in its End game area: long names are smaller. */
function endNameFont(name) { return String(name).length > END.longOver ? END.nameLong : END.name; }

/* The widest a name may be in an area `width` wide, beside its dot and
 * `icons` icons (the skull, the likely winner's crown). */
function endNameRoom(width, icons) {
    return Math.max(0, width - 2 * END.pad - (END.dot + 2 * END.ring) - END.tagGap
                       - icons * (END.icon + END.tagGap));
}

var CANCEL = { across: { width: 110, font: 13 }, along: { width: 44, height: 64, font: 11 } };

/* End game's one Cancel, upright on the screen in the middle of the
 * bar: wide and as thick as the bar where the bar runs across the
 * screen as the reader sees it, narrow and taller in a bar that runs up
 * it. `direction` is the bar's own ("row" | "column"), `thickness` its
 * short side, `quarter` whether the table is a quarter turn from the
 * reader (landscape).   → { width, height, font } */
function endCancel(direction, thickness, quarter) {
    var across = (direction === "row") !== !!quarter;
    return across ? { width: CANCEL.across.width, height: thickness, font: CANCEL.across.font }
                  : { width: CANCEL.along.width, height: CANCEL.along.height, font: CANCEL.along.font };
}

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        CARD_MARGIN: CARD_MARGIN, CARD_PAD: CARD_PAD, CARD_RADIUS: CARD_RADIUS, TILE_RADIUS: TILE_RADIUS,
        BIG_HEX: BIG_HEX, BIG_LINE: BIG_LINE, BIG_MAX: BIG_MAX, UNDERLINE: UNDERLINE,
        MENU: MENU, QUICK: QUICK, END: END,
        rollLayout: rollLayout, cardRoom: cardRoom,
        menuItems: menuItems, menuKind: menuKind, menuLayout: menuLayout,
        quickLayout: quickLayout,
        soleSurvivor: soleSurvivor, seatPlayers: seatPlayers,
        endNameFont: endNameFont, endNameRoom: endNameRoom, endCancel: endCancel
    };
}
