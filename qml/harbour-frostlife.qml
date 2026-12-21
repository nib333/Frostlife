import QtQuick 2.6
import Sailfish.Silica 1.0
import Nemo.Configuration 1.0
import Nemo.KeepAlive 1.2
import "js/gamestate.js" as Game
import "js/stats.js" as Stats
import "js/table.js" as Table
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
    // (New game, Reset, End game). The bar shows the last d20 and coin. ----
    property int tableDie: 0          // 0 = no roll yet this game
    property string tableCoin: ""     // "" = no flip yet; "Heads" | "Tails"
    function _clearTable() { tableDie = 0; tableCoin = "" }
    function rollDie() { tableDie = Table.rollD20() }
    function flipCoin() { tableCoin = Table.flipCoin() }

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
    // Portrait everywhere; the device spike page also tries landscape.
    allowedOrientations: pageStack.currentPage && pageStack.currentPage.objectName === "tableSpike"
                         ? Orientation.All : Orientation.Portrait
}
