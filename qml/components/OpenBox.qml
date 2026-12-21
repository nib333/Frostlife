import QtQuick 2.6
import "../js/table.js" as Table
import "../js/palette.js" as Palette

/* One box of an open panel: the damage this panel's player has taken
 * from one seat's commander, or, in their own seat, their commander
 * tax. Each half (two for partners) is a control: a tap is 1, a hold
 * repeats (5 for damage, 1 for tax), with the sign of the panel's
 * switch. Under the number, whose commander it is. The fills, outlines
 * and warning marks are the strip's (StripBox), larger; here the
 * number always shows (Table.openPart decides where the mark goes). */
Item {
    id: obox

    property var box: null              // Table.openBoxes entry, bound through app.rev
    property var host: null             // the OpenPanel: press(zone, control, hold)
    property var colours: []            // every player's colour id
    property string panelColour: "blue"
    property real u: 1                  // px per layout unit
    property real labelSize: 11         // units
    property bool tight: false
    property real digitEm: 0.575

    readonly property string seatColour: box ? (colours[box.seat] || "blue") : "blue"
    readonly property int parts: box ? box.parts.length : 0
    readonly property bool split: parts > 1
    readonly property bool empty: {
        if (!box) return true
        for (var i = 0; i < box.parts.length; i++) if (box.parts[i].value) return false
        return true
    }
    readonly property real o: (empty ? 1 : 2) * u      // the outline's width
    readonly property real r: 9 * u
    readonly property color panelInk: Palette.inkOf(panelColour)
    readonly property color panelFill: Palette.fillOf(panelColour)
    readonly property color seatInk: Palette.inkOf(seatColour)
    readonly property color seatAnti: Palette.antiOf(seatColour)
    readonly property string sourceName: app.rev >= 0 && box && box.seat < app.game.players.length
                                         ? app.game.players[box.seat].name : ""

    FontMetrics {
        id: labelFm
        font.pixelSize: Math.max(1, obox.labelSize * obox.u)
        font.weight: Font.DemiBold
        font.letterSpacing: obox.tight ? -0.5 * obox.u : 0
    }

    function partOf(i) { return box && i < box.parts.length ? box.parts[i] : null }
    function sideOf(i) { return parts === 1 ? "only" : i === 0 ? "first" : "last" }

    // the player's own box (tax) sits on the panel's tile shade
    RoundedPart {
        anchors.fill: parent
        visible: obox.box !== null && obox.box.self
        radius: obox.r
        color: Palette.tileOf(obox.panelColour)
    }

    Repeater {
        model: obox.parts
        TouchZone {
            id: half
            objectName: obox.box ? (obox.box.self ? "tax:" + index : "damage:" + obox.box.seat + ":" + index) : ""
            x: index * obox.width / Math.max(1, obox.parts)
            width: obox.width / Math.max(1, obox.parts)
            height: obox.height

            readonly property var part: obox.partOf(index)
            readonly property string level: part ? part.level : "none"
            readonly property var show: part ? Table.openPart(obox.box, part, obox.width / obox.u, obox.digitEm,
                                                              obox.height / obox.u) : null
            readonly property string mode: show ? show.mode : "plain"
            readonly property bool filled: level === "hit" || level === "warn" || level === "lethal"
            readonly property bool marked: level === "warn" || level === "lethal"
            readonly property bool tax: level === "tax"
            // a half too narrow for the mark above the number: number and
            // name sit low, clear of the corner badge
            readonly property bool low: mode === "badge" && obox.split
            readonly property color paint: filled ? obox.seatInk : tax ? obox.panelFill : obox.panelInk
            readonly property string paintName: filled ? Palette.inkNameOf(obox.seatColour)
                                                       : Palette.inkNameOf(obox.panelColour)
            // a marked half's frame: the thick outline, then a line of the other ink
            readonly property real ring: (low ? 1 : 1.5) * obox.u
            readonly property real edge: (show ? show.frame : 0) * obox.u - ring
            readonly property var labels: part ? Table.openLabels(obox.box, part, obox.sourceName) : [""]
            // the name stays inside the frame, as mark and number do
            readonly property real labelPad: marked ? edge + ring + obox.u
                                                    : (obox.tight ? 0 : obox.split ? 1 : 2) * obox.u
            readonly property string label: {
                var widths = labels.map(function (t) { return labelFm.advanceWidth(t) + 1 })
                return labels[Table.firstFit(widths, width - 2 * labelPad)]
            }

            function control() {
                return obox.box.self ? { kind: "tax", slot: index }
                                     : { kind: "damage", seat: obox.box.seat, slot: index }
            }
            onTapped: if (obox.host && obox.box) obox.host.press(half, control(), false)
            onHeld: if (obox.host && obox.box) obox.host.press(half, control(), true)

            RoundedPart {
                anchors.fill: parent
                visible: half.filled || half.tax
                side: obox.sideOf(index)
                radius: obox.r
                color: half.filled ? Palette.fillOf(obox.seatColour) : obox.panelInk
                // filled with the panel's ink: pressing lets its colour through
                opacity: half.tax && half.down ? 0.7 : 1
            }
            // 16+: a thick outline in the half's ink, a line of the other ink inside
            Rectangle {
                anchors.fill: parent
                visible: half.marked
                color: "transparent"
                radius: obox.r
                border.width: half.edge
                border.color: obox.seatInk
            }
            Rectangle {
                anchors { fill: parent; margins: half.edge }
                visible: half.marked
                color: "transparent"
                radius: Math.max(0, obox.r - half.edge)
                border.width: half.ring
                border.color: obox.seatAnti
            }
            RoundedPart { // pressed: a veil of the ink
                anchors.fill: parent
                side: obox.sideOf(index)
                radius: obox.r
                color: half.filled ? obox.seatInk : obox.panelInk
                opacity: half.down && !half.tax ? 0.22 : 0
            }

            Column {
                spacing: (half.show ? half.show.gap : 3) * obox.u
                anchors {
                    horizontalCenter: parent.horizontalCenter
                    verticalCenter: half.low ? undefined : parent.verticalCenter
                    bottom: half.low ? parent.bottom : undefined
                    bottomMargin: 5 * obox.u
                }
                Column {
                    anchors.horizontalCenter: parent.horizontalCenter
                    Item { // the mark above the number
                        visible: half.mode === "stacked"
                        anchors.horizontalCenter: parent.horizontalCenter
                        width: 14 * obox.u
                        height: (half.show ? half.show.mark : 14) * obox.u
                        Text {
                            visible: half.level === "warn"
                            anchors.centerIn: parent
                            text: "!"
                            color: half.paint
                            style: Text.Outline
                            styleColor: obox.seatAnti
                            font.pixelSize: Math.max(1, parent.height)
                            font.bold: true
                        }
                        Icon {
                            visible: half.level === "lethal"
                            anchors.centerIn: parent
                            name: "dead"
                            ink: half.paintName
                            size: parent.height
                        }
                    }
                    Row {
                        anchors.horizontalCenter: parent.horizontalCenter
                        height: (half.show ? half.show.numberH : 24) * obox.u
                        spacing: 2 * obox.u
                        Icon { // 21+: the skull, then the number
                            visible: half.mode === "beside" && half.level === "lethal"
                            anchors.verticalCenter: parent.verticalCenter
                            name: "dead"
                            ink: half.paintName
                            size: (half.show ? half.show.skull : 16) * obox.u
                        }
                        Text {
                            anchors.verticalCenter: parent.verticalCenter
                            text: half.show ? half.show.text : ""
                            color: half.paint
                            font.pixelSize: Math.max(1, (half.show ? half.show.font : 1) * obox.u)
                            font.bold: true
                        }
                        Text { // 16-20: the number, then "!"
                            visible: half.mode === "beside" && half.level === "warn"
                            anchors.verticalCenter: parent.verticalCenter
                            text: "!"
                            color: half.paint
                            style: Text.Outline
                            styleColor: obox.seatAnti
                            font.pixelSize: (half.show && half.show.snug ? 16 : 18) * obox.u
                            font.bold: true
                        }
                    }
                }
                Text { // whose commander
                    anchors.horizontalCenter: parent.horizontalCenter
                    width: Math.max(0, Math.min(implicitWidth, half.width - 2 * half.labelPad))
                    height: (half.show ? half.show.labelH : 14) * obox.u
                    verticalAlignment: Text.AlignVCenter
                    clip: true
                    text: half.label
                    color: half.paint
                    font.pixelSize: Math.max(1, obox.labelSize * obox.u)
                    font.weight: Font.DemiBold
                    font.letterSpacing: obox.tight ? -0.5 * obox.u : 0
                }
            }
        }
    }

    // the line between partner halves (on two tax halves, in the panel colour)
    Rectangle {
        visible: obox.split
        x: obox.width / 2
        width: obox.u
        height: obox.height
        color: obox.split && obox.box.parts[0].level === "tax" && obox.box.parts[1].level === "tax"
               ? obox.panelFill : obox.panelInk
    }
    // the outline, over the halves, in the panel's ink
    Rectangle {
        anchors.fill: parent
        color: "transparent"
        radius: obox.r
        border.width: obox.o
        border.color: obox.panelInk
    }
    // the mark as a badge on the corner of a half too small for it:
    // a chip in the half's ink, rounded where the box is
    Repeater {
        model: obox.parts
        Item {
            id: chip
            readonly property var part: obox.partOf(index)
            readonly property var show: part ? Table.openPart(obox.box, part, obox.width / obox.u, obox.digitEm,
                                                              obox.height / obox.u) : null
            readonly property bool first: obox.sideOf(index) === "first"
            visible: show !== null && show.mode === "badge" && show.marked
            width: Math.max(side, mark.implicitWidth + 4 * obox.u)
            height: side
            readonly property real side: (show ? show.badge : 16) * obox.u
            x: first ? 0 : (index + 1) * obox.width / Math.max(1, obox.parts) - width
            y: 0
            Rectangle { anchors.fill: parent; radius: Math.min(obox.r, chip.side / 2); color: obox.seatInk }
            Rectangle { // squares off all but the box's own corner
                y: chip.height / 2
                width: chip.width
                height: chip.height / 2
                color: obox.seatInk
            }
            Rectangle {
                x: chip.first ? chip.width / 2 : 0
                width: chip.width / 2
                height: chip.height
                color: obox.seatInk
            }
            Text {
                id: mark
                visible: chip.part !== null && chip.part.level === "warn"
                anchors.centerIn: parent
                text: "!"
                color: obox.seatAnti
                font.pixelSize: (obox.split ? 11 : 13) * obox.u
                font.bold: true
            }
            Icon {
                visible: chip.part !== null && chip.part.level === "lethal"
                anchors.centerIn: parent
                name: "dead"
                ink: Palette.antiNameOf(obox.seatColour)
                size: 12 * obox.u
            }
        }
    }
}
