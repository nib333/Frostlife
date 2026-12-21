.import "gamestate.js" as Engine
.import "seating.js" as Seating
.import "press.js" as Press
/*
 * table.js — what the around-the-table panels show, decided without any
 * drawing: damage levels, the seat-map boxes, open-panel spacing, the
 * warning marks, box labels, the custom view's tiles and pages, and the
 * strip's counters and status chips. Pure JavaScript, ES5, no QML
 * dependencies (the imports above are plain JS modules too; under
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

/* ---- closed panel geometry, in layout units ----
 * A closed panel: the name line at the top, the life number in the band
 * below it, the strip (damage boxes, then counters) along the bottom,
 * and − and + halves over everything above the strip. */
var NAME_H = 44;             // the name line: a 44-unit target over the life halves
var NAME_SIDE = 36;          // life area kept free on each side of the name
var NAME_MIN = 90;           // a long name shrinks to this before statuses go
var STATUS_GAP = 6;
var LIFE_TOP = 28;           // the life band starts below the name's text
var LIFE_MAX = 160;
var LIFE_SKULL = 0.62;       // an eliminated player's skull, in life font sizes
var LIFE_SKULL_GAP = 0.1;
var STRIP = { height: 58, bottom: 6, side: 8, gap: 18, space: 64, rowH: 24 };
var STRIP_COMPACT = { height: 48, bottom: 4, side: 8, gap: 10, space: 52, rowH: 21 };
var MINI_BOX = { 1: 72, 2: 54, 3: 40 };   // a strip box's width by box columns
var MINI_GAP = 3;
var STRIP_BADGE = 9;         // the corner "!" in the strip, square
var COUNTER_GAP = 12;
var COUNTER_ICON = 21;

/* The strip of a closed panel `height` units high, holding `columns`
 * columns of boxes (seatMap): its size and the boxes' cells. */
function stripMetrics(columns, height) {
    var s = height < COMPACT_SIDE ? STRIP_COMPACT : STRIP;
    var cellW = MINI_BOX[columns] || MINI_BOX[3];
    return {
        compact: s === STRIP_COMPACT,
        height: s.height, bottom: s.bottom, side: s.side, gap: s.gap, space: s.space,
        cellW: cellW, rowH: s.rowH, boxGap: MINI_GAP,
        boxesW: cellW * columns + MINI_GAP * (columns - 1),
        boxesH: s.rowH * 2 + MINI_GAP
    };
}

/* The life number of a closed panel width × height units: its font
 * size, and for an eliminated player the skull before it and the gap
 * between (together no wider than three digits would be). */
function lifeFit(width, height, life, dead) {
    var band = height - LIFE_TOP - stripMetrics(1, height).space;
    var size = Math.min(band * 0.89, width * 0.42, LIFE_MAX);
    var out = { top: LIFE_TOP, band: band, size: size, skull: 0, gap: 0,
                delta: width < 340 && String(life).length > 2 ? 17 : 24 };
    if (dead) {
        var digits = String(life).length;
        out.size = Math.min(size, width * 0.72 / (digits * 0.572 + LIFE_SKULL + LIFE_SKULL_GAP));
        out.skull = Math.round(out.size * LIFE_SKULL);
        out.gap = Math.round(out.size * LIFE_SKULL_GAP);
    }
    return out;
}

/* What one part of a strip box shows (box and part from boxModel,
 * cellW and rowH from stripMetrics):
 *   mode   "empty" (a dot, if it is someone else's box), "plain",
 *          "beside" (the mark next to the number), "badge" (the mark on
 *          the corner, the number low) or "skull" (no number)
 *   text, font, skull (the skull's size, in "skull" mode) */
function stripPart(box, part, cellW, rowH, digitEm) {
    var text = !part.value ? "" : box.self ? "+" + part.value * 2 : String(part.value);
    var boxH = box.tall ? rowH * 2 + MINI_GAP : rowH;
    var n = box.parts.length;
    var inner = (cellW - 4) / n - (n > 1 ? 5 : 4);
    var fit = warningFit({ level: part.level, text: text, room: inner, max: 14,
        markRoom: part.level === "lethal" ? 16 : inner / (text.length + 1),
        readable: READABLE_STRIP, numberOptional: true, digitEm: digitEm });
    var out = { mode: fit.mode, text: text, font: fit.font, skull: 0, dot: !part.value && !box.self };
    if (fit.mode === "skull") out.skull = Math.min(30, Math.floor(Math.min(inner, boxH - 4)));
    else if (!text) out.mode = "empty";
    else if (fit.mode === "badge") out.font = Math.min(fit.font, boxH - STRIP_BADGE - 2);
    return out;
}

/* ---- the open panel ----
 * Tapping a closed panel's strip opens it in place: a head (life, the
 * colour button, the +1/−1 switch, the tick) over the damage boxes and
 * the counter and status tiles. The colour button swaps all of it for
 * the picker, the Custom tile for the player's own counters and
 * statuses. What a seat remembers while it is open lives only in
 * memory (the app root keeps one of these per seat, and drops them all
 * with New game, Reset and End game). */
function freshPanel() {
    return {
        open: false,
        view: "counters",        // or "look" (the picker), "custom"
        sign: 1,                 // the +1/−1 switch
        split: {},               // seats whose box keeps two halves until the tick
        page: 0,                 // of the custom view
        quietUntil: 0,           // presses that start before this are ignored
        sheet: "damage"          // of a two-page panel: "damage" or "counters"
    };
}
var CLOSED_PANEL = freshPanel();  // what a seat with nothing remembered reads as; never changed

/* One change to a panel's own state; none of them touches the game.
 * A view that has just replaced another, or a tile that has just
 * moved, ignores the second tap of a double tap: those set quietUntil.
 *   open, close, switch, look, custom, back, more,
 *   page (arg: the sheet), reveal (arg: the custom page)
 * → the panel to keep (close gives a fresh one) */
function panelStep(panel, what, arg, now) {
    function quiet() { panel.quietUntil = now + Press.TAP_GUARD_MS; }
    switch (what) {
    case "open": panel.open = true; break;
    case "close": return freshPanel();
    case "switch": panel.sign = -panel.sign; break;
    case "look": panel.view = "look"; quiet(); break;
    case "custom": panel.page = 0; panel.view = "custom"; quiet(); break;
    case "back": panel.view = "counters"; break;
    case "more": panel.page++; break;
    case "page": panel.view = "counters"; panel.sheet = arg; quiet(); break;
    case "reveal": panel.page = arg; quiet(); break;
    default: throw new Error("unknown panel step: " + what);
    }
    return panel;
}

/* Notes the boxes of an open panel that now have a second value above
 * 0. Lowered to 0 later, that half stays until the tick; otherwise the
 * box would collapse and the next tap would hit the other commander.
 * To be called when the panel opens and after every change to the game. */
function noteSplits(game, player, panel) {
    boxModel(game, player).forEach(function (b) {
        if (b.parts.length > 1 && b.parts[1].value > 0) panel.split[b.seat] = true;
    });
    return panel;
}
/* The boxes of an open panel: boxModel, with the noted halves kept. */
function openBoxes(game, player, panel) {
    return boxModel(game, player, function (seat) { return !!panel.split[seat]; });
}

/* The game action behind a control of the open panel, for a tap
 * (hold false) or for one step of a hold. `sign` is the panel's switch.
 *   { kind: "damage", seat, slot }   ±1, hold ±5
 *   { kind: "tax", slot }            ±1 cast, hold repeats by 1
 *   { kind: "counter", key }         ±1, hold ±5
 *   { kind: "custom-counter", index }  the same
 *   { kind: "status", key }          monarch, initiative, blessing: toggles
 *   { kind: "custom-status", index } toggles
 *   { kind: "add-counter", index }   adds READY_COUNTERS[index]
 *   { kind: "colour", id }           nothing when it is theirs already
 * → { action, step } or null. step: go through the root's step(), which
 * skips a − at 0 and a + at a counter's max. */
function controlAction(game, player, control, sign, hold) {
    var pl = game.players[player];
    function stepper(action, holdDelta) {
        action.player = player;
        action.delta = sign * (hold ? holdDelta : Press.TAP_DELTA);
        return { action: action, step: true };
    }
    function once(action) {
        action.player = player;
        return { action: action, step: false };
    }
    switch (control.kind) {
    case "damage":
        return stepper({ type: "cmdDamage", source: control.seat, slot: control.slot }, Press.HOLD_DELTA);
    case "tax":
        return stepper({ type: "counter", counter: control.slot === 1 ? "cmdTaxPartner" : "cmdTax" },
                       Press.TAP_DELTA);
    case "counter":
        return stepper({ type: "counter", counter: control.key }, Press.HOLD_DELTA);
    case "custom-counter":
        return stepper({ type: "customCounter", index: control.index }, Press.HOLD_DELTA);
    case "status":
        return once(control.key === "blessing" ? { type: "blessing", value: !pl.cityBlessing }
                                               : { type: control.key });
    case "custom-status":
        return once({ type: "customStatus", index: control.index });
    case "add-counter":
        var ready = READY_COUNTERS[control.index];
        return once({ type: "addCustomCounter", name: ready.name, max: ready.max });
    case "colour":
        /* Tapping the seat colour you already have makes it your
         * choice: it then follows you to another seat. */
        return pl.colour === control.id ? null : once({ type: "colour", colour: control.id });
    }
    throw new Error("unknown table control: " + control.kind);
}

/* The open panel's sizes in units, for a panel width × height with
 * `columns` columns of boxes: openMetrics plus the vertical spacing.
 * The head is one 44-unit row; the body below it holds two rows. */
var OPEN_HEAD = 44;
var LOOK_TITLE = 16;
var ROOMY_HEIGHT = 185;
function openLayout(width, height, columns) {
    var m = openMetrics(width, columns);
    var roomy = height >= ROOMY_HEIGHT;
    m.width = width;
    m.height = height;
    m.columns = columns;
    m.padY = roomy ? 8 : 3;
    m.rowGap = roomy ? 6 : 3;
    m.inner = width - m.pad * 2;
    m.bodyTop = m.padY + OPEN_HEAD + m.rowGap;
    m.bodyH = height - m.padY - m.bodyTop;
    m.rowH = (m.bodyH - m.gap) / 2;
    m.boxesW = m.box * columns + m.gap * (columns - 1);
    m.tight = m.tile < MIN_TARGET;          // panels shorter than a small phone gives
    m.narrow = width < 300;
    m.switchW = m.paged ? 72 : m.narrow ? 92 : 112;
    return m;
}

/* Where the tiles of the counters view go. sheet: "both" on a
 * one-page panel, else the page shown: "damage" (the boxes and one
 * column of tiles) or "counters" (four columns of tiles).
 *   → { boxes (shown?), x, cols, tileW } */
function tileGrid(m, sheet) {
    var boxes = sheet !== "counters";
    var x = boxes ? m.boxesW + m.mid : 0;
    var cols = sheet === "damage" ? 1 : 4;
    return { boxes: boxes, x: x, cols: cols, tileW: (m.inner - x - m.gap * (cols - 1)) / cols };
}

/* How many of a player's built-in counters and statuses are on, and
 * how many of their own: the numbers on the Counters and Custom tiles. */
function builtInOn(pl) {
    return COUNTER_TILES.filter(function (t) { return Engine.counterOf(pl, t[0]) > 0; }).length
        + STATUS_TILES.filter(function (t) { return pl[t[2]]; }).length;
}
function customOn(pl) {
    return pl.customCounters.filter(function (c) { return c.value > 0; }).length
        + pl.customStatuses.filter(function (c) { return c.on; }).length;
}

/* The tiles of the counters view, in order (two rows):
 *   { kind: "counter" | "status", key, icon, label, value, on }
 *   { kind: "nav", what, arg, icon, label, value, on }   a panelStep */
function openTiles(pl, sheet) {
    var out = [];
    if (sheet === "damage") {
        out.push({ kind: "nav", what: "page", arg: "counters", icon: "next", label: "Counters",
                   value: builtInOn(pl), on: false });
    } else {
        COUNTER_TILES.forEach(function (t) {
            var v = Engine.counterOf(pl, t[0]);
            out.push({ kind: "counter", key: t[0], icon: t[0], label: t[1], value: v, on: v > 0 });
        });
        STATUS_TILES.forEach(function (t) {
            out.push({ kind: "status", key: t[0], icon: t[0], label: t[1], value: 0, on: !!pl[t[2]] });
        });
    }
    if (sheet === "counters") {
        out.push({ kind: "nav", what: "page", arg: "damage", icon: "back", label: "Damage", value: 0, on: false });
    } else {
        var active = customOn(pl);
        out.push({ kind: "nav", what: "custom", arg: null, icon: "custom", label: "Custom",
                   value: active, on: active > 0 });
    }
    return out;
}

/* What one half of an open-panel box shows. The mark goes beside the
 * number in a whole box ("17!", skull then "21", as in the strip) and
 * above it in a half, while both stay readable; otherwise onto the
 * corner. The number always shows here, 0 included.
 *
 * A marked half has a frame (its thick outline and the line inside
 * it), and mark, number and name must stay inside that: in a low box
 * they move closer together (snug), and a half too low even for that
 * gets the corner badge too.
 *   boxW, boxH  the box in units (boxH may be left out: high enough)
 *   → { text, mode, font, marked, split, skull, badge, frame, snug,
 *       mark, numberH, gap, labelH }   the last four: the heights of
 *       the mark above, the number's row, the space under it, the name */
var OPEN_FRAME = { whole: 6.5, half: 6, badged: 5 };   // outline 2 + thick part + inner line
function openPart(box, part, boxW, digitEm, boxH) {
    var split = box.parts.length > 1;
    var text = box.self ? "+" + part.value * 2 : String(part.value);
    var marked = part.level === "warn" || part.level === "lethal";
    var room = (boxW - 4) / box.parts.length - (marked ? 8 : split ? 4 : 2);
    var fit = warningFit({ level: part.level, text: text, room: room, max: split && marked ? 16 : 20,
        markRoom: part.level === "lethal" ? 18 : 8, readable: READABLE_OPEN, stack: split,
        digitEm: digitEm });
    var out = { text: text, mode: fit.mode, font: fit.font, marked: marked, split: split,
                skull: split ? 14 : 16, badge: split ? 13 : 16,
                frame: 0, snug: false, mark: 0, numberH: 24, gap: 3, labelH: 14 };
    if (!marked) return out;
    var high = boxH === undefined ? Infinity : boxH;
    if (out.mode === "stacked" && high - OPEN_FRAME.half * 2 < 12 + 16 + 1 + 13) {
        out.mode = "badge";
        out.font = numberFont(text, room, 16, digitEm);
    }
    var low = out.mode === "badge" && split;      // number and name sit low, under the badge
    out.frame = low ? OPEN_FRAME.badged : split ? OPEN_FRAME.half : OPEN_FRAME.whole;
    if (low) { out.numberH = 15; out.gap = 1; return out; }
    var stacked = out.mode === "stacked";
    if (stacked) { out.mark = 14; out.numberH = 18; }
    out.snug = out.mark + out.numberH + out.gap + out.labelH > high - out.frame * 2;
    if (out.snug) {
        out.mark = stacked ? 12 : 0;
        out.numberH = stacked ? 16 : 20;
        out.gap = 1;
        out.labelH = 13;
        out.font = Math.min(out.font, stacked ? 15 : 19);
    }
    return out;
}

/* Labels under a box's number, longest first. */
function openLabels(box, part, sourceName) {
    var n = part.slot + 1;
    if (box.parts.length === 1) return box.self ? ["My tax"] : boxLabels(sourceName);
    return box.self ? ["Tax " + n, "Tx" + n, "T" + n] : halfLabels(sourceName, n);
}

/* The first of `widths` that fits `room`, else the last (the view cuts
 * it off). */
function firstFit(widths, room) {
    for (var i = 0; i < widths.length; i++) if (widths[i] <= room) return i;
    return widths.length - 1;
}

/* The head of an open panel: life, an eliminated player's skull and
 * the colour button (dot, name, arrow) share what the switch and the
 * tick leave. The name is the first of its labels that fits, cut off
 * if none does, and left out when it would get under 18 units. If
 * life, skull and button still don't fit (an eliminated player below
 * -9, or a small panel), they give way step by step: closer together,
 * then a smaller life number, then a narrower switch, last the skull.
 *   m           openLayout
 *   life        the life total as text
 *   nameWidths  the widths of the name's labels at 14 units, longest first
 *   → { font, skull, gap, whoGap, switchW, name (index, -1 for none), nameW, lookW } */
var LOOK_MIN = 44;           // the colour button without a name
var LOOK_CHROME = 46;        // its padding, dot, arrow and gaps around a name
var HEAD_TICK = 44;
function headFit(m, life, dead, nameWidths, digitEm) {
    var em = digitEm || DIGIT_EM;
    var f = { font: m.tight ? 26 : 30, skull: dead ? 20 : 0, gap: 8, whoGap: m.narrow ? 5 : 8,
              switchW: m.switchW, name: -1, nameW: 0, lookW: LOOK_MIN };
    function room() { return m.inner - f.gap * 2 - f.switchW - HEAD_TICK; }
    function fixed() {       // everything but the colour button
        return 2 + life.length * em * f.font + f.whoGap + (dead ? f.skull + f.whoGap : 0);
    }
    var left = room() - fixed() - LOOK_CHROME;
    if (nameWidths.length) {
        var i = firstFit(nameWidths, left);
        if (nameWidths[i] <= left || left >= 18) {
            f.name = i;
            f.nameW = Math.min(nameWidths[i], left);
            f.lookW = Math.max(LOOK_MIN, LOOK_CHROME + f.nameW);
            return f;
        }
    }
    var steps = [
        function () { f.gap = 4; f.whoGap = 3; if (dead) f.skull = 16; },
        function () { f.font = 26; }, function () { f.font = 24; },
        function () { f.font = 22; }, function () { f.font = 20; },
        function () { f.switchW = 60; },
        function () { f.font = 18; }, function () { f.font = 16; },
        function () { f.skull = 0; dead = false; }      // the closed panel shows it again
    ];
    for (var s = 0; s < steps.length && fixed() + LOOK_MIN > room() + 0.5; s++) steps[s]();
    f.font = Math.min(f.font, m.tight ? 26 : 30);
    return f;
}

/* The custom view of an open panel: its grid, and which of `count`
 * items page `page` shows. With more than one page the last cell is
 * the More tile. */
function customLayout(m, count, page) {
    var gap = Math.max(m.gap, 3);
    var grid = customGrid(m.inner, m.bodyH, gap);
    var cells = grid.cols * grid.rows;
    var cut = pageSlice(count, cells, page);
    return { gap: gap, cols: grid.cols, rows: grid.rows, cells: cells,
             tileW: (m.inner - gap * (grid.cols - 1)) / grid.cols,
             tileH: (m.bodyH - gap * (grid.rows - 1)) / grid.rows,
             page: cut.page, pages: cut.pages, start: cut.start, end: cut.end };
}
/* The page that shows item `index` of `count`. */
function revealPage(index, count, cells) {
    return count > cells ? Math.floor(index / (cells - 1)) : 0;
}

/* The colour picker fills the whole panel with one group of 12 cells,
 * 6 by 2: the five Magic colours and the tick on top, where the tick
 * always is, the other five colours and Edit name below. Six across is
 * what still gives 44 units at 4 players on a small phone; a two-page
 * panel is too narrow for that and has them 4 by 3. A title goes above
 * while both rows stay 44 units.
 *   → { cols, rows, titled, top, cellW, cellH, cells: [{ kind: "colour", id, name } | { kind: "back" } | { kind: "edit" }] } */
function lookLayout(m) {
    var four = m.paged;
    var cols = four ? 4 : 6, rows = four ? 3 : 2;
    var titled = !four && m.height - m.padY * 2 - LOOK_TITLE - m.rowGap * 2 >= MIN_TARGET * 2;
    var top = (titled ? LOOK_TITLE + m.rowGap : 0);
    var first = four ? 3 : 5;
    var cells = [];
    Engine.COLOURS.forEach(function (c, i) {
        if (i === first) cells.push({ kind: "back" });
        cells.push({ kind: "colour", id: c.id, name: c.name });
    });
    cells.push({ kind: "edit" });
    return { cols: cols, rows: rows, titled: titled, top: top, cells: cells,
             cellW: (m.inner - m.gap * (cols - 1)) / cols,
             cellH: (m.height - m.padY * 2 - top - m.rowGap * (rows - 1)) / rows };
}

/* ---- the bar's dice: the last result shows in the bar ---- */
function rollD20(rand) { return Math.floor((rand || Math.random)() * 20) + 1; }
function flipCoin(rand) { return (rand || Math.random)() < 0.5 ? "Heads" : "Tails"; }

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        WARN_CMD_DAMAGE: WARN_CMD_DAMAGE,
        READABLE_STRIP: READABLE_STRIP, READABLE_OPEN: READABLE_OPEN,
        DIGIT_EM: DIGIT_EM,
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
        fitRow: fitRow,
        NAME_H: NAME_H, NAME_SIDE: NAME_SIDE, NAME_MIN: NAME_MIN, STATUS_GAP: STATUS_GAP,
        STRIP_BADGE: STRIP_BADGE, COUNTER_GAP: COUNTER_GAP, COUNTER_ICON: COUNTER_ICON,
        stripMetrics: stripMetrics,
        lifeFit: lifeFit,
        stripPart: stripPart,
        OPEN_HEAD: OPEN_HEAD, LOOK_TITLE: LOOK_TITLE,
        CLOSED_PANEL: CLOSED_PANEL,
        freshPanel: freshPanel,
        panelStep: panelStep,
        noteSplits: noteSplits,
        openBoxes: openBoxes,
        controlAction: controlAction,
        openLayout: openLayout,
        tileGrid: tileGrid,
        builtInOn: builtInOn,
        customOn: customOn,
        openTiles: openTiles,
        openPart: openPart,
        openLabels: openLabels,
        firstFit: firstFit,
        headFit: headFit,
        customLayout: customLayout,
        revealPage: revealPage,
        lookLayout: lookLayout,
        rollD20: rollD20,
        flipCoin: flipCoin
    };
}
