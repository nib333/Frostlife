import QtQuick 2.6
import "../js/table.js" as Table
import "../js/palette.js" as Palette

/* One box of a closed panel's strip: the damage this panel's player has
 * taken from one seat's commander (two halves for partners), or, in
 * the player's own seat, their commander tax (+2 per cast). Filled
 * halves are the source player's colour; every box is outlined in the
 * panel's ink, thinner when empty. 16-20 gets a thick outline and a
 * "!", 21+ a skull (Table.stripPart decides where they go). */
Item {
    id: sbox

    property var box: null              // Table.boxModel entry, bound through app.rev
    property var colours: []            // every player's colour id
    property string panelColour: "blue"
    property real u: 1                  // px per layout unit
    property real cellW: 54             // units (Table.stripMetrics)
    property real rowH: 24
    property real digitEm: 0.575        // a bold digit's width in font sizes (measured)

    readonly property string seatColour: box ? (colours[box.seat] || "blue") : "blue"
    readonly property int parts: box ? box.parts.length : 0
    readonly property bool empty: {
        if (!box) return true
        for (var i = 0; i < box.parts.length; i++) if (box.parts[i].value) return false
        return true
    }
    readonly property real o: (empty ? 1 : 2) * u      // the outline's width
    readonly property real r: 6 * u
    readonly property color panelInk: Palette.inkOf(panelColour)
    readonly property color panelFill: Palette.fillOf(panelColour)
    readonly property color seatInk: Palette.inkOf(seatColour)
    readonly property color seatAnti: Palette.antiOf(seatColour)

    function levelOf(i) { return box && i < box.parts.length ? box.parts[i].level : "none" }
    function showOf(i) {
        return box && i < box.parts.length
            ? Table.stripPart(box, box.parts[i], cellW, rowH, digitEm) : null
    }
    function sideOf(i) { return parts === 1 ? "only" : i === 0 ? "first" : "last" }

    // the player's own box (tax) sits on the panel's tile shade
    RoundedPart {
        anchors.fill: parent
        visible: sbox.box !== null && sbox.box.self
        radius: sbox.r
        color: Palette.tileOf(sbox.panelColour)
    }

    Row {
        anchors.fill: parent
        Repeater {
            model: sbox.parts
            Item {
                id: half
                width: sbox.width / Math.max(1, sbox.parts)
                height: sbox.height
                readonly property string level: sbox.levelOf(index)
                readonly property var show: sbox.showOf(index)
                readonly property string mode: show ? show.mode : "empty"
                readonly property bool filled: level === "hit" || level === "warn" || level === "lethal"
                readonly property bool marked: level === "warn" || level === "lethal"
                readonly property color textColour: filled ? sbox.seatInk
                                                  : level === "tax" ? sbox.panelFill : sbox.panelInk

                RoundedPart {
                    anchors.fill: parent
                    visible: half.filled || half.level === "tax"
                    side: sbox.sideOf(index)
                    radius: sbox.r
                    color: half.filled ? Palette.fillOf(sbox.seatColour) : sbox.panelInk
                }
                // 16+: a thick outline in the half's ink, a thin line of the other ink inside
                Rectangle {
                    anchors.fill: parent
                    visible: half.marked
                    color: "transparent"
                    radius: sbox.r
                    border.width: sbox.o + 2 * sbox.u
                    border.color: sbox.seatInk
                }
                Rectangle {
                    anchors { fill: parent; margins: sbox.o + 2 * sbox.u }
                    visible: half.marked
                    color: "transparent"
                    radius: Math.max(0, sbox.r - sbox.o - 2 * sbox.u)
                    border.width: sbox.u
                    border.color: sbox.seatAnti
                }

                // an empty half of someone else's box: a dot in their colour says whose
                Rectangle {
                    visible: half.mode === "empty" && half.show !== null && half.show.dot
                    width: 8 * sbox.u
                    height: width
                    radius: width / 2
                    anchors.centerIn: parent
                    color: Palette.fillOf(sbox.seatColour)
                    border.width: 1.5 * sbox.u
                    border.color: sbox.panelInk
                }
                // 21+ with no room for the number beside it: one large skull
                Icon {
                    visible: half.mode === "skull"
                    anchors.centerIn: parent
                    name: "dead"
                    ink: Palette.inkNameOf(sbox.seatColour)
                    size: half.show ? half.show.skull * sbox.u : 0
                }
                Row {
                    visible: half.mode === "plain" || half.mode === "beside" || half.mode === "badge"
                    spacing: sbox.u
                    anchors {
                        horizontalCenter: parent.horizontalCenter
                        verticalCenter: half.mode === "badge" ? undefined : parent.verticalCenter
                        bottom: half.mode === "badge" ? parent.bottom : undefined
                        bottomMargin: 2 * sbox.u
                    }
                    Icon {
                        visible: half.mode === "beside" && half.level === "lethal"
                        anchors.verticalCenter: parent.verticalCenter
                        name: "dead"
                        ink: Palette.inkNameOf(sbox.seatColour)
                        size: 14 * sbox.u
                    }
                    Text {
                        text: half.show ? half.show.text : ""
                        color: half.textColour
                        font.pixelSize: Math.max(1, (half.show ? half.show.font : 1) * sbox.u)
                        font.bold: true
                    }
                    Text { // the "!", outlined in the other ink so it shows on any colour
                        visible: half.mode === "beside" && half.level === "warn"
                        text: "!"
                        color: half.textColour
                        style: Text.Outline
                        styleColor: sbox.seatAnti
                        font.pixelSize: Math.max(1, (half.show ? half.show.font : 1) * sbox.u)
                        font.bold: true
                    }
                }
            }
        }
    }

    // the line between partner halves (on two tax halves, in the panel colour)
    Rectangle {
        visible: sbox.parts > 1
        x: sbox.width / 2
        width: sbox.u
        height: sbox.height
        color: sbox.levelOf(0) === "tax" && sbox.levelOf(1) === "tax" ? sbox.panelFill : sbox.panelInk
    }
    // the outline, over the halves, in the panel's ink
    Rectangle {
        anchors.fill: parent
        color: "transparent"
        radius: sbox.r
        border.width: sbox.o
        border.color: sbox.panelInk
    }
    // a "!" badge on the corner of a half too small for the mark beside its number
    Repeater {
        model: sbox.parts
        Rectangle {
            readonly property var show: sbox.showOf(index)
            readonly property bool first: sbox.sideOf(index) === "first"
            visible: show !== null && show.mode === "badge"
            width: Math.max(Table.STRIP_BADGE * sbox.u, mark.implicitWidth + 2 * sbox.u)
            height: Table.STRIP_BADGE * sbox.u
            x: first ? 0 : (index + 1) * sbox.width / sbox.parts - width
            y: 0
            color: sbox.seatInk
            Text {
                id: mark
                visible: sbox.levelOf(index) === "warn"
                anchors.centerIn: parent
                text: "!"
                color: sbox.seatAnti
                font.pixelSize: Table.STRIP_BADGE * sbox.u
                font.bold: true
            }
            Icon {
                visible: sbox.levelOf(index) === "lethal"
                anchors.centerIn: parent
                name: "dead"
                ink: Palette.antiNameOf(sbox.seatColour)
                size: (Table.STRIP_BADGE - 1) * sbox.u
            }
        }
    }
}
