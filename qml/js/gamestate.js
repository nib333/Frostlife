/*
 * gamestate.js — Frostlife core logic
 * Pure JavaScript, no QML dependencies. Imported by QML via:
 *     import "js/gamestate.js" as Game
 * and testable under node via the module.exports shim at the bottom.
 *
 * Design:
 *  - A game is a plain serializable object (JSON-safe). No classes.
 *  - Every mutation goes through applyAction(game, action), which mutates
 *    the game in place, returns that same object, and pushes the previous
 *    state onto the undo stack. This gives undo/redo and autosave for free.
 *  - Commander damage is an N×N×2 structure:
 *        game.players[r].cmdDamage[sourceIndex][commanderSlot]
 *    (slot 1 exists only when the source player has partners enabled).
 *  - Commander damage optionally also deducts life (MTG rules: it does),
 *    controlled by game.settings.cmdDamageAffectsLife.
 *  - ES5 only: the Qt 5.6 JS engine has no let/const, arrow functions,
 *    for..of, includes/find, Number.isInteger and so on
 *    (tests/test_es5.js checks every file in qml/js/).
 */

var SCHEMA_VERSION = 1;
var MAX_PLAYERS = 6;
var MIN_PLAYERS = 2;
var LETHAL_CMD_DAMAGE = 21;
// Undo depth bounds the SAVE SIZE, not just memory: every snapshot
// clones all players, and the whole game (history included) is
// serialized to dconf on each debounced autosave. A saturated 6-player
// game runs ~3 KB per snapshot — 200 deep measured 637 KB per write;
// 50 keeps the worst case ~160 KB and is still far more undo than a
// life counter needs.
var MAX_UNDO = 50;
var MAX_CUSTOM_COUNTERS = 8;
var MAX_CUSTOM_STATUSES = 4;
// Counters a save may lack: they read as 0 and are written on first
// change, so games that never touch them serialize exactly as before.
// rad is new; cmdTaxPartner is in every new game, but a save may lack it.
var OPTIONAL_COUNTERS = ["rad", "cmdTaxPartner"];

/* ---------- player colours ----------
 * A player's colour is one optional field, `colour`: a palette id,
 * absent until the player chooses. Only ids live in the engine and in
 * saves; the shades are in palette.js, so they can be tuned without
 * touching any save. An id this version doesn't know reads as no choice. */
var COLOURS = [                  // picker order: the five Magic colours first
    { id: "white", name: "White" },
    { id: "blue", name: "Blue" },
    { id: "black", name: "Black" },
    { id: "red", name: "Red" },
    { id: "green", name: "Green" },
    { id: "gold", name: "Gold" },
    { id: "grey", name: "Grey" },
    { id: "purple", name: "Purple" },
    { id: "teal", name: "Teal" },
    { id: "pink", name: "Pink" }
];
// the colours of seats 1-6 for a player who hasn't chosen
var SEAT_COLOURS = ["blue", "red", "green", "gold", "purple", "white"];

function isColour(id) {
    for (var i = 0; i < COLOURS.length; i++)
        if (COLOURS[i].id === id) return true;
    return false;
}

/* The colour id of every player, all different: first the players who
 * chose one (if a save has the same choice twice, the first keeps it),
 * then the seat colours that are left, then the first free colour. */
function playerColours(players) {
    var out = players.map(function () { return null; });
    function claim(i, id) {
        if (isColour(id) && out.indexOf(id) < 0) out[i] = id;
    }
    var i, c;
    for (i = 0; i < players.length; i++) claim(i, players[i].colour);
    for (i = 0; i < players.length; i++) if (!out[i]) claim(i, SEAT_COLOURS[i]);
    for (i = 0; i < players.length; i++) {
        if (out[i]) continue;
        for (c = 0; c < COLOURS.length; c++)
            if (out.indexOf(COLOURS[c].id) < 0) { out[i] = COLOURS[c].id; break; }
    }
    return out;
}

/* ---------- construction ---------- */

function createPlayer(index, startingLife, playerCount) {
    var cmd = [];
    for (var s = 0; s < playerCount; s++)
        cmd.push([0, 0]);           // [commander, partner]
    return {
        index: index,
        name: "Player " + (index + 1),
        life: startingLife,
        counters: {                  // EDH-relevant counters
            poison: 0,
            energy: 0,
            experience: 0,
            cmdTax: 0,               // in casts (cost = 2 * casts)
            cmdTaxPartner: 0
        },
        partners: false,             // this player's commander is a partner pair
        commanderNames: ["", ""],    // optional display names for commander / partner
        customCounters: [],          // user-defined: [{ name, value, max? }], max 8
        customStatuses: [],          // user-defined: [{ name, on }], max 4
        monarch: false,
        initiative: false,
        cityBlessing: false,
        dead: false,
        cmdDamage: cmd               // damage RECEIVED, indexed by source player
    };
}

function createGame(playerCount, startingLife) {
    if (playerCount < MIN_PLAYERS) playerCount = MIN_PLAYERS;
    if (playerCount > MAX_PLAYERS) playerCount = MAX_PLAYERS;
    var players = [];
    for (var i = 0; i < playerCount; i++)
        players.push(createPlayer(i, startingLife, playerCount));
    return {
        schema: SCHEMA_VERSION,
        createdAt: Date.now(),
        startingLife: startingLife,
        settings: {
            cmdDamageAffectsLife: true,
            autoDeath: true          // mark dead at life<=0 / poison>=10 / cmd>=21
        },
        players: players,
        history: [],                 // undo stack of prior snapshots (bounded)
        future: [],                  // redo stack
        log: []                      // human-readable action log (bounded)
    };
}

/* ---------- helpers ---------- */

function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function snapshotOf(game) {
    // Snapshot excludes history/future/log to keep memory bounded.
    return {
        startingLife: game.startingLife,
        settings: clone(game.settings),
        players: clone(game.players)
    };
}

function restoreSnapshot(game, snap) {
    game.startingLife = snap.startingLife;
    game.settings = clone(snap.settings);
    game.players = clone(snap.players);
}

/* A built-in counter's value; a missing optional counter (rad, or
 * cmdTaxPartner on an old save) reads as 0. */
function counterOf(player, key) {
    var v = player.counters[key];
    return typeof v === "number" ? v : 0;
}

/* ES5 stand-in for Number.isInteger. */
function isWhole(n) {
    return typeof n === "number" && isFinite(n) && Math.floor(n) === n;
}

/* Display label for a source player's commander in slot 0|1.
 * Named commander -> its name; unnamed partner pair -> "Name · A"/"Name · B";
 * unnamed single commander -> just the player's name. */
function commanderLabel(sourcePlayer, slot) {
    var n = sourcePlayer.commanderNames[slot];
    if (n) return n;
    if (!sourcePlayer.partners) return sourcePlayer.name;
    return sourcePlayer.name + " \u00b7 " + (slot === 1 ? "B" : "A");
}

function maxCmdDamage(player) {
    var m = 0;
    for (var s = 0; s < player.cmdDamage.length; s++) {
        var row = player.cmdDamage[s];
        if (row[0] > m) m = row[0];
        if (row[1] > m) m = row[1];
    }
    return m;
}

function refreshDeath(game, p) {
    if (!game.settings.autoDeath) return;
    var pl = game.players[p];
    pl.dead = pl.life <= 0
        || pl.counters.poison >= 10
        || maxCmdDamage(pl) >= LETHAL_CMD_DAMAGE;
}

function pushLog(game, text) {
    game.log.push({ t: Date.now(), text: text });
    if (game.log.length > 500) game.log.shift();
}

/* ---------- actions ----------
 * action = { type, ...params }
 * Types:
 *   life        { player, delta }
 *   counter     { player, counter, delta }          counter in players[].counters
 *   cmdDamage   { player, source, slot, delta }     slot 0|1 (1 = partner)
 *   monarch     { player }                          exclusive across players
 *   initiative  { player }                          exclusive across players
 *   blessing    { player, value }
 *   colour      { player, colour }       palette id no other player has
 *   partners    { player, value }
 *   rename      { player, name }
 *   nameCommander { player, slot, name }   slot 0|1
 *   addCustomStatus     { player, name }
 *   customStatus        { player, index }        toggle
 *   removeCustomStatus  { player, index }
 *   addCustomCounter    { player, name, max? }   max: the highest value (Speed and Ring: 4)
 *   customCounter       { player, index, delta }
 *   removeCustomCounter { player, index }
 *   setLife     { player, value }
 *
 * Every decrease stops at 0 (counters, commander damage, custom
 * counters); life is not clamped. Commander damage moves life only by
 * the damage actually added or removed.
 */

function applyAction(game, action) {
    // snapshot BEFORE mutating, for undo
    var snap = snapshotOf(game);
    game.history.push(snap);
    if (game.history.length > MAX_UNDO) game.history.shift();
    game.future = [];   // any new action invalidates redo
    var lastLogBefore = game.log[game.log.length - 1];

    var p, pl, name;

    switch (action.type) {

    case "life":
        pl = game.players[action.player];
        pl.life += action.delta;
        refreshDeath(game, action.player);
        pushLog(game, pl.name + (action.delta >= 0 ? " +" : " ") + action.delta + " life → " + pl.life);
        break;

    case "setLife":
        pl = game.players[action.player];
        pl.life = action.value;
        refreshDeath(game, action.player);
        pushLog(game, pl.name + " life set to " + pl.life);
        break;

    case "counter":
        pl = game.players[action.player];
        if (!(action.counter in pl.counters) && OPTIONAL_COUNTERS.indexOf(action.counter) < 0) {
            game.history.pop();   // failed action must leave no snapshot
            throw new Error("unknown counter: " + action.counter);
        }
        pl.counters[action.counter] = Math.max(0, counterOf(pl, action.counter) + action.delta);
        refreshDeath(game, action.player);
        pushLog(game, pl.name + " " + action.counter + " → " + pl.counters[action.counter]);
        break;

    case "cmdDamage":
        pl = game.players[action.player];
        var slot = action.slot || 0;
        var row = pl.cmdDamage[action.source];
        var before = row[slot];
        row[slot] = Math.max(0, row[slot] + action.delta);
        var applied = row[slot] - before;   // clamped actual change
        if (game.settings.cmdDamageAffectsLife && applied !== 0)
            pl.life -= applied;
        refreshDeath(game, action.player);
        pushLog(game, pl.name + " takes " + applied + " cmd dmg from " +
                game.players[action.source].name + (slot === 1 ? " (partner)" : "") +
                " → " + row[slot]);
        break;

    case "monarch":
        for (p = 0; p < game.players.length; p++)
            game.players[p].monarch = (p === action.player) ? !game.players[p].monarch : false;
        pushLog(game, game.players[action.player].monarch
                ? game.players[action.player].name + " is the monarch"
                : "No monarch");
        break;

    case "initiative":
        for (p = 0; p < game.players.length; p++)
            game.players[p].initiative = (p === action.player) ? !game.players[p].initiative : false;
        pushLog(game, game.players[action.player].initiative
                ? game.players[action.player].name + " has the initiative"
                : "No one has the initiative");
        break;

    case "blessing":
        pl = game.players[action.player];
        pl.cityBlessing = !!action.value;
        pushLog(game, pl.name + (pl.cityBlessing ? " has" : " loses") + " the city's blessing");
        break;

    case "partners":
        game.players[action.player].partners = !!action.value;
        break;

    case "addCustomStatus":
        pl = game.players[action.player];
        name = String(action.name || "").trim().slice(0, 16);
        if (!name || pl.customStatuses.length >= MAX_CUSTOM_STATUSES) {
            game.history.pop();
            throw new Error(!name ? "empty status name" : "too many custom statuses");
        }
        pl.customStatuses.push({ name: name, on: false });
        pushLog(game, pl.name + " added status \"" + name + "\"");
        break;

    case "customStatus":
        pl = game.players[action.player];
        var cs = pl.customStatuses[action.index];
        if (!cs) {
            game.history.pop();
            throw new Error("no custom status at index " + action.index);
        }
        cs.on = !cs.on;
        pushLog(game, pl.name + " " + cs.name + " " + (cs.on ? "on" : "off"));
        break;

    case "removeCustomStatus":
        pl = game.players[action.player];
        if (!pl.customStatuses[action.index]) {
            game.history.pop();
            throw new Error("no custom status at index " + action.index);
        }
        pl.customStatuses.splice(action.index, 1);
        break;

    case "addCustomCounter":
        pl = game.players[action.player];
        name = String(action.name || "").trim().slice(0, 16);
        if (!name || pl.customCounters.length >= MAX_CUSTOM_COUNTERS) {
            game.history.pop();   // invalid: no snapshot
            throw new Error(!name ? "empty counter name" : "too many custom counters");
        }
        pl.customCounters.push(withMax({ name: name, value: 0 }, action.max));
        pushLog(game, pl.name + " added counter \"" + name + "\"");
        break;

    case "customCounter":
        pl = game.players[action.player];
        var cc = pl.customCounters[action.index];
        if (!cc) {
            game.history.pop();
            throw new Error("no custom counter at index " + action.index);
        }
        cc.value = Math.max(0, cc.value + action.delta);
        if (cc.max) cc.value = Math.min(cc.max, cc.value);
        pushLog(game, pl.name + " " + cc.name + " \u2192 " + cc.value);
        break;

    case "removeCustomCounter":
        pl = game.players[action.player];
        if (!pl.customCounters[action.index]) {
            game.history.pop();
            throw new Error("no custom counter at index " + action.index);
        }
        pushLog(game, pl.name + " removed counter \"" + pl.customCounters[action.index].name + "\"");
        pl.customCounters.splice(action.index, 1);
        break;

    case "nameCommander":
        pl = game.players[action.player];
        name = String(action.name || "").slice(0, 24);
        pl.commanderNames[action.slot || 0] = name;
        break;

    case "colour":
        if (!isColour(action.colour) || playerColours(game.players)
                .some(function (c, i) { return c === action.colour && i !== action.player; })) {
            game.history.pop();
            throw new Error("colour not available: " + action.colour);
        }
        game.players[action.player].colour = action.colour;
        break;

    case "rename":
        name = String(action.name || "").slice(0, 24);
        game.players[action.player].name = name || ("Player " + (action.player + 1));
        break;

    default:
        // unknown action: roll back the snapshot we pushed
        game.history.pop();
        throw new Error("unknown action type: " + action.type);
    }
    // Label the snapshot with this action's log line so undo/redo can say
    // what they reverted. Compared by identity, not length: a full log
    // shifts on push, leaving the length unchanged. Actions that don't
    // log fall back to their type. restoreSnapshot ignores the extra
    // field, so old saves (snapshots without .text) stay loadable.
    var lastLogNow = game.log[game.log.length - 1];
    snap.text = (lastLogNow && lastLogNow !== lastLogBefore) ? lastLogNow.text : action.type;
    return game;
}

/* The value a ± step would change, or null for actions that have no
 * floor at 0 (life). */
function stepValue(game, action) {
    var pl = game.players[action.player];
    switch (action.type) {
    case "counter":
        return counterOf(pl, action.counter);
    case "cmdDamage":
        return pl.cmdDamage[action.source][action.slot || 0];
    case "customCounter":
        return pl.customCounters[action.index] ? pl.customCounters[action.index].value : null;
    default:
        return null;
    }
}

/* Would this ± step change anything? Lowering a value that is already
 * 0, or raising a custom counter already at its max, would only add an
 * empty undo step (and holding − on an empty value would soon push out
 * all the real ones). The app root's step() skips those. */
function stepAllowed(game, action) {
    var v = stepValue(game, action);
    if (v === null) return true;
    if (action.delta < 0 && v === 0) return false;
    if (action.delta > 0 && action.type === "customCounter") {
        var cc = game.players[action.player].customCounters[action.index];
        if (cc && cc.max && v >= cc.max) return false;
    }
    return true;
}

/* Toggling autoDeath is retroactive: ON recomputes death for every player
 * immediately; OFF clears all dead flags — with detection off, nothing
 * else can ever clear a stale flag (refreshDeath early-returns), so
 * "off" means nobody is auto-marked. Not an undoable action. */
function setAutoDeath(game, on) {
    game.settings.autoDeath = !!on;
    for (var p = 0; p < game.players.length; p++) {
        if (on) refreshDeath(game, p);
        else game.players[p].dead = false;
    }
    return game;
}

/* ---------- undo / redo ---------- */

function canUndo(game) { return game.history.length > 0; }
function canRedo(game) { return game.future.length > 0; }

function undo(game) {
    if (!canUndo(game)) return game;
    var entry = game.history.pop();
    var current = snapshotOf(game);
    current.text = entry.text;      // the same action re-applies on redo
    game.future.push(current);
    restoreSnapshot(game, entry);
    pushLog(game, entry.text ? "undo: " + entry.text : "undo");
    return game;
}

function redo(game) {
    if (!canRedo(game)) return game;
    var entry = game.future.pop();
    var current = snapshotOf(game);
    current.text = entry.text;      // undoing again reverts the same action
    game.history.push(current);
    restoreSnapshot(game, entry);
    pushLog(game, entry.text ? "redo: " + entry.text : "redo");
    return game;
}

/* ---------- reset / serialization ---------- */

/* A custom counter may have a highest value (`max`, a whole number of
 * at least 1); one without goes up without limit. */
function withMax(counter, max) {
    if (isWhole(max) && max >= 1) counter.max = max;
    return counter;
}
function zeroCounter(c) { return withMax({ name: c.name, value: 0 }, c.max); }

/* Colour is optional: copied only where the player has chosen, so
 * games that never use it serialize exactly as before. */
function copyLook(from, to) {
    if (from.colour !== undefined) to.colour = from.colour;
}

function resetGame(game, startingLife) {
    var n = game.players.length;
    var names = game.players.map(function (p) { return p.name; });
    var partners = game.players.map(function (p) { return p.partners; });
    var cmdNames = game.players.map(function (p) { return clone(p.commanderNames); });
    var customs = game.players.map(function (p) {
        return p.customCounters.map(zeroCounter);
    });
    var statuses = game.players.map(function (p) {
        return p.customStatuses.map(function (c) { return { name: c.name, on: false }; });
    });
    var fresh = createGame(n, startingLife !== undefined ? startingLife : game.startingLife);
    for (var i = 0; i < n; i++) {
        fresh.players[i].name = names[i];
        fresh.players[i].partners = partners[i];
        fresh.players[i].commanderNames = cmdNames[i];
        fresh.players[i].customCounters = customs[i];
        fresh.players[i].customStatuses = statuses[i];
        copyLook(game.players[i], fresh.players[i]);
    }
    fresh.settings = clone(game.settings);
    // Reset is UNDOABLE: the old undo trail carries over, topped with a
    // snapshot of the full pre-reset state — an accidental reset (pulley
    // item or the one-tap cover action) is recovered by a single Undo,
    // and further undos continue into the pre-reset history.
    var snap = snapshotOf(game);
    snap.text = "Reset (life " + fresh.startingLife + ")";
    fresh.history = game.history.concat([snap]);
    if (fresh.history.length > MAX_UNDO)
        fresh.history = fresh.history.slice(fresh.history.length - MAX_UNDO);
    pushLog(fresh, snap.text);
    return fresh;
}

/* New game seeded from an existing one: fresh state, but player
 * identities carry over seat-for-seat (name, partners, commander names,
 * colour, custom counter/status names — values zeroed / switched off, like
 * resetGame). Seats beyond the old player count get defaults; shrinking
 * drops the extras. Settings carry over. */
function newGameFrom(oldGame, playerCount, startingLife) {
    var fresh = createGame(playerCount, startingLife);
    for (var i = 0; i < fresh.players.length && i < oldGame.players.length; i++) {
        var src = oldGame.players[i], dst = fresh.players[i];
        dst.name = src.name;
        dst.partners = src.partners;
        dst.commanderNames = clone(src.commanderNames);
        dst.customCounters = src.customCounters.map(zeroCounter);
        dst.customStatuses = src.customStatuses.map(function (c) { return { name: c.name, on: false }; });
        copyLook(src, dst);
    }
    fresh.settings = clone(oldGame.settings);
    return fresh;
}

/* Shuffle seating (Fisher-Yates). Whole player objects move — name,
 * partners, commander names, colour, counters — and every player's cmdDamage
 * matrix is reindexed so damage-from-source follows the source player's
 * new seat. `rand` is injectable for deterministic tests: a function
 * returning [0, 1); defaults to Math.random. Not an undoable action —
 * meant for freshly created games (empty history); snapshots taken
 * before a shuffle would restore the old seating order. */
function shuffleSeats(game, rand) {
    rand = rand || Math.random;
    var n = game.players.length;
    var perm = [];                       // perm[newSeat] = oldSeat
    for (var i = 0; i < n; i++) perm.push(i);
    for (var j = n - 1; j > 0; j--) {
        var k = Math.floor(rand() * (j + 1));
        var t = perm[j]; perm[j] = perm[k]; perm[k] = t;
    }
    var players = [];
    for (var ns = 0; ns < n; ns++) {
        var p = game.players[perm[ns]];
        p.index = ns;
        var row = [];                    // new source seat x held old seat perm[x]
        for (var x = 0; x < n; x++) row.push(p.cmdDamage[perm[x]]);
        p.cmdDamage = row;
        players.push(p);
    }
    game.players = players;
    pushLog(game, "Seating randomized");
    return game;
}

/* Stats identity key. Records key players by NAME across games, and
 * "Alder" / "alder " are the same human: aggregate on the trimmed,
 * case-insensitive form (display keeps whatever casing was typed). */
function nameKey(name) {
    return String(name || "").trim().toLowerCase();
}

/* Finished-game record for the stats store. Pure summarizer — the
 * engine does NOT store stats (they span games; the app keeps them in
 * dconf). Winner is recorded by NAME: records outlive the game object
 * and seat indices change between games. */
function summarizeGame(game, winnerIndex) {
    var w = game.players[winnerIndex];
    return {
        endedAt: Date.now(),
        playerCount: game.players.length,
        startingLife: game.startingLife,
        players: game.players.map(function (p) { return p.name; }),
        winner: w ? w.name : "",
        dead: game.players.filter(function (p) { return p.dead; })
                          .map(function (p) { return p.name; })
    };
}

function serialize(game) {
    return JSON.stringify(game);
}

function deserialize(json) {
    var g = JSON.parse(json);
    if (g.schema !== SCHEMA_VERSION)
        throw new Error("unsupported save schema: " + g.schema);
    // Strict shape validation: a parseable-but-malformed save must be
    // REJECTED (callers fall back to a fresh game), never loaded — a
    // half-broken game object renders as NaN/undefined and autosave
    // would persist the breakage on every subsequent launch.
    if (!Array.isArray(g.players) || !g.players.length)
        throw new Error("corrupt save: no players");
    var n = g.players.length;
    for (var i = 0; i < n; i++) {
        var p = g.players[i];
        if (!p || typeof p.name !== "string" || typeof p.life !== "number"
            || !p.counters || typeof p.counters !== "object"
            || !Array.isArray(p.commanderNames)
            || !Array.isArray(p.customCounters) || !Array.isArray(p.customStatuses)
            || !Array.isArray(p.cmdDamage) || p.cmdDamage.length !== n)
            throw new Error("corrupt save: bad player " + i);
        for (var s = 0; s < n; s++) {
            var row = p.cmdDamage[s];
            if (!Array.isArray(row) || row.length !== 2
                || typeof row[0] !== "number" || typeof row[1] !== "number")
                throw new Error("corrupt save: bad cmdDamage " + i + "/" + s);
        }
    }
    // settings: normalize unexpected types to the defaults (true) rather
    // than reject — only a literal false means false
    if (!g.settings || typeof g.settings !== "object") g.settings = {};
    g.settings.cmdDamageAffectsLife = g.settings.cmdDamageAffectsLife !== false;
    g.settings.autoDeath = g.settings.autoDeath !== false;
    if (!Array.isArray(g.history)) g.history = [];
    if (g.history.length > MAX_UNDO)   // saves from a deeper-undo era shrink on load
        g.history = g.history.slice(g.history.length - MAX_UNDO);
    if (!Array.isArray(g.future)) g.future = [];
    if (!Array.isArray(g.log)) g.log = [];
    // Clean-ups that change nothing in a well-formed save, done in the
    // game and in every undo and redo snapshot, so undo can't bring them
    // back: a `background` field (never written by this app) is dropped,
    // and a custom counter's highest value that isn't a whole number
    // of at least 1 is dropped too.
    var states = [g].concat(g.history, g.future);
    for (var t = 0; t < states.length; t++) {
        var st = states[t];
        if (!st || !Array.isArray(st.players)) continue;
        for (var q = 0; q < st.players.length; q++) {
            var sp = st.players[q];
            if (!sp) continue;
            if ("background" in sp) delete sp.background;
            if (!Array.isArray(sp.customCounters)) continue;
            for (var c = 0; c < sp.customCounters.length; c++) {
                var cc = sp.customCounters[c];
                if (cc && "max" in cc && !(isWhole(cc.max) && cc.max >= 1)) delete cc.max;
            }
        }
    }
    return g;
}

/* ---------- node test shim (inert in QML) ---------- */
if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        SCHEMA_VERSION: SCHEMA_VERSION,
        MAX_CUSTOM_COUNTERS: MAX_CUSTOM_COUNTERS,
        MAX_CUSTOM_STATUSES: MAX_CUSTOM_STATUSES,
        LETHAL_CMD_DAMAGE: LETHAL_CMD_DAMAGE,
        MAX_UNDO: MAX_UNDO,
        OPTIONAL_COUNTERS: OPTIONAL_COUNTERS,
        COLOURS: COLOURS,
        SEAT_COLOURS: SEAT_COLOURS,
        isColour: isColour,
        playerColours: playerColours,
        counterOf: counterOf,
        stepAllowed: stepAllowed,
        createGame: createGame,
        applyAction: applyAction,
        setAutoDeath: setAutoDeath,
        undo: undo, redo: redo,
        canUndo: canUndo, canRedo: canRedo,
        resetGame: resetGame,
        newGameFrom: newGameFrom,
        shuffleSeats: shuffleSeats,
        summarizeGame: summarizeGame,
        nameKey: nameKey,
        serialize: serialize, deserialize: deserialize,
        commanderLabel: commanderLabel,
        maxCmdDamage: maxCmdDamage
    };
}
