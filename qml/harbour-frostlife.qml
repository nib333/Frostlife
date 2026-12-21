import QtQuick 2.6
import Sailfish.Silica 1.0
import Nemo.Configuration 1.0
import Nemo.KeepAlive 1.2
import "js/gamestate.js" as Game
import "js/stats.js" as Stats
import "js/table.js" as Table
import "js/press.js" as Press
import "pages"

/* Root window. Owns the single game object and exposes a tiny API the
 * pages use:
 *     app.game               — current game (plain JS object)
 *     app.rev                — bump-on-change revision; bind to it to refresh
 *     app.act(action)        — apply an action (see gamestate.js)
 *     app.step(action)       — a ± step: skipped when it would change
 *                              nothing (− at 0, + at a counter's max)
 *     app.undoAction() / app.redoAction() / app.canUndo / app.canRedo
 *     app.newGame(n, life) / app.reset()
 * All mutations autosave (debounced) to dconf via ConfigurationValue.
 */
ApplicationWindow {
    id: app

    property var game: Game.createGame(4, 40)
    property int rev: 0
    property bool canUndo: false
    property bool canRedo: false

    /* Dark palette (see CLAUDE.md). Lives on the root window as
     * app.pal.* — the qmldir singleton failed to resolve at runtime
     * on-device, leaving default-white Rectangles everywhere. */
    readonly property QtObject pal: QtObject {
        // NOTE: the canvas color is NOT here — it switches at runtime
        // (true-black toggle) and inline-QtObject sub-properties don't
        // deliver changes to long-lived pages on device. It lives as
        // the flat root property `app.canvasColor` below.
        readonly property color surface:     "#1c2832"  // player panels — the ink surface tone
        readonly property color surfaceAlt:  "#26333e"  // raised fills / pressed states
        readonly property color primaryText: "#f4f7f9"  // primary text on dark
        readonly property color mutedText:   "#9aa8b3"
        readonly property color hairline:    "#2b3a45"
        readonly property color frostBlue:   "#7dbfe5"  // accent / active states
        readonly property color success:     "#4ade80"
        readonly property color error:       "#f87171"
        readonly property color warning:     "#fbbf24"
        readonly property color deadOverlay: "#aa0e161d" // dimming for eliminated players
    }

    function _sync() {
        _notePanels()
        canUndo = Game.canUndo(game)
        canRedo = Game.canRedo(game)
        rev++
        saveTimer.restart()
    }

    function act(action) {
        Game.applyAction(game, action)
        _sync()
    }
    // A ± step from a pill or stepper. Lowering a value already at 0,
    // or raising a custom counter already at its max, would only add an
    // empty undo step (and a debounced save), so it does nothing.
    // Returns whether the action was applied.
    function step(action) {
        if (!Game.stepAllowed(game, action)) return false
        act(action)
        return true
    }
    function undoAction() { Game.undo(game); _sync() }
    function redoAction() { Game.redo(game); _sync() }
    function reset() { game = Game.resetGame(game); _clearTable(); _sync() }
    function newGame(n, life, shuffleSeating) {
        game = Game.newGameFrom(game, n, life) // identities carry seat-for-seat
        if (shuffleSeating) Game.shuffleSeats(game)
        _clearTable()
        _sync()
    }

    // ---- table layout memory: not saved, cleared with every new game
    // (New game, Reset, End game). The bar shows the last d20 and coin;
    // the big die or coin over the table (TableOverlay) reports its
    // result here once it has settled. Whatever is open over the table
    // closes when the table is cleared (tableCleared). ----
    property int tableDie: 0          // 0 = no roll yet this game
    property string tableCoin: ""     // "" = no flip yet; "Heads" | "Tails"
    signal tableCleared()
    function _clearTable() {
        tableDie = 0; tableCoin = ""; tablePanels = ({}); panelRev++
        tableCleared()
    }
    function tableRolled(kind, face) {
        if (kind === "coin") tableCoin = face
        else tableDie = face
    }

    // What each seat's open panel remembers (js/table.js freshPanel):
    // whether it is open, its view and pages, its +1/−1 switch. Plain
    // JS objects by seat index, so panels bind through panelRev, as
    // everything in the game binds through rev.
    property var tablePanels: ({})
    property int panelRev: 0
    function panelOf(seat) { return tablePanels[seat] || Table.CLOSED_PANEL }
    function panelDo(seat, what, arg) {
        var panel = Table.panelStep(tablePanels[seat] || Table.freshPanel(), what, arg, Date.now())
        if (panel.open) Table.noteSplits(game, seat, panel)
        tablePanels[seat] = panel
        panelRev++
    }
    function _notePanels() {
        for (var seat in tablePanels)
            if (tablePanels[seat].open && seat < game.players.length)
                Table.noteSplits(game, Number(seat), tablePanels[seat])
    }
    // A press on one of an open panel's controls (Table.controlAction).
    function panelControl(seat, control, hold) {
        var todo = Table.controlAction(game, seat, control, panelOf(seat).sign, hold)
        if (!todo) return false
        if (todo.step) return step(todo.action)
        act(todo.action)
        return true
    }

    // ---- fingers on the table's own controls (TouchZone) ----
    // True while any TouchZone is pressed. The main page's Flickable is
    // switched off for that time: otherwise it watches every finger on
    // a panel too, and with two fingers down at different heights it
    // takes one of them for a scroll (that zone never sees the finger
    // lift) or opens the pulley menu from a panel. Worked out again
    // from the zones' own state on every change, so it can't drift.
    property var _zonesDown: []
    property bool tableTouched: false
    function zoneTouched(zone, down) {
        var live = []
        for (var i = 0; i < _zonesDown.length; i++) {
            var z = _zonesDown[i]
            if (z && z !== zone && z.down) live.push(z)
        }
        if (down) live.push(zone)
        _zonesDown = live
        tableTouched = live.length > 0
    }
    // Ends every press on the table without acting: a hold stops
    // repeating, and a finger that is still down does nothing when it
    // lifts. Called when something opens over the table.
    function endTouches() {
        var zones = _zonesDown.slice()
        for (var i = 0; i < zones.length; i++)
            if (zones[i]) zones[i].cancel()
    }
    // The table has just turned with the phone (MainPage): every press
    // ends as above, and for a moment no new one begins. What was under
    // a finger may be something else now.
    property bool tableQuiet: false
    Timer { id: quietTimer; interval: Press.TAP_GUARD_MS; onTriggered: app.tableQuiet = false }
    function tableTurned() {
        tableQuiet = true
        quietTimer.restart()
        endTouches()
    }

    function cmdLabel(sourceIndex, slot) { return Game.commanderLabel(game.players[sourceIndex], slot) }

    // Rules settings live in game.settings (serialized with the save).
    // Changing one is not an undoable action — it goes straight to the
    // game object, then bumps rev + autosaves.
    function setSetting(key, value) {
        if (key === "autoDeath") Game.setAutoDeath(game, value) // retroactive (see engine)
        else game.settings[key] = value
        _sync()
    }

    // ---- per-game stats store (spans games — NOT in gamestate.js) ----
    // JSON array of summarizeGame records, most recent 200 kept.
    ConfigurationValue {
        id: statsStore
        key: "/apps/harbour-frostlife/stats"
        defaultValue: "[]"
    }
    property int statsRev: 0    // bump on store writes; StatsPage binds through it
    // Malformed records are dropped on read, so a corrupt entry can't
    // break aggregation (see js/stats.js, tested under node).
    function statsRecords() { return Stats.parseRecords(statsStore.value) }
    function endGame(winnerIndex) {
        var arr = Stats.appendRecord(statsRecords(), Game.summarizeGame(game, winnerIndex))
        statsStore.value = JSON.stringify(arr)
        statsRev++
        reset()   // fresh game, same players/names
    }
    function clearStats() {
        statsStore.value = "[]"
        statsRev++
    }

    // ---- app settings (device-level, NOT game state) ----
    ConfigurationValue {
        id: cfgKeepAwake
        key: "/apps/harbour-frostlife/keepAwake"
        defaultValue: true
    }
    ConfigurationValue {
        id: cfgTrueBlack
        key: "/apps/harbour-frostlife/trueBlack"
        defaultValue: false
        onValueChanged: app._applyCanvas()
    }
    // Canvas is the one theme token that changes at runtime (true-black
    // toggle). It lives as a ROOT property — the same proven-reactive
    // path as app.rev — because bindings through the inline pal QtObject
    // did not refresh long-lived pages on device. Pages bind
    // app.canvasColor.
    property color canvasColor: "#0e161d"
    function _applyCanvas() {
        canvasColor = (cfgTrueBlack.value === true) ? "#000000" : "#0e161d"
    }
    ConfigurationValue {
        id: cfgSeating
        key: "/apps/harbour-frostlife/seatingLayout"
        defaultValue: "rows"    // "classic" | anything else: the table
    }
    // Hidden developer switch for the table-layout device spike
    // (qml/spike/). Off unless set by hand over SSH:
    //     dconf write /apps/harbour-frostlife/spike true
    // It only adds a "Table spike" entry to the main pulley menu.
    ConfigurationValue {
        id: cfgSpike
        key: "/apps/harbour-frostlife/spike"
        defaultValue: false
    }
    readonly property bool spikeEnabled: cfgSpike.value === true
    property alias keepAwake: cfgKeepAwake.value
    property alias trueBlack: cfgTrueBlack.value
    property alias seatingLayout: cfgSeating.value
    // the table layout unless the classic one was chosen in Settings
    // (older values "rows" and "around" both mean the table)
    readonly property bool tableMode: cfgSeating.value !== "classic"

    // ---- persistence (JSON blob in dconf; small state, Harbour-safe) ----
    ConfigurationValue {
        id: savedGame
        key: "/apps/harbour-frostlife/game"
        defaultValue: ""
    }
    Timer { // debounce writes: at most one save per second of activity
        id: saveTimer
        interval: 1000
        onTriggered: savedGame.value = Game.serialize(game)
    }
    Component.onCompleted: {
        _applyCanvas()
        if (savedGame.value && savedGame.value.length > 0) {
            try { game = Game.deserialize(savedGame.value); _sync() }
            catch (e) { console.warn("save restore failed:", e) }
        }
    }
    Connections { // flush pending save when backgrounded
        target: Qt.application
        onStateChanged: if (Qt.application.state !== Qt.ApplicationActive)
            savedGame.value = Game.serialize(game)
    }

    // ---- keep the screen awake while the app is visible (user-gated) ----
    DisplayBlanking {
        preventBlanking: cfgKeepAwake.value === true
                         && Qt.application.state === Qt.ApplicationActive
    }

    initialPage: Component { MainPage {} }
    cover: Qt.resolvedUrl("cover/CoverPage.qml")
    // Every page says for itself how it may turn: the main page with
    // the table and the pushed pages every way, the classic layout
    // upright only.
    allowedOrientations: Orientation.All
}
