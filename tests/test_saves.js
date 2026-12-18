/* Saves and stats written by version 1.0.1 must load unchanged.
 *
 * The files in tests/fixtures/ were written by the 1.0.1 engine (before
 * the colour, rad, custom-counter max and step additions) with a fixed
 * clock and made-up names. Never regenerate them with a newer engine:
 * they stand for what is in dconf on phones today.
 *   save-fresh-4p.json  a new 4-player game
 *   save-busy-6p.json   6 players with partners, commander names,
 *                       custom counters and statuses, monarch,
 *                       initiative, blessing, a death at 21, an undone
 *                       Reset, a full (trimmed) undo trail and two redos
 *   save-legacy-3p.json an older save: no cmdTaxPartner anywhere, and
 *                       undo snapshots without their text label
 *   stats-store.json    the stats store string, three finished games
 * run: node tests/test_saves.js */
"use strict";
const fs = require("fs");
const path = require("path");
const { ok, same, section, done } = require("./lib/harness.js");
const G = require("../qml/js/gamestate.js");
const Stats = require("../qml/js/stats.js");

const FIX = path.join(__dirname, "fixtures");
const read = (f) => fs.readFileSync(path.join(FIX, f), "utf8");
const SAVES = ["save-fresh-4p.json", "save-busy-6p.json", "save-legacy-3p.json"];

section("byte-identical round trip");
for (const f of SAVES) {
    const wire = read(f);
    ok(G.serialize(G.deserialize(wire)) === wire, f + ": deserialize → serialize is byte-identical");
}

section("the busy 6-player save loads as it was");
let g = G.deserialize(read("save-busy-6p.json"));
ok(g.players.map((p) => p.name).join() === "Alder,Birch,Cedar,Dove,Elm,Fern", "names");
ok(g.players[2].partners && g.players[2].commanderNames[0] === "Left Half", "partners and commander names");
ok(g.players[0].cmdDamage[2][0] === 7 && g.players[0].cmdDamage[2][1] === 5, "partner damage");
ok(g.players[5].dead && g.players[5].cmdDamage[4][0] === 21, "death at 21 commander damage");
ok(g.players[1].customCounters.length === 2 && g.players[1].customCounters[0].value === 3, "custom counters");
ok(!("max" in g.players[1].customCounters[0]), "old custom counters have no max");
ok(g.players[3].customStatuses[0].on === true, "custom status");
ok(g.players[0].monarch && g.players[5].initiative && g.players[4].cityBlessing, "monarch, initiative, blessing");
ok(g.players[2].counters.cmdTax === 2 && g.players[2].counters.cmdTaxPartner === 1, "both taxes");
ok(g.history.length === 48 && g.future.length === 2, "undo trail and redo entries");
same(G.playerColours(g.players), ["blue", "red", "green", "gold", "purple", "white"],
     "no colour chosen: everyone gets their seat colour");

section("the old undo trail still works with the new engine");
const before = JSON.stringify(g.players);
G.redo(g); G.redo(g);
ok(g.future.length === 0, "both redos apply");
G.undo(g); G.undo(g);
ok(JSON.stringify(g.players) === before, "and undo back to the saved state");
let steps = 0;
while (G.canUndo(g)) { G.undo(g); steps++; }
ok(steps === 48, "every saved undo step restores without error");

section("new features on an old save");
g = G.deserialize(read("save-busy-6p.json"));
G.applyAction(g, { type: "counter", player: 0, counter: "rad", delta: 2 });
G.applyAction(g, { type: "colour", player: 3, colour: "teal" });
G.applyAction(g, { type: "addCustomCounter", player: 0, name: "Speed", max: 4 });
G.applyAction(g, { type: "blessing", player: 4, value: false });
ok(g.players[0].counters.rad === 2 && g.players[3].colour === "teal", "rad and colour on an old save");
ok(g.history.length === 50, "the undo trail stays bounded");
let wire = G.serialize(g);
ok(G.serialize(G.deserialize(wire)) === wire, "and it round-trips byte-identically");
G.undo(g); G.undo(g); G.undo(g); G.undo(g);
ok(!("rad" in g.players[0].counters) && !("colour" in g.players[3]), "undo takes the new fields away again");

section("the older 3-player save");
g = G.deserialize(read("save-legacy-3p.json"));
ok(g.players.every((p) => !("cmdTaxPartner" in p.counters)), "it has no cmdTaxPartner");
ok(G.counterOf(g.players[0], "cmdTaxPartner") === 0, "which reads as 0");
ok(!G.stepAllowed(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: -1 }), "− at 0 is skipped");
G.applyAction(g, { type: "counter", player: 0, counter: "cmdTaxPartner", delta: 1 });
ok(g.players[0].counters.cmdTaxPartner === 1, "and it can be raised");
G.undo(g); G.undo(g);
ok(g.log[g.log.length - 1].text === "undo", "a snapshot without text undoes as plain undo");
ok(g.players[1].counters.cmdTax === 0 && g.players[0].life === 17, "and restores its state");
ok(G.serialize(G.resetGame(g)).indexOf("colour") < 0, "a Reset adds no colour field");

section("stats");
const store = read("stats-store.json");
const records = Stats.parseRecords(store);
ok(records.length === 3, "three records load");
ok(JSON.stringify(records) === store, "unchanged, byte for byte");
same(records[2].dead, ["Alder", "Fern"], "the dead list");
ok(records[1].winner === "Birch" && records[2].playerCount === 6, "winner and player count");
const next = Stats.appendRecord(records, G.summarizeGame(G.deserialize(read("save-busy-6p.json")), 0));
ok(next.length === 4 && records.length === 3, "appending returns a new array");
ok(JSON.stringify(next).indexOf(store.slice(0, -1)) === 0, "the old records stay as they were");
ok(Stats.parseRecords("").length === 0 && Stats.parseRecords(undefined).length === 0, "an empty store is no records");
ok(Stats.parseRecords("{oops").length === 0 && Stats.parseRecords('{"a":1}').length === 0,
   "a corrupt or non-array store is no records");
const mixed = JSON.parse(store);
mixed.splice(1, 0, null, { winner: 3 }, { players: [], winner: "x" });
ok(Stats.parseRecords(JSON.stringify(mixed)).length === 3, "malformed entries are skipped, the rest kept");
let many = [];
for (let i = 0; i < Stats.MAX_STATS_RECORDS; i++) many = Stats.appendRecord(many, { endedAt: i, players: [], winner: "" });
many = Stats.appendRecord(many, { endedAt: 999, players: [], winner: "" });
ok(many.length === 200 && many[0].endedAt === 1 && many[199].endedAt === 999, "the oldest drop off past 200");

done();
