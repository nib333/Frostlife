import QtQuick 2.6
import "../js/table.js" as Table
import "../js/palette.js" as Palette
import "../js/press.js" as Press

/* A panel of the table layout. The seat itself is an unrotated cell;
 * the panel inside it is turned toward its player (faceRotation,
 * seating.js), its width and height swapped for side seats, so touches
 * follow the rotation with no coordinate maths. Closed, in the panel's
 * own frame, top to bottom:
 *   name line   dot, name and active statuses (+N); a tap opens the
 *               detail page
 *   life        anchored in the band between the name and the strip;
 *               − and + halves cover everything above the strip
 *   strip       the seat-map boxes (damage, own tax), then the counters
 *               (+N); a tap opens the panel
 * Open (the app root remembers which seats are), OpenPanel takes the
 * place of all three, until its tick closes it.
 * Sizes are layout units (u px each), as Table's geometry gives them.
 * The camera clearance (cut px on cutoutEdge) is taken out of the
 * content, never out of the touch areas. */
Item {
    id: seat

    property int playerIndex: 0
    property real faceRotation: 0           // 0, 90, 180 or -90
    property real u: 1
    property var colours: []                // every player's colour id
    property string cutoutEdge: ""          // "" | "bottom" | "left" | "right" (local)
    property real cut: 0

    signal detailRequested(int playerIndex)

    readonly property bool open: app.panelRev >= 0 && app.panelOf(playerIndex).open
    readonly property bool sideways: faceRotation === 90 || faceRotation === -90
    readonly property var pl: app.rev >= 0 && playerIndex < app.game.players.length
                              ? app.game.players[playerIndex] : null
    readonly property string colourId: colours[playerIndex] || "blue"
    readonly property color ink: Palette.inkOf(colourId)
    readonly property string inkName: Palette.inkNameOf(colourId)

    // the panel's content area in units, inside the camera clearance
    readonly property real cw: content.width / u
    readonly property real ch: content.height / u

    readonly property var boxes: app.rev >= 0 && pl ? Table.boxModel(app.game, playerIndex) : []
    readonly property int boxColumns: {
        var c = 1
        for (var i = 0; i < boxes.length; i++) c = Math.max(c, boxes[i].column + 1)
        return c
    }
    readonly property var strip: Table.stripMetrics(boxColumns, ch)
    readonly property var life: app.rev >= 0 && pl ? Table.lifeFit(cw, ch, pl.life, pl.dead)
                                                   : Table.lifeFit(cw, ch, 0, false)

    // ---- measuring (the system font; the fitting rules are table.js's) ----
    FontMetrics { id: nameFm; font.pixelSize: 16 * seat.u; font.weight: Font.DemiBold }
    FontMetrics { id: statusFm; font.pixelSize: 12 * seat.u; font.weight: Font.DemiBold }
    FontMetrics { id: moreFm; font.pixelSize: 14 * seat.u; font.weight: Font.DemiBold }
    FontMetrics { id: valueFm; font.pixelSize: 19 * seat.u; font.weight: Font.DemiBold }
    FontMetrics { id: customFm; font.pixelSize: 13 * seat.u; font.weight: Font.DemiBold }
    FontMetrics { id: digitFm; font.pixelSize: 100; font.bold: true }
    readonly property real digitEm: Math.max(digitFm.advanceWidth("0"), digitFm.advanceWidth("8")) / 100 + 0.005

    // statuses after the name: the skull first, then monarch, initiative,
    // blessing (icons) and switched-on custom statuses (text)
    readonly property var badges: {
        if (app.rev < 0 || !pl) return []
        var out = []
        if (pl.dead) out.push({ icon: "dead" })
        var st = Table.statusItems(pl)
        for (var i = 0; i < st.length; i++)
            out.push(st[i].type === "custom" ? { text: st[i].name } : { icon: st[i].type })
        return out
    }
    readonly property var nameFit: {
        var nameW = app.rev >= 0 && pl ? nameFm.advanceWidth(pl.name) / u : 0
        var widths = badges.map(function (b) {
            return b.icon ? 20 : Math.min(statusFm.advanceWidth(b.text) / u + 1, 90)
        })
        var room = cw - Table.NAME_SIDE * 2 - 10 - Table.STATUS_GAP * 2 - Math.min(nameW, Table.NAME_MIN)
        var f = Table.fitRow(widths, room, Table.STATUS_GAP, 18)
        var used = 10 + Table.STATUS_GAP
        for (var i = 0; i < f.shown; i++) used += widths[i] + Table.STATUS_GAP
        if (f.overflow) used += moreFm.advanceWidth("+" + f.overflow) / u + Table.STATUS_GAP
        return { shown: f.shown, overflow: f.overflow, widths: widths,
                 name: Math.max(0, Math.min(nameW + 1, cw - Table.NAME_SIDE * 2 - used)) }
    }

    readonly property var counters: app.rev >= 0 && pl ? Table.counterItems(pl) : []
    readonly property var counterFit: {
        var widths = counters.map(function (c) {
            var label = c.type === "counter" ? Table.COUNTER_ICON
                                             : Math.min(customFm.advanceWidth(c.name) / u + 1, 72)
            return label + 4 + valueFm.advanceWidth(String(c.value)) / u + 1
        })
        return Table.fitRow(widths, cw - strip.side * 2 - strip.boxesW - strip.gap,
                            Table.COUNTER_GAP, 30)
    }

    // ---- the life delta: changes within 1.5 s add up, then fade ----
    readonly property int lifeNow: app.rev >= 0 && pl ? pl.life : 0
    property int _lifeSeen: 0
    property int _lifeDelta: 0
    property bool _lifeLive: false
    onLifeNowChanged: {
        if (!_lifeLive) { _lifeSeen = lifeNow; return }
        var d = lifeNow - _lifeSeen
        _lifeSeen = lifeNow
        deltaFade.stop()
        _lifeDelta += d
        if (_lifeDelta === 0) { deltaLabel.opacity = 0; deltaTimer.stop() }
        else { deltaLabel.opacity = 1; deltaTimer.restart() }
    }
    Component.onCompleted: { _lifeSeen = lifeNow; _lifeLive = true }
    Timer { id: deltaTimer; interval: 1500; onTriggered: deltaFade.start() }
    NumberAnimation {
        id: deltaFade
        target: deltaLabel; property: "opacity"; to: 0; duration: 400
        onStopped: seat._lifeDelta = 0
    }

    Rectangle {
        id: panel
        width: seat.sideways ? seat.height : seat.width
        height: seat.sideways ? seat.width : seat.height
        anchors.centerIn: parent
        rotation: seat.faceRotation
        radius: 10 * seat.u
        color: Palette.fillOf(seat.colourId)
        border.width: Palette.edgeOf(seat.colourId) ? 1 : 0
        border.color: Palette.edgeOf(seat.colourId) || "transparent"
        clip: true

        Item { // everything drawn, clear of the camera
            id: content
            anchors {
                fill: parent
                leftMargin: seat.cutoutEdge === "left" ? seat.cut : 0
                rightMargin: seat.cutoutEdge === "right" ? seat.cut : 0
                bottomMargin: seat.cutoutEdge === "bottom" ? seat.cut : 0
            }
        }

        // ---- − and + halves: everything above the strip ----
        Repeater {
            model: 2
            TouchZone {
                id: zone
                objectName: index === 0 ? "lifeMinus" : "lifePlus"
                visible: !seat.open
                readonly property int sign: index === 0 ? -1 : 1
                x: index === 0 ? 0 : panel.width / 2
                width: panel.width / 2
                height: content.y + content.height - seat.strip.space * seat.u
                onTapped: app.act({ type: "life", player: seat.playerIndex, delta: sign * Press.TAP_DELTA })
                onHeld: app.act({ type: "life", player: seat.playerIndex, delta: sign * Press.HOLD_DELTA })

                Rectangle {
                    anchors.fill: parent
                    color: seat.ink
                    opacity: zone.down ? 0.08 : 0
                }
                Text {
                    text: zone.sign < 0 ? "−" : "+"
                    color: seat.ink
                    font.pixelSize: 30 * seat.u
                    anchors.verticalCenter: parent.verticalCenter
                    x: zone.sign < 0 ? content.x + 20 * seat.u - zone.x
                                     : content.x + content.width - 20 * seat.u - width - zone.x
                }
            }
        }

        // ---- life, anchored in its band ----
        Item {
            id: band
            visible: !seat.open
            x: content.x
            y: content.y + seat.life.top * seat.u
            width: content.width
            height: Math.max(0, seat.life.band * seat.u)

            Row {
                anchors.centerIn: parent
                spacing: seat.life.gap * seat.u
                Icon {
                    visible: seat.pl !== null && seat.pl.dead
                    anchors.verticalCenter: parent.verticalCenter
                    name: "dead"
                    ink: seat.inkName
                    size: seat.life.skull * seat.u
                }
                Text {
                    id: lifeLabel
                    text: seat.lifeNow
                    color: seat.ink
                    font.pixelSize: Math.max(1, seat.life.size * seat.u)
                    font.bold: true
                    font.letterSpacing: -2 * seat.u

                    Text { // the life delta, beside the number without moving it
                        id: deltaLabel
                        opacity: 0
                        visible: opacity > 0
                        anchors { left: parent.right; leftMargin: 8 * seat.u; baseline: parent.baseline }
                        text: seat._lifeDelta > 0 ? "+" + seat._lifeDelta : "−" + (-seat._lifeDelta)
                        color: seat.ink
                        font.pixelSize: seat.life.delta * seat.u
                        font.bold: true
                    }
                }
            }
        }

        // ---- the name line: a 44-unit target over the life halves ----
        TouchZone {
            id: nameZone
            objectName: "name"
            visible: !seat.open
            holds: false
            width: Math.max(88 * seat.u, nameRow.width)
            height: 44 * seat.u
            x: content.x + (content.width - width) / 2
            y: content.y
            onTapped: seat.detailRequested(seat.playerIndex)

            Rectangle {
                anchors.fill: parent
                radius: 8 * seat.u
                color: seat.ink
                opacity: nameZone.down ? 0.1 : 0
            }
            Row {
                id: nameRow
                anchors.centerIn: parent
                anchors.verticalCenterOffset: -seat.u
                spacing: Table.STATUS_GAP * seat.u

                Rectangle { // the player's dot: their colour, ringed in the ink
                    anchors.verticalCenter: parent.verticalCenter
                    width: 10 * seat.u
                    height: width
                    radius: width / 2
                    color: Palette.fillOf(seat.colourId)
                    border.width: 1.5 * seat.u
                    border.color: seat.ink
                }
                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    width: seat.nameFit.name * seat.u
                    text: seat.pl ? seat.pl.name : ""
                    color: seat.ink
                    elide: Text.ElideRight
                    font.pixelSize: 16 * seat.u
                    font.weight: Font.DemiBold
                }
                Repeater {
                    model: seat.badges.length
                    Item {
                        readonly property var badge: seat.badges[index]
                        visible: index < seat.nameFit.shown
                        anchors.verticalCenter: parent.verticalCenter
                        width: (seat.nameFit.widths[index] || 0) * seat.u
                        height: 20 * seat.u
                        Icon {
                            visible: !!(badge && badge.icon)
                            anchors.centerIn: parent
                            name: badge && badge.icon ? badge.icon : ""
                            ink: seat.inkName
                            size: 20 * seat.u
                        }
                        Text {
                            visible: !!(badge && badge.text)
                            anchors.fill: parent
                            verticalAlignment: Text.AlignVCenter
                            text: badge && badge.text ? badge.text : ""
                            color: seat.ink
                            elide: Text.ElideRight
                            font.pixelSize: 12 * seat.u
                            font.weight: Font.DemiBold
                        }
                    }
                }
                Text {
                    visible: seat.nameFit.overflow > 0
                    anchors.verticalCenter: parent.verticalCenter
                    text: "+" + seat.nameFit.overflow
                    color: seat.ink
                    font.pixelSize: 14 * seat.u
                    font.weight: Font.DemiBold
                }
            }
        }

        // ---- the strip: boxes, then counters ----
        TouchZone {
            id: stripZone
            objectName: "strip"
            visible: !seat.open
            holds: false
            x: content.x + seat.strip.side * seat.u
            width: content.width - 2 * seat.strip.side * seat.u
            height: seat.strip.height * seat.u
            y: content.y + content.height - (seat.strip.bottom + seat.strip.height) * seat.u
            onTapped: app.panelDo(seat.playerIndex, "open")

            Rectangle {
                anchors.fill: parent
                radius: 8 * seat.u
                color: seat.ink
                opacity: stripZone.down ? 0.1 : 0
            }
            Row {
                anchors.centerIn: parent
                spacing: seat.strip.gap * seat.u

                Item {
                    id: boxGrid
                    anchors.verticalCenter: parent.verticalCenter
                    width: seat.strip.boxesW * seat.u
                    height: seat.strip.boxesH * seat.u
                    Repeater {
                        model: seat.boxes.length
                        StripBox {
                            readonly property var b: seat.boxes[index]
                            box: b || null
                            colours: seat.colours
                            panelColour: seat.colourId
                            u: seat.u
                            cellW: seat.strip.cellW
                            rowH: seat.strip.rowH
                            digitEm: seat.digitEm
                            x: b ? b.column * (seat.strip.cellW + seat.strip.boxGap) * seat.u : 0
                            y: b && !b.tall ? b.row * (seat.strip.rowH + seat.strip.boxGap) * seat.u : 0
                            width: seat.strip.cellW * seat.u
                            height: (b && b.tall ? seat.strip.boxesH : seat.strip.rowH) * seat.u
                        }
                    }
                }
                Row {
                    visible: seat.counters.length > 0
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: Table.COUNTER_GAP * seat.u
                    Repeater {
                        model: seat.counters.length
                        Row {
                            readonly property var c: seat.counters[index]
                            visible: index < seat.counterFit.shown
                            spacing: 4 * seat.u
                            Icon {
                                visible: !!(c && c.type === "counter")
                                anchors.verticalCenter: parent.verticalCenter
                                name: c && c.type === "counter" ? c.key : ""
                                ink: seat.inkName
                                size: Table.COUNTER_ICON * seat.u
                            }
                            Text {
                                visible: !!(c && c.type === "custom")
                                anchors.verticalCenter: parent.verticalCenter
                                width: Math.min(implicitWidth, 72 * seat.u)
                                text: c && c.type === "custom" ? c.name : ""
                                color: seat.ink
                                elide: Text.ElideRight
                                font.pixelSize: 13 * seat.u
                                font.weight: Font.DemiBold
                            }
                            Text {
                                anchors.verticalCenter: parent.verticalCenter
                                text: c ? String(c.value) : ""
                                color: seat.ink
                                font.pixelSize: 19 * seat.u
                                font.weight: Font.DemiBold
                            }
                        }
                    }
                    Text {
                        visible: seat.counterFit.overflow > 0
                        anchors.verticalCenter: parent.verticalCenter
                        text: "+" + seat.counterFit.overflow
                        color: seat.ink
                        font.pixelSize: 14 * seat.u
                        font.weight: Font.DemiBold
                    }
                }
            }
        }
        // ---- open: everything above gives way to the open panel ----
        Loader {
            active: seat.open
            x: content.x
            y: content.y
            width: content.width
            height: content.height
            sourceComponent: Component {
                OpenPanel {
                    playerIndex: seat.playerIndex
                    u: seat.u
                    colours: seat.colours
                    colourId: seat.colourId
                    columns: seat.boxColumns
                    digitEm: seat.digitEm
                    onDetailRequested: seat.detailRequested(seat.playerIndex)
                }
            }
        }
    }
}
