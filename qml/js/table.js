.import "gamestate.js" as Engine
.import "seating.js" as Seating
/*
 * table.js — what the around-the-table panels show, decided without any
 * drawing: damage levels, the seat-map boxes, open-panel spacing, the
 * warning marks, box labels, the custom view's tiles and pages, and the
 * strip's counters and status chips. Pure JavaScript, ES5, no QML
 * dependencies (the two imports above are plain JS modules too; under
 * node, tests/lib/qmljs.js binds them).
 *
 * Sizes are in layout units: the screen's short side is 390 units, so
 * 44 units is a finger-safe target. The view measures text itself and
 * passes widths in; nothing here reads a font.
 */

var WARN_CMD_DAMAGE = 16;

/* Warnings don't depend on colour, since red is a player colour: 16-20
 * from one commander gets a thick outline in the box's ink and a "!",
 * 21+ a skull as well. */
function damageLevel(value) {
    if (value >= Engine.LETHAL_CMD_DAMAGE) return "lethal";
    if (value >= WARN_CMD_DAMAGE) return "warn";
    return value > 0 ? "hit" : "none";
}

/* The boxes of one player, one per seat, placed as that player sees the
 * table (seatMap: column, row, tall). The player's own seat holds their
 * commander tax. A box has two parts when that seat plays partners,
 * when its second value is above 0 (the flag can be switched off
 * later), or when keepSplit(seat) says it must not collapse yet (a
 * half lowered to 0 keeps its place until the panel closes). Tax
 * values are in casts. */
function boxModel(game, player, keepSplit) {
    keepSplit = keepSplit || function () { return false; };
    var pl = game.players[player];
    return Seating.seatMap(game.players.length, player).boxes.map(function (b) {
        var self = b.seat === player;
        var values = self
            ? [Engine.counterOf(pl, "cmdTax"), Engine.counterOf(pl, "cmdTaxPartner")]
            : pl.cmdDamage[b.seat];
        var split = game.players[b.seat].partners || values[1] > 0 || keepSplit(b.seat);
        var slots = split ? [0, 1] : [0];
        return {
            seat: b.seat, self: self, column: b.column, row: b.row, tall: b.tall,
            parts: slots.map(function (slot) {
                return {
                    slot: slot,
                    value: values[slot],
                    level: self ? (values[slot] > 0 ? "tax" : "none") : damageLevel(values[slot])
                };
            })
        };
    });
}

/* Open-panel spacing by local panel width and the number of box
 * columns: the roomiest step whose tiles still hold an 11-unit
 * "Monarch" (47 units). Only when none does are the labels 10 units.
 * `box: 0` means boxes are as wide as tiles. When boxes and four tile
 * columns can't all be 44 units, the panel has two pages (`paged`):
 * the boxes with a column for Counters and Custom, then the tiles
 * (`pageTile` wide). */
var TILE_MIN_FOR_11 = 49;
var MIN_TARGET = 44;
var STEPS = [
    { pad: 10, gap: 4, mid: 10, box: 72 },
    { pad: 6, gap: 3, mid: 8, box: 0 },
    { pad: 3, gap: 2, mid: 4, box: 0 }
];
function openMetrics(width, columns) {
    if (columns === undefined) columns = 2;
    var m;
    for (var i = 0; i < STEPS.length; i++) {
        var s = STEPS[i];
        var room = width - s.pad * 2 - s.gap * (columns + 2) - s.mid;
        var tile = s.box ? (room - s.box * columns) / 4 : room / (columns + 4);
        m = { pad: s.pad, gap: s.gap, mid: s.mid, tile: tile, box: s.box || tile,
              label: tile >= TILE_MIN_FOR_11 ? 11 : 10, paged: false };
        if (m.label === 11) break;
    }
    if (m.tile >= MIN_TARGET) return m;
    var pad = 3, gap = 3;
    var t = (width - pad * 2 - gap * columns) / (columns + 1);
    return { pad: pad, gap: gap, mid: gap, tile: t, box: t, paged: true,
             label: t >= TILE_MIN_FOR_11 ? 11 : 10,
             pageTile: (width - pad * 2 - gap * 3) / 4 };
}

/* How a 16-20 ("warn") or 21+ ("lethal") part shows its mark, the same
 * at every player count. "beside": next to the number, while the
 * number still gets `readable` units with it. Otherwise "badge": the
 * number alone with the mark on the box's corner; or, where the number
 * may go (the closed strip; the open panel always shows it), "skull" at
 * 21+: one large skull. A half of the open panel is tall enough for the
 * mark above the number ("stacked"); there it is the half's width that
 * decides whether the number is readable.
 *   markRoom  what the mark takes beside the number
 *   digitEm   a bold digit's width in font sizes (the view measures it) */
var READABLE_STRIP = 14, READABLE_OPEN = 13;
function warningFit(o) {
    var markRoom = o.markRoom || 0;
    if (o.level !== "warn" && o.level !== "lethal")
        return { mode: "plain", font: numberFont(o.text, o.room, o.max, o.digitEm) };
    var font = numberFont(o.text, o.stack ? o.room : o.room - markRoom, o.max, o.digitEm);
    if (font >= o.readable) return { mode: o.stack ? "stacked" : "beside", font: font };
    if (o.level === "lethal" && o.numberOptional) return { mode: "skull", font: 0 };
    return { mode: "badge", font: numberFont(o.text, o.room, o.max, o.digitEm) };
}

/* Largest font (to half a unit) that keeps a bold number inside a box.
 * digitEm: one character's width in font sizes, with a little margin. */
var DIGIT_EM = 0.575;
function numberFont(text, width, max, digitEm) {
    var em = digitEm || DIGIT_EM;
    return Math.min(max, Math.floor(width / (String(text).length * em) * 2) / 2);
}

/* Box labels, longest first; the view takes the first one that fits,
 * or cuts off the last. Default names ("Player 3") shorten to "P3",
 * because their first letters are all the same. */
function defaultShort(name) {
    var m = /^Player (\d)$/.exec(name);
    return m ? "P" + m[1] : null;
}
function boxLabels(name) {
    var short = defaultShort(name);
    return short ? [name, short] : [name];
}

/* The characters of a string, a surrogate pair counting as one. */
function charsOf(text) {
    return String(text).match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [];
}

/* Labels for a partner half: number 1 or 2. */
function halfLabels(name, number) {
    var short = defaultShort(name);
    if (short) {
        var letter = "ab"[number - 1];
        return [short + " \u00b7 " + number, short + letter, short.slice(1) + letter];
    }
    var chars = charsOf(String(name).trim());
    function cut(n) { return chars.slice(0, n).join("").trim(); }
    return [cut(3) + " " + number, cut(2) + " " + number, cut(2) + number, cut(1) + number];
}

/* ---- custom view: what it lists and how that is cut into pages ----
 * Ready-made counters, each 0 to `max`: Speed, and how many times the
 * Ring has tempted you. There are no ready-made statuses; "Own name"
 * adds anything else. Counters and statuses already in a game stay. */
var READY_COUNTERS = [{ name: "Speed", max: 4 }, { name: "Ring", max: 4 }];

/* Own counters and statuses, then the ready-made counters that can
 * still be added, then "Own name". `index` points into the player's
 * list, or into READY_COUNTERS for the names to add. */
function customItems(pl) {
    var out = [];
    pl.customCounters.forEach(function (c, index) {
        out.push({ kind: "counter", index: index, name: c.name, value: c.value });
    });
    pl.customStatuses.forEach(function (c, index) {
        out.push({ kind: "status", index: index, name: c.name, on: c.on });
    });
    if (pl.customCounters.length < Engine.MAX_CUSTOM_COUNTERS) {
        READY_COUNTERS.forEach(function (r, index) {
            var taken = pl.customCounters.some(function (c) {
                return Engine.nameKey(c.name) === Engine.nameKey(r.name);
            });
            if (!taken) out.push({ kind: "add-counter", index: index, name: r.name });
        });
    }
    out.push({ kind: "own", index: 0, name: "Own name" });
    return out;
}

/* Tiles per page. Names have up to 16 letters, so these tiles are wider
 * than the built-in ones and take two lines. */
var CUSTOM_TILE_W = 66, CUSTOM_TILE_H = 56;
function customGrid(width, height, gap) {
    function fit(room, size) { return Math.floor((room + gap) / (size + gap)); }
    return { cols: Math.max(3, fit(width, CUSTOM_TILE_W)),
             rows: Math.min(4, Math.max(2, fit(height, CUSTOM_TILE_H))) };
}

/* One page if everything fits; otherwise the last cell of every page is
 * the "More" tile. `page` may run past the end: More wraps around. */
function pageSlice(count, cells, page) {
    if (count <= cells) return { page: 0, pages: 1, start: 0, end: count };
    var per = cells - 1, pages = Math.ceil(count / per), at = page % pages;
    return { page: at, pages: pages, start: at * per, end: Math.min(count, (at + 1) * per) };
}

/* The open panel's tiles: [key, label] counters, [key, label, field]
 * statuses (field: the player's flag). */
var COUNTER_TILES = [
    ["poison", "Poison"], ["energy", "Energy"], ["experience", "Exp."], ["rad", "Rad"]
];
var STATUS_TILES = [
    ["monarch", "Monarch", "monarch"], ["initiative", "Initiative", "initiative"],
    ["blessing", "Blessing", "cityBlessing"]
];

/* A closed panel whose short side is under this many units uses the
 * compact strip. */
var COMPACT_SIDE = 170;
function isCompact(width, height) { return Math.min(width, height) < COMPACT_SIDE; }

/* ---- the strip's counters and the status chips ---- */

/* Nonzero counters in strip order: poison, energy, experience, rad,
 * then custom counters in their list order. Commander tax is not here:
 * it is the player's own box. */
var STRIP_COUNTERS = ["poison", "energy", "experience", "rad"];
function counterItems(pl) {
    var out = [];
    STRIP_COUNTERS.forEach(function (key) {
        var v = Engine.counterOf(pl, key);
        if (v > 0) out.push({ type: "counter", key: key, value: v });
    });
    pl.customCounters.forEach(function (c, index) {
        if (c.value > 0) out.push({ type: "custom", index: index, name: c.name, value: c.value });
    });
    return out;
}

/* Active statuses in display order: monarch, initiative, city's
 * blessing, then switched-on custom statuses. */
function statusItems(pl) {
    var out = [];
    if (pl.monarch) out.push({ type: "monarch" });
    if (pl.initiative) out.push({ type: "initiative" });
    if (pl.cityBlessing) out.push({ type: "blessing" });
    pl.customStatuses.forEach(function (c, index) {
        if (c.on) out.push({ type: "custom", index: index, name: c.name });
    });
    return out;
}

/* How many items fit a row, with a "+N" badge when they don't. The
 * caller measures: widths[i] is item i's width. If everything fits,
 * all show and there is no badge. Otherwise the badge's width plus one
 * gap is reserved, then items fill in order.
 *   → { shown, overflow } */
function fitRow(widths, available, gap, badgeWidth) {
    var total = 0, i;
    for (i = 0; i < widths.length; i++) total += widths[i] + (i ? gap : 0);
    if (total <= available) return { shown: widths.length, overflow: 0 };
    var room = available - (badgeWidth + gap), used = 0, n = 0;
    for (i = 0; i < widths.length; i++) {
        used += widths[i] + (i ? gap : 0);
        if (used > room) break;
        n++;
    }
    return { shown: n, overflow: widths.length - n };
}

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        WARN_CMD_DAMAGE: WARN_CMD_DAMAGE,
        READABLE_STRIP: READABLE_STRIP, READABLE_OPEN: READABLE_OPEN,
        READY_COUNTERS: READY_COUNTERS,
        COUNTER_TILES: COUNTER_TILES, STATUS_TILES: STATUS_TILES,
        COMPACT_SIDE: COMPACT_SIDE,
        damageLevel: damageLevel,
        boxModel: boxModel,
        openMetrics: openMetrics,
        warningFit: warningFit,
        numberFont: numberFont,
        boxLabels: boxLabels,
        halfLabels: halfLabels,
        customItems: customItems,
        customGrid: customGrid,
        pageSlice: pageSlice,
        isCompact: isCompact,
        counterItems: counterItems,
        statusItems: statusItems,
        fitRow: fitRow
    };
}
