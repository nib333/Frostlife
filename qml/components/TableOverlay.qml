import QtQuick 2.6
import "../js/seating.js" as Seating
import "../js/table.js" as Table
import "../js/overlay.js" as Overlay
import "../js/palette.js" as Palette
import "../js/press.js" as Press

/* Everything that opens over the table layout, one at a time, on a
 * dimmed table (js/overlay.js has the sizes, js/press.js the timing):
 *   roll      the big d20 or coin. The result shows twice: once for each
 *             long side of the phone, turned to it (with two players,
 *             once for each end). It stays until the next tap anywhere;
 *             taps are ignored while it rolls and for 300 ms after.
 *   menu      one upright card with the pulley menu's entries, and Close
 *   newgame   one upright card: the names, Start, Change setup, Cancel
 *   endgame   an area on every seat, turned to its player: the first
 *             tap selects the winner, a second one confirms. One upright
 *             Cancel in the middle of the bar.
 * Opening any of them ends every press on the table (a hold stops, and a
 * finger still down does nothing when it lifts), and the first 300 ms of
 * presses on what has opened are ignored. The cards close with their
 * Close or Cancel or a tap beside them, End game only with its Cancel.
 *
 * Every control is a TouchZone, so it works while other fingers are on
 * the screen. A zone over the whole screen takes whatever the controls
 * don't: nothing reaches the table or the pulley menu underneath.
 *
 * The item fills the page and lives beside the table, not in it: the
 * table is rebuilt when the app comes back to the foreground, and what
 * is open stays. Sizes inside are layout units (u px each).
 *
 * When the page has turned with the phone (`turns`), the die, the coin
 * and End game are drawn as the table is: laid out for the phone held
 * upright and turned back on the page, so each face and each seat's
 * area lies where that player sits. The cards and End game's Cancel are
 * upright on the page, for whoever holds the phone. Whatever is open
 * stays open through a turn: the die or coin keeps rolling or keeps its
 * result, a card or End game (with its selection) stays as it was. */
Item {
    id: overlay
    objectName: "tableOverlay"

    property real gutter: 6              // px between the table's areas, and its margin
    property real cut: 0                 // px of camera clearance at the top of the phone
    property int turns: 0                // quarter turns the table is drawn turned back on the page

    signal opened()                      // something is about to show
    signal pageRequested(string id)      // history, settings, tools, stats, newgame

    property string view: ""             // "" | "roll" | "menu" | "newgame" | "endgame"
    readonly property bool shown: view !== ""
    property real quietUntil: 0          // presses that started before this (ms) are ignored

    // ---- the big die or coin ----
    property string rollKind: "d20"      // "d20" | "coin"
    property string rollText: ""         // the face that shows now
    property bool rollUnderline: false   // 6 and 9
    property bool rolling: false
    property var _roll: null             // Press.createBigRoll, while one is open

    // ---- End game ----
    property int endSelected: -1         // the seat the first tap chose
    property var _confirm: null          // Press.createConfirm

    readonly property real u: Math.min(width, height) / 390
    // the table's own size: the phone held upright
    readonly property real tableW: Math.min(width, height)
    readonly property real tableH: Math.max(width, height)
    // where an upright card may be: the page, less the camera's end of it
    readonly property var cardRoom: Overlay.cardRoom(u > 0 ? width / u : 0, u > 0 ? height / u : 0,
                                                     Seating.cameraEdge(turns), u > 0 ? cut / u : 0)
    readonly property int n: app.rev >= 0 ? app.game.players.length : 2

    readonly property color dim: "#cc04080b"
    readonly property color textColour: "#b8c6cf"
    readonly property color accent: "#8cc4ea"
    readonly property color accentInk: "#0e161d"
    readonly property color gold: "#f0d27a"

    visible: shown

    function close() {
        if (_roll) { _roll.cancel(); _roll = null }
        rolling = false
        view = ""
    }
    function _open(next) {
        quietUntil = Date.now() + Press.TAP_GUARD_MS
        view = next
        opened()
    }
    function openRoll(kind) {
        close()
        app.endTouches()
        rollKind = kind
        _roll = Press.createBigRoll(_scheduler(), {
            roll: function () { return kind === "coin" ? Table.flipCoin() : Table.rollD20() },
            onFace: function (face, last) {
                rollText = String(face)
                rollUnderline = kind !== "coin" && Press.needsUnderline(face)
                rolling = !last
                if (last) app.tableRolled(kind, face)    // the bar keeps it
            }
        })
        _roll.start()
        _open("roll")
    }
    function openMenu() {
        close()
        app.endTouches()
        _open("menu")
    }
    function openNewGame() {
        close()
        app.endTouches()
        _open("newgame")
    }
    function openEndGame() {
        close()
        app.endTouches()
        _confirm = Press.createConfirm({ now: function () { return Date.now() } })
        endSelected = -1
        _open("endgame")
    }

    // A tile of the menu card (Overlay.menuKind).
    function pick(id) {
        var kind = Overlay.menuKind(id)
        close()
        if (kind === "quick") openNewGame()
        else if (kind === "end") openEndGame()
        else if (kind === "page") pageRequested(id)
        else if (id === "reset") app.reset()
        else if (id === "undo") app.undoAction()
        else if (id === "redo") app.redoAction()
    }
    // A button of the quick New game: the same players, life and seats
    // again, or the New game page to change them.
    function quickPick(id) {
        close()
        if (id === "start") app.newGame(app.game.players.length, app.game.startingLife, false)
        else if (id === "setup") pageRequested("newgame")
    }
    // A tap on a seat's End game area: the first selects, a second one
    // that started at least 300 ms later records the win, exactly as
    // the End game page does.
    function endTap(zone, seat) {
        if (zone.pressedAt < quietUntil || !_confirm || seat >= app.game.players.length) return
        var sure = _confirm.tap(seat, zone.pressedAt)
        endSelected = _confirm.selected()
        if (!sure) return
        close()
        app.endGame(seat)
    }
    // The page has turned: what is open stays (the die or coin goes on
    // rolling, or keeps its result), and presses wait out the guard
    // again, so a finger that was down does nothing when it lifts.
    function turned() {
        if (shown) quietUntil = Date.now() + Press.TAP_GUARD_MS
    }

    Connections { // New game, Reset or End game, also from the cover
        target: app
        onTableCleared: overlay.close()
    }

    // press.js wants setTimeout/clearTimeout/now; one-shot Timers made
    // on demand stand in for them (as in TouchZone)
    Component { id: timerComponent; Timer {} }
    function _scheduler() {
        return {
            setTimeout: function (fn, ms) {
                var t = timerComponent.createObject(overlay, { interval: Math.max(1, Math.round(ms)) })
                t.triggered.connect(function () { t.destroy(); fn() })
                t.start()
                return t
            },
            clearTimeout: function (t) { if (t) { t.stop(); t.destroy() } },
            now: function () { return Date.now() }
        }
    }

    Rectangle { // the dimmed table
        anchors.fill: parent
        color: overlay.view === "endgame" ? "#bf04080b" : overlay.dim
    }

    TouchZone { // everything beside the controls
        id: catcher
        objectName: "catcher"
        anchors.fill: parent
        holds: false
        onTapped: {
            if (overlay.view === "roll") {
                if (overlay._roll && overlay._roll.acceptsTap(pressedAt) && pressedAt >= overlay.quietUntil)
                    overlay.close()
            } else if (overlay.view === "menu" || overlay.view === "newgame") {
                if (pressedAt >= overlay.quietUntil) overlay.close()
            }
        }
    }

    // ---- roll: the big d20 or coin ----
    Loader {
        anchors.fill: parent
        active: overlay.view === "roll"
        sourceComponent: Component {
            Item {
                id: rollView
                readonly property bool coin: overlay.rollKind === "coin"
                readonly property var m: Overlay.rollLayout(overlay.n, overlay.rollKind,
                    overlay.u > 0 ? overlay.tableW / overlay.u : 0, overlay.u > 0 ? overlay.tableH / overlay.u : 0)
                // turned with the table: a face to each long side of the phone
                rotation: -90 * overlay.turns
                // grey while it rolls, gold once it has settled
                readonly property color paint: overlay.rolling ? overlay.textColour : overlay.gold
                readonly property real line: Overlay.BIG_LINE * overlay.u

                Item {
                    id: big
                    objectName: "big"
                    anchors.centerIn: parent
                    width: rollView.m.w * overlay.u
                    height: rollView.m.h * overlay.u
                    transform: Rotation {
                        id: flip
                        origin.x: big.width / 2
                        origin.y: big.height / 2
                        axis { x: 1; y: 0; z: 0 }
                        angle: 0
                    }

                    // the die: a hexagon, point up, as three crossed bars;
                    // its outline is a larger one underneath
                    Repeater {
                        model: rollView.coin ? 0 : 3
                        Rectangle {
                            anchors.centerIn: parent
                            width: big.width
                            height: big.height / 2
                            rotation: index * 60
                            antialiasing: true
                            color: rollView.paint
                        }
                    }
                    Repeater {
                        model: rollView.coin ? 0 : 3
                        Rectangle {
                            anchors.centerIn: parent
                            width: big.width - 2 * rollView.line
                            height: width * Overlay.BIG_HEX / 2
                            rotation: index * 60
                            antialiasing: true
                            color: app.pal.surface
                        }
                    }
                    Rectangle { // the coin
                        visible: rollView.coin
                        anchors.fill: parent
                        radius: width / 2
                        antialiasing: true
                        color: app.pal.surface
                        border.width: rollView.line
                        border.color: rollView.paint
                    }

                    Repeater { // a face for each long side (two players: each end)
                        model: rollView.m.faces.length
                        Item {
                            readonly property var f: rollView.m.faces[index]
                            x: f ? f.cx * overlay.u : 0
                            y: f ? f.cy * overlay.u : 0
                            Text {
                                id: faceText
                                objectName: f ? "face:" + f.edge : ""
                                anchors.centerIn: parent
                                rotation: f ? f.rotation : 0
                                text: overlay.rollText
                                color: rollView.paint
                                font.pixelSize: Math.max(1, rollView.m.font * overlay.u)
                                font.bold: true

                                Rectangle { // 6 and 9: a line under the number
                                    visible: overlay.rollUnderline
                                    width: parent.width
                                    y: parent.baselineOffset + Overlay.UNDERLINE.below * faceText.font.pixelSize
                                    height: Overlay.UNDERLINE.thick * faceText.font.pixelSize
                                    color: rollView.paint
                                }
                            }
                        }
                    }
                }

                // it tumbles in while the faces flicker: the die spins,
                // the coin turns over
                ParallelAnimation {
                    id: tumble
                    NumberAnimation {
                        target: big; property: "scale"
                        from: 0.6; to: 1
                        duration: Press.DIE_ROLL_MS; easing.type: Easing.OutQuad
                    }
                    NumberAnimation {
                        target: rollView.coin ? flip : big
                        property: rollView.coin ? "angle" : "rotation"
                        from: rollView.coin ? 720 : -180; to: 0
                        duration: Press.DIE_ROLL_MS; easing.type: Easing.OutQuad
                    }
                }
                Component.onCompleted: tumble.start()
            }
        }
    }

    // ---- menu: one upright card ----
    Loader {
        anchors.centerIn: parent
        anchors.horizontalCenterOffset: overlay.cardRoom.dx * overlay.u
        anchors.verticalCenterOffset: overlay.cardRoom.dy * overlay.u
        active: overlay.view === "menu"
        sourceComponent: Component {
            Item {
                id: menu
                readonly property var items: app.rev >= 0 ? Overlay.menuItems(app.game) : []
                readonly property var m: Overlay.menuLayout(items.length, overlay.cardRoom.width,
                                                            overlay.cardRoom.height)
                width: m.width * overlay.u
                height: m.height * overlay.u

                TouchZone { objectName: "card"; anchors.fill: parent; holds: false } // not a tap beside the card
                Rectangle {
                    anchors.fill: parent
                    radius: Overlay.CARD_RADIUS * overlay.u
                    color: app.pal.surface
                    border.width: 1
                    border.color: app.pal.hairline
                }
                Repeater {
                    model: menu.items.length
                    OverlayTile {
                        readonly property var it: menu.items[index]
                        readonly property var at: menu.m.cells[index]
                        objectName: it ? "menu:" + it.id : ""
                        x: (menu.m.pad + (at ? at.x : 0)) * overlay.u
                        y: (menu.m.pad + (at ? at.y : 0)) * overlay.u
                        width: menu.m.tileW * overlay.u
                        height: menu.m.tileH * overlay.u
                        u: overlay.u
                        quietUntil: overlay.quietUntil
                        icon: it ? it.id : ""
                        label: it ? it.label : ""
                        usable: !!it && it.enabled
                        onPicked: overlay.pick(it.id)
                    }
                }
                OverlayTile {
                    objectName: "menu:close"
                    x: (menu.m.pad + menu.m.close.x) * overlay.u
                    y: (menu.m.pad + menu.m.close.y) * overlay.u
                    width: menu.m.tileW * overlay.u
                    height: menu.m.tileH * overlay.u
                    u: overlay.u
                    quietUntil: overlay.quietUntil
                    primary: true
                    icon: "cross"
                    label: "Close"
                    onPicked: overlay.close()
                }
            }
        }
    }

    // ---- quick New game: one upright card ----
    Loader {
        anchors.centerIn: parent
        anchors.horizontalCenterOffset: overlay.cardRoom.dx * overlay.u
        anchors.verticalCenterOffset: overlay.cardRoom.dy * overlay.u
        active: overlay.view === "newgame"
        sourceComponent: Component {
            Item {
                id: quick
                readonly property var players: app.rev >= 0 ? Overlay.seatPlayers(app.game) : []
                readonly property var m: Overlay.quickLayout(players.length, overlay.cardRoom.width)
                readonly property var buttons: [
                    { id: "start", label: "Start", icon: "close", primary: true },
                    { id: "setup", label: "Change setup", icon: "settings", primary: false },
                    { id: "cancel", label: "Cancel", icon: "cross", primary: false }
                ]
                width: m.width * overlay.u
                height: m.height * overlay.u

                TouchZone { objectName: "card"; anchors.fill: parent; holds: false }
                Rectangle {
                    anchors.fill: parent
                    radius: Overlay.CARD_RADIUS * overlay.u
                    color: app.pal.surface
                    border.width: 1
                    border.color: app.pal.hairline
                }
                Item { // the head line
                    x: quick.m.side * overlay.u
                    y: quick.m.headTop * overlay.u
                    width: quick.m.inner * overlay.u
                    height: quick.m.headH * overlay.u
                    Text {
                        id: quickTitle
                        anchors.verticalCenter: parent.verticalCenter
                        text: "New game"
                        color: app.pal.primaryText
                        font.pixelSize: Math.max(1, 20 * overlay.u)
                        font.bold: true
                    }
                    Text {
                        anchors { right: parent.right; baseline: quickTitle.baseline }
                        text: app.rev >= 0 ? "Starting life " + app.game.startingLife : ""
                        color: overlay.textColour
                        font.pixelSize: Math.max(1, 16 * overlay.u)
                        font.weight: Font.DemiBold
                    }
                }
                Repeater { // who plays again, in seat order
                    model: quick.players.length
                    Row {
                        readonly property var p: quick.players[index]
                        readonly property var at: quick.m.names[index]
                        x: at ? at.x * overlay.u : 0
                        y: at ? at.y * overlay.u : 0
                        height: quick.m.nameH * overlay.u
                        spacing: Overlay.END.tagGap * overlay.u
                        Rectangle {
                            id: quickDot
                            anchors.verticalCenter: parent.verticalCenter
                            width: (Overlay.END.dot + 2 * Overlay.END.ring) * overlay.u
                            height: width
                            radius: width / 2
                            color: p ? Palette.fillOf(p.colour) : "transparent"
                            border.width: Overlay.END.ring * overlay.u
                            border.color: p ? Palette.onDarkOf(p.colour) : "transparent"
                        }
                        Text {
                            anchors.verticalCenter: parent.verticalCenter
                            width: Math.min(implicitWidth, Math.max(1, quick.m.nameW * overlay.u - quickDot.width - parent.spacing))
                            elide: Text.ElideRight
                            text: p ? p.name : ""
                            color: app.pal.primaryText
                            font.pixelSize: Math.max(1, 16 * overlay.u)
                            font.weight: Font.DemiBold
                        }
                    }
                }
                Repeater {
                    model: quick.buttons.length
                    OverlayTile {
                        readonly property var b: quick.buttons[index]
                        objectName: "quick:" + b.id
                        x: (quick.m.side + index * (quick.m.buttonW + quick.m.buttonGap)) * overlay.u
                        y: quick.m.buttonsTop * overlay.u
                        width: quick.m.buttonW * overlay.u
                        height: quick.m.buttonH * overlay.u
                        u: overlay.u
                        quietUntil: overlay.quietUntil
                        primary: b.primary
                        icon: b.icon
                        iconSize: 24
                        label: b.label
                        onPicked: overlay.quickPick(b.id)
                    }
                }
            }
        }
    }

    // ---- End game: an area on every seat, and Cancel in the bar ----
    Loader {
        anchors.centerIn: parent
        active: overlay.view === "endgame"
        sourceComponent: Component {
            Item {
                id: end
                // the table's own places (TableView), turned as it is, so
                // every area lies on that player's panel
                width: overlay.tableW
                height: overlay.tableH
                rotation: -90 * overlay.turns
                readonly property var layout: Seating.tableLayoutCut(overlay.n, 0, width, height, overlay.u,
                                                                     overlay.gutter, overlay.gutter, overlay.cut)
                readonly property var players: app.rev >= 0 ? Overlay.seatPlayers(app.game) : []

                Repeater {
                    model: end.layout ? Math.min(end.players.length, end.layout.seats.length) : 0
                    TouchZone {
                        id: area
                        objectName: "end:" + index
                        holds: false
                        readonly property var cell: end.layout && index < end.layout.seats.length
                                                    ? end.layout.seats[index] : null
                        readonly property var p: index < end.players.length ? end.players[index] : null
                        readonly property string colour: p ? p.colour : "blue"
                        readonly property bool selected: overlay.endSelected === index
                        readonly property bool sideways: !!cell && (cell.rotation === 90 || cell.rotation === -90)
                        readonly property string cutoutEdge: cell ? Seating.cutoutEdge(cell.face, cell.atTop) : ""
                        readonly property color ink: selected ? Palette.inkOf(colour) : app.pal.primaryText
                        readonly property int icons: p ? (p.dead ? 1 : 0) + (p.likely ? 1 : 0) : 0
                        x: cell ? cell.x : 0
                        y: cell ? cell.y : 0
                        width: cell ? cell.width : 0
                        height: cell ? cell.height : 0
                        onTapped: overlay.endTap(area, index)

                        Rectangle { // selected: filled with the player's colour
                            anchors.fill: parent
                            radius: 10 * overlay.u
                            color: area.selected ? Palette.fillOf(area.colour) : overlay.dim
                            border.width: Math.max(1, (area.selected ? 4 : area.p && area.p.likely ? 3 : 1) * overlay.u)
                            border.color: Palette.onDarkOf(area.colour)
                        }
                        Rectangle {
                            anchors.fill: parent
                            radius: 10 * overlay.u
                            color: "#ffffff"
                            opacity: area.down ? 0.14 : 0
                        }
                        Item { // turned to the player, clear of the camera
                            id: facing
                            anchors.centerIn: parent
                            width: area.sideways ? area.height : area.width
                            height: area.sideways ? area.width : area.height
                            rotation: area.cell ? area.cell.rotation : 0

                            Item {
                                id: room
                                anchors {
                                    fill: parent
                                    leftMargin: area.cutoutEdge === "left" ? overlay.cut : 0
                                    rightMargin: area.cutoutEdge === "right" ? overlay.cut : 0
                                    bottomMargin: area.cutoutEdge === "bottom" ? overlay.cut : 0
                                }
                                readonly property real wide: overlay.u > 0 ? width / overlay.u : 0

                                Column {
                                    anchors.centerIn: parent
                                    spacing: Overlay.END.gap * overlay.u

                                    Text {
                                        anchors.horizontalCenter: parent.horizontalCenter
                                        width: Math.min(implicitWidth, Math.max(1, (room.wide - 2 * Overlay.END.pad) * overlay.u))
                                        height: Overlay.END.askLine * overlay.u
                                        verticalAlignment: Text.AlignVCenter
                                        elide: Text.ElideRight
                                        text: area.selected ? "Tap again to confirm" : "Who won?"
                                        color: area.selected ? area.ink : overlay.textColour
                                        font.pixelSize: Math.max(1, Overlay.END.ask * overlay.u)
                                        font.weight: area.selected ? Font.Bold : Font.DemiBold
                                    }
                                    Row {
                                        anchors.horizontalCenter: parent.horizontalCenter
                                        height: Overlay.END.nameLine * overlay.u
                                        spacing: Overlay.END.tagGap * overlay.u

                                        Rectangle {
                                            anchors.verticalCenter: parent.verticalCenter
                                            width: (Overlay.END.dot + 2 * Overlay.END.ring) * overlay.u
                                            height: width
                                            radius: width / 2
                                            color: area.selected ? area.ink : Palette.fillOf(area.colour)
                                            border.width: area.selected ? 0 : Overlay.END.ring * overlay.u
                                            border.color: Palette.onDarkOf(area.colour)
                                        }
                                        Text {
                                            anchors.verticalCenter: parent.verticalCenter
                                            width: Math.min(implicitWidth,
                                                            Math.max(1, Overlay.endNameRoom(room.wide, area.icons) * overlay.u))
                                            elide: Text.ElideRight
                                            text: area.p ? area.p.name : ""
                                            color: area.ink
                                            font.pixelSize: Math.max(1, Overlay.endNameFont(area.p ? area.p.name : "") * overlay.u)
                                            font.bold: true
                                        }
                                        Icon { // eliminated
                                            visible: !!area.p && area.p.dead
                                            anchors.verticalCenter: parent.verticalCenter
                                            name: "dead"
                                            ink: area.selected ? Palette.inkNameOf(area.colour) : "warn"
                                            size: Overlay.END.icon * overlay.u
                                        }
                                        Icon { // the last one alive: the likely winner
                                            visible: !!area.p && area.p.likely
                                            anchors.verticalCenter: parent.verticalCenter
                                            name: "monarch"
                                            ink: area.selected ? Palette.inkNameOf(area.colour) : "gold"
                                            size: Overlay.END.icon * overlay.u
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                TouchZone { // the one Cancel, in the middle of the bar, upright on the page
                    id: cancel
                    objectName: "end:cancel"
                    holds: false
                    readonly property var bar: end.layout ? end.layout.bar : null
                    readonly property real clear: bar && bar.atTop ? overlay.cut : 0
                    readonly property bool quarter: overlay.turns % 2 === 1
                    // its size as the reader sees it
                    readonly property var c: Overlay.endCancel(bar ? bar.direction : "row",
                        bar && overlay.u > 0 ? Math.min(bar.width, bar.height) / overlay.u : 52, quarter)
                    visible: bar !== null
                    width: (quarter ? c.height : c.width) * overlay.u
                    height: (quarter ? c.width : c.height) * overlay.u
                    x: bar ? bar.x + (bar.width - width) / 2 : 0
                    y: bar ? bar.y + clear + (bar.height - clear - height) / 2 : 0
                    onTapped: if (pressedAt >= overlay.quietUntil) overlay.close()

                    Rectangle { anchors.fill: parent; radius: 10 * overlay.u; color: overlay.accent }
                    Rectangle {
                        anchors.fill: parent
                        radius: 10 * overlay.u
                        color: "#ffffff"
                        opacity: cancel.down ? 0.25 : 0
                    }
                    Column {
                        anchors.centerIn: parent
                        rotation: Seating.uprightRotation(overlay.turns)
                        Icon {
                            anchors.horizontalCenter: parent.horizontalCenter
                            name: "cross"
                            ink: "ink"
                            size: 22 * overlay.u
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            height: 18 * overlay.u
                            verticalAlignment: Text.AlignVCenter
                            text: "Cancel"
                            color: overlay.accentInk
                            font.pixelSize: Math.max(1, cancel.c.font * overlay.u)
                            font.bold: true
                        }
                    }
                }
            }
        }
    }
}
