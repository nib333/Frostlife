import QtQuick 2.6
import "../js/table.js" as Table
import "../js/palette.js" as Palette

/* An open panel of the table layout: what a tap on a closed panel's
 * strip shows in its place, turned and scaled with the panel. One of
 * three views (the seat's memory on the app root says which):
 *   counters  a head (life, the colour button, the +1/−1 switch, the
 *             tick that closes) over the damage and tax boxes and the
 *             counter and status tiles. A panel too narrow for all of
 *             them at 44 units shows the boxes or the tiles, with a
 *             tile to turn the page.
 *   custom    the same head (its tick goes back) over the player's own
 *             counters and statuses, Speed and Ring to add with one
 *             tap, and "Own name", which opens the detail page
 *   look      the colour picker, and "Edit name" for the detail page
 * Every control is a TouchZone: a tap is 1, a hold repeats, with the
 * sign of the switch; statuses and navigation act once, on release.
 * The item fills the panel's content area; sizes inside are layout
 * units (u px each), as Table's open-panel functions give them. */
Item {
    id: open

    property int playerIndex: 0
    property real u: 1
    property var colours: []                // every player's colour id
    property string colourId: "blue"        // this panel's
    property int columns: 2                 // columns of boxes (the seat map's)
    property real digitEm: 0.575

    signal detailRequested()

    readonly property color ink: Palette.inkOf(colourId)
    readonly property color fill: Palette.fillOf(colourId)
    readonly property color shade: Palette.tileOf(colourId)
    readonly property string inkName: Palette.inkNameOf(colourId)
    readonly property var pl: app.rev >= 0 && playerIndex < app.game.players.length
                              ? app.game.players[playerIndex] : null

    // ---- what the seat remembers ----
    readonly property string view: app.panelRev >= 0 ? app.panelOf(playerIndex).view : "counters"
    readonly property int sign: app.panelRev >= 0 ? app.panelOf(playerIndex).sign : 1
    readonly property int page: app.panelRev >= 0 ? app.panelOf(playerIndex).page : 0
    readonly property string sheetKept: app.panelRev >= 0 ? app.panelOf(playerIndex).sheet : "damage"
    readonly property real quietUntil: app.panelRev >= 0 ? app.panelOf(playerIndex).quietUntil : 0

    // ---- where everything goes ----
    readonly property var m: Table.openLayout(u > 0 ? width / u : 0, u > 0 ? height / u : 0, columns)
    readonly property string sheet: m.paged ? sheetKept : "both"
    readonly property var grid: Table.tileGrid(m, sheet)
    readonly property var boxes: app.rev >= 0 && app.panelRev >= 0 && pl
                                 ? Table.openBoxes(app.game, playerIndex, app.panelOf(playerIndex)) : []
    readonly property var tiles: app.rev >= 0 && pl ? Table.openTiles(pl, sheet) : []
    readonly property var items: app.rev >= 0 && pl ? Table.customItems(pl) : []
    readonly property var custom: Table.customLayout(m, items.length, page)
    readonly property var look: Table.lookLayout(m)

    FontMetrics { id: nameFm; font.pixelSize: Math.max(1, 14 * open.u); font.weight: Font.DemiBold }
    readonly property var nameLabels: app.rev >= 0 && pl ? Table.boxLabels(pl.name) : [""]
    readonly property var head: {
        var widths = nameLabels.map(function (t) { return nameFm.advanceWidth(t) / Math.max(open.u, 0.01) + 1 })
        return app.rev >= 0 && pl ? Table.headFit(m, String(pl.life), pl.dead, widths, digitEm)
                                  : Table.headFit(m, "0", false, widths, digitEm)
    }

    // ---- presses ----
    // A view that has just replaced another, or a tile that has just
    // moved, ignores the press that was already on its way (the second
    // tap of a double tap).
    function live(zone) { return zone.pressedAt >= quietUntil }
    function press(zone, control, hold) {
        if (live(zone)) app.panelControl(playerIndex, control, hold)
    }
    function go(zone, what, arg) {
        if (live(zone)) app.panelDo(playerIndex, what, arg)
    }
    function detail(zone) {
        if (live(zone)) open.detailRequested()
    }
    // adds a ready-made counter and turns to the page it is on
    function add(zone, index) {
        if (!live(zone)) return
        var cells = custom.cells
        if (!app.panelControl(playerIndex, { kind: "add-counter", index: index }, false)) return
        var now = app.game.players[playerIndex]
        app.panelDo(playerIndex, "reveal",
                    Table.revealPage(now.customCounters.length - 1, Table.customItems(now).length, cells))
    }

    // ---- head: life, colour button, switch, tick ----
    Item {
        id: headRow
        visible: open.view !== "look"
        x: open.m.pad * open.u
        y: open.m.padY * open.u
        width: open.m.inner * open.u
        height: Table.OPEN_HEAD * open.u

        Row {
            x: 2 * open.u
            height: parent.height
            spacing: open.head.whoGap * open.u

            Text {
                anchors.verticalCenter: parent.verticalCenter
                text: app.rev >= 0 && open.pl ? String(open.pl.life) : ""
                color: open.ink
                font.pixelSize: Math.max(1, open.head.font * open.u)
                font.bold: true
            }
            Icon {
                visible: open.head.skull > 0
                anchors.verticalCenter: parent.verticalCenter
                name: "dead"
                ink: open.inkName
                size: open.head.skull * open.u
            }
            TouchZone { // dot, name and arrow on a raised button: the colour picker
                id: lookZone
                objectName: "look"
                holds: false
                anchors.verticalCenter: parent.verticalCenter
                width: open.head.lookW * open.u
                height: 44 * open.u
                onTapped: open.go(lookZone, "look")

                Rectangle { anchors.fill: parent; radius: 8 * open.u; color: open.shade }
                Rectangle {
                    anchors.fill: parent
                    radius: 8 * open.u
                    color: open.ink
                    opacity: lookZone.down ? 0.22 : 0
                }
                Row {
                    anchors.centerIn: parent
                    spacing: 5 * open.u
                    Rectangle {
                        anchors.verticalCenter: parent.verticalCenter
                        width: 10 * open.u
                        height: width
                        radius: width / 2
                        color: open.fill
                        border.width: 1.5 * open.u
                        border.color: open.ink
                    }
                    Text {
                        visible: open.head.name >= 0
                        anchors.verticalCenter: parent.verticalCenter
                        width: open.head.nameW * open.u
                        text: open.head.name >= 0 ? open.nameLabels[open.head.name] : ""
                        color: open.ink
                        elide: Text.ElideRight
                        font.pixelSize: Math.max(1, 14 * open.u)
                        font.weight: Font.DemiBold
                    }
                    Icon {
                        anchors.verticalCenter: parent.verticalCenter
                        name: "down"
                        ink: open.inkName
                        size: 12 * open.u
                    }
                }
            }
        }

        TouchZone { // +1 | −1: what a tap on a box or a counter does
            id: switchZone
            objectName: "switch"
            holds: false
            x: headRow.width - (44 + open.head.gap + open.head.switchW) * open.u
            width: open.head.switchW * open.u
            height: 44 * open.u
            onTapped: open.go(switchZone, "switch")

            Rectangle {
                anchors.fill: parent
                radius: height / 2
                color: open.shade
                border.width: 1.5 * open.u
                border.color: open.ink
            }
            Repeater {
                model: 2
                Rectangle {
                    readonly property bool active: (index === 0) === (open.sign > 0)
                    x: 3 * open.u + index * width
                    y: 3 * open.u
                    width: (switchZone.width - 6 * open.u) / 2
                    height: switchZone.height - 6 * open.u
                    radius: height / 2
                    color: active ? open.ink : "transparent"
                    Text {
                        anchors.centerIn: parent
                        text: index === 0 ? "+1" : "−1"
                        color: parent.active ? open.fill : open.ink
                        font.pixelSize: Math.max(1, 16 * open.u)
                        font.bold: true
                    }
                }
            }
            Rectangle {
                anchors.fill: parent
                radius: height / 2
                color: open.ink
                opacity: switchZone.down ? 0.22 : 0
            }
        }

        TouchZone { // the tick: close, or back from the custom view
            id: tickZone
            objectName: "tick"
            holds: false
            x: headRow.width - width
            width: 44 * open.u
            height: 44 * open.u
            onTapped: open.go(tickZone, open.view === "counters" ? "close" : "back")

            Rectangle {
                anchors.fill: parent
                radius: width / 2
                color: open.ink
                opacity: tickZone.down ? 0.7 : 1
            }
            Icon { anchors.centerIn: parent; name: "close"; ink: "on-" + open.colourId; size: 22 * open.u }
        }
    }

    // ---- counters: boxes and tiles ----
    Item {
        id: body
        visible: open.view === "counters"
        x: open.m.pad * open.u
        y: open.m.bodyTop * open.u
        width: open.m.inner * open.u
        height: open.m.bodyH * open.u

        Repeater {
            model: open.view === "counters" && open.grid.boxes ? open.boxes.length : 0
            OpenBox {
                readonly property var b: open.boxes[index]
                box: b || null
                host: open
                colours: open.colours
                panelColour: open.colourId
                u: open.u
                labelSize: open.m.label
                tight: open.m.tight
                digitEm: open.digitEm
                x: b ? b.column * (open.m.box + open.m.gap) * open.u : 0
                y: b && !b.tall ? b.row * (open.m.rowH + open.m.gap) * open.u : 0
                width: open.m.box * open.u
                height: (b && b.tall ? open.m.bodyH : open.m.rowH) * open.u
            }
        }
        Repeater {
            model: open.view === "counters" ? open.tiles.length : 0
            PanelTile {
                id: tile
                readonly property var t: open.tiles[index]
                objectName: !t ? "" : t.kind === "nav" ? t.what + (t.arg ? ":" + t.arg : "")
                                                       : t.kind + ":" + t.key
                x: (open.grid.x + (index % open.grid.cols) * (open.grid.tileW + open.m.gap)) * open.u
                y: Math.floor(index / open.grid.cols) * (open.m.rowH + open.m.gap) * open.u
                width: open.grid.tileW * open.u
                height: open.m.rowH * open.u
                u: open.u
                colourId: open.colourId
                holds: !!t && t.kind === "counter"
                look: t && t.on ? "on" : "tile"
                icon: t ? t.icon : ""
                number: t && t.value ? String(t.value) : ""
                numberFont: t ? Table.numberFont(String(t.value), open.m.tile - 24, 18, open.digitEm) : 18
                label: t ? t.label : ""
                labelFont: open.m.label
                tight: open.m.tight
                function act(hold) {
                    if (!t) return
                    if (t.kind === "nav") open.go(tile, t.what, t.arg)
                    else open.press(tile, { kind: t.kind, key: t.key }, hold)
                }
                onTapped: act(false)
                onHeld: act(true)
            }
        }
    }

    // ---- custom: the player's own counters and statuses ----
    Item {
        visible: open.view === "custom"
        x: body.x
        y: body.y
        width: body.width
        height: body.height

        Repeater {
            model: open.view === "custom" ? open.custom.end - open.custom.start : 0
            PanelTile {
                id: own
                readonly property var it: open.items[open.custom.start + index]
                readonly property string kind: it ? it.kind : ""
                objectName: !it ? "" : kind === "own" ? "own"
                          : (kind === "counter" || kind === "status" ? "custom-" : "") + kind + ":" + it.index
                x: (index % open.custom.cols) * (open.custom.tileW + open.custom.gap) * open.u
                y: Math.floor(index / open.custom.cols) * (open.custom.tileH + open.custom.gap) * open.u
                width: open.custom.tileW * open.u
                height: open.custom.tileH * open.u
                clip: true
                u: open.u
                colourId: open.colourId
                holds: kind === "counter"
                look: kind === "counter" ? (it.value > 0 ? "on" : "tile")
                    : kind === "status" ? (it.on ? "on" : "tile")
                    : kind === "own" ? "outline" : "dashed"
                icon: kind === "counter" ? "" : kind === "status" ? (it.on ? "status-on" : "status-off")
                    : kind === "own" ? "edit" : "custom"
                number: kind === "counter" ? String(it.value) : ""
                numberFont: kind === "counter"
                            ? Table.numberFont(String(it.value), open.custom.tileW - 6, 20, open.digitEm) : 20
                label: it ? it.name : ""
                labelFont: open.m.label
                labelLine: 13
                twoLines: true
                tight: open.m.tight
                function act(hold) {
                    if (kind === "counter") open.press(own, { kind: "custom-counter", index: it.index }, hold)
                    else if (kind === "status") open.press(own, { kind: "custom-status", index: it.index }, false)
                    else if (kind === "add-counter") open.add(own, it.index)
                    else if (kind === "own") open.detail(own)
                }
                onTapped: act(false)
                onHeld: act(true)
            }
        }
        PanelTile { // more than one page: the last cell turns it
            id: more
            objectName: "more"
            visible: open.view === "custom" && open.custom.pages > 1
            x: (open.custom.cols - 1) * (open.custom.tileW + open.custom.gap) * open.u
            y: (open.custom.rows - 1) * (open.custom.tileH + open.custom.gap) * open.u
            width: open.custom.tileW * open.u
            height: open.custom.tileH * open.u
            u: open.u
            colourId: open.colourId
            holds: false
            look: "outline"
            icon: "next"
            label: (open.custom.page + 1) + " of " + open.custom.pages
            labelFont: open.m.label
            tight: open.m.tight
            onTapped: open.go(more, "more")
        }
    }

    // ---- look: the colour picker ----
    Item {
        visible: open.view === "look"
        x: open.m.pad * open.u
        y: open.m.padY * open.u
        width: open.m.inner * open.u
        height: (open.m.height - open.m.padY * 2) * open.u

        Text {
            visible: open.look.titled
            x: 2 * open.u
            height: Table.LOOK_TITLE * open.u
            verticalAlignment: Text.AlignVCenter
            text: "Colour"
            color: open.ink
            font.pixelSize: Math.max(1, 12 * open.u)
            font.weight: Font.DemiBold
        }
        Repeater {
            model: open.view === "look" ? open.look.cells.length : 0
            Item {
                id: cell
                readonly property var c: open.look.cells[index]
                readonly property string kind: c ? c.kind : ""
                readonly property string colour: kind === "colour" ? c.id : "blue"
                readonly property int owner: kind === "colour" ? open.colours.indexOf(c.id) : -1
                readonly property bool mine: owner === open.playerIndex
                readonly property bool taken: owner >= 0 && !mine
                readonly property string ownerName: app.rev >= 0 && taken && owner < app.game.players.length
                    ? Table.boxLabels(app.game.players[owner].name).pop() : ""
                x: (index % open.look.cols) * (open.look.cellW + open.m.gap) * open.u
                y: (open.look.top + Math.floor(index / open.look.cols) * (open.look.cellH + open.m.rowGap)) * open.u
                width: open.look.cellW * open.u
                height: open.look.cellH * open.u

                // a swatch is the colour as the panel will be; the outline in
                // the panel's ink shows it, also when it is the panel's own
                TouchZone {
                    id: swatch
                    objectName: "colour:" + cell.colour
                    visible: cell.kind === "colour" && !cell.taken
                    holds: false
                    anchors.fill: parent
                    onTapped: open.press(swatch, { kind: "colour", id: cell.colour }, false)

                    Rectangle {
                        anchors.fill: parent
                        radius: 8 * open.u
                        color: Palette.fillOf(cell.colour)
                        // the chosen colour: a double frame, in its ink and the other
                        border.width: (cell.mine ? 4 : 2) * open.u
                        border.color: cell.mine ? Palette.inkOf(cell.colour) : open.ink
                    }
                    Rectangle {
                        visible: cell.mine
                        anchors { fill: parent; margins: 4 * open.u }
                        radius: 4 * open.u
                        color: "transparent"
                        border.width: 2 * open.u
                        border.color: Palette.antiOf(cell.colour)
                    }
                    Icon { // and a heavy tick
                        visible: cell.mine
                        anchors.centerIn: parent
                        name: "check"
                        ink: Palette.inkNameOf(cell.colour)
                        size: Math.min(30, open.look.cellH - 14, open.look.cellW - 14) * open.u
                    }
                    Rectangle {
                        anchors.fill: parent
                        radius: 8 * open.u
                        color: Palette.inkOf(cell.colour)
                        opacity: swatch.down ? 0.22 : 0
                    }
                }
                // another player's colour: whose, and not a control
                Rectangle {
                    visible: cell.taken
                    anchors.fill: parent
                    radius: 8 * open.u
                    color: "transparent"
                    border.width: 1.5 * open.u
                    border.color: open.ink
                    Column {
                        anchors.centerIn: parent
                        spacing: open.u
                        Rectangle {
                            anchors.horizontalCenter: parent.horizontalCenter
                            width: 10 * open.u
                            height: width
                            radius: width / 2
                            color: Palette.fillOf(cell.colour)
                            border.width: 1.5 * open.u
                            border.color: open.ink
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            height: 14 * open.u
                            verticalAlignment: Text.AlignVCenter
                            text: "Taken"
                            color: open.ink
                            font.pixelSize: Math.max(1, 11 * open.u)
                            font.weight: Font.DemiBold
                        }
                        Text {
                            anchors.horizontalCenter: parent.horizontalCenter
                            width: Math.min(implicitWidth, cell.width - 4 * open.u)
                            height: 14 * open.u
                            verticalAlignment: Text.AlignVCenter
                            elide: Text.ElideRight
                            text: cell.ownerName
                            color: open.ink
                            font.pixelSize: Math.max(1, 11 * open.u)
                            font.weight: Font.DemiBold
                        }
                    }
                }
                TouchZone { // the tick, where it always is: back to the counters
                    id: backZone
                    objectName: "back"
                    visible: cell.kind === "back"
                    holds: false
                    anchors.centerIn: parent
                    width: 44 * open.u
                    height: 44 * open.u
                    onTapped: open.go(backZone, "back")
                    Rectangle {
                        anchors.fill: parent
                        radius: width / 2
                        color: open.ink
                        opacity: backZone.down ? 0.7 : 1
                    }
                    Icon { anchors.centerIn: parent; name: "close"; ink: "on-" + open.colourId; size: 22 * open.u }
                }
                PanelTile {
                    id: edit
                    objectName: "edit"
                    visible: cell.kind === "edit"
                    anchors.fill: parent
                    u: open.u
                    colourId: open.colourId
                    holds: false
                    icon: "edit"
                    iconSize: 18
                    topHeight: 18
                    spacing: 1
                    label: "Edit name"
                    labelFont: 11
                    labelLine: 12
                    twoLines: true
                    onTapped: open.detail(edit)
                }
            }
        }
    }
}
