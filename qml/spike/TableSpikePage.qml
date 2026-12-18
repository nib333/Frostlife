import QtQuick 2.6
import Sailfish.Silica 1.0
import "../js/seating.js" as Seating
import "../js/gamestate.js" as Game

/* DEVICE SPIKE ONLY — not part of normal use. Reached from the main
 * pulley ("Table spike"), which shows only when the hidden dconf key
 * /apps/harbour-frostlife/spike is true. It answers four questions on
 * the real phone before the table layout is built:
 *   1. Do two fingers in different panels both register (TouchZone)?
 *   2. Does the pulley open only from the bar, never from a panel?
 *   3. Do the SVG icons draw correctly, in both inks?
 *   4. Does a turned table work: in landscape the page turns, the table
 *      is turned back so every seat stays at the same physical edge, and
 *      the card (in page coordinates) comes out upright?
 * Life numbers here are local; the real game is never changed.
 */
Page {
    id: page
    objectName: "tableSpike"     // the root window allows all orientations on this page only
    allowedOrientations: Orientation.All

    property int count: 4
    property bool cardOpen: false
    property bool panelsGrab: true
    // how the table is turned back against the page:
    // 0 = −page.rotation, 1 = −(orientation angle), 2 = +(orientation angle)
    property int turnMode: 0

    readonly property real unit: Math.min(Screen.width, Screen.height) / 390
    readonly property int orientationAngle: orientation === Orientation.Landscape ? 90
        : orientation === Orientation.PortraitInverted ? 180
        : orientation === Orientation.LandscapeInverted ? 270 : 0
    readonly property real counterRotation: turnMode === 0 ? -page.rotation
        : turnMode === 1 ? -orientationAngle : orientationAngle
    // always the portrait table: it is turned as a whole, not re-seated
    readonly property var table: Seating.tableLayout(count, 0, Screen.width, Screen.height, unit)

    function orientationName(o) {
        return o === Orientation.Portrait ? "Portrait"
             : o === Orientation.Landscape ? "Landscape"
             : o === Orientation.PortraitInverted ? "PortraitInverted"
             : o === Orientation.LandscapeInverted ? "LandscapeInverted" : String(o)
    }

    Rectangle { anchors.fill: parent; color: app.canvasColor; z: -1 }

    SilicaFlickable {
        id: flick
        anchors.fill: parent
        contentWidth: width
        contentHeight: height    // no scrolling: only the pulley moves it

        PullDownMenu {
            MenuItem { text: "Close spike"; onClicked: pageStack.pop() }
            MenuItem { text: page.cardOpen ? "Hide card" : "Show card"; onClicked: page.cardOpen = !page.cardOpen }
            MenuItem { text: "Pulley opened"; enabled: false }
        }

        Item {
            id: tableItem
            width: Screen.width
            height: Screen.height
            x: (flick.width - width) / 2
            y: (flick.height - height) / 2
            rotation: page.counterRotation

            Repeater {
                id: seats
                model: page.count
                SpikeSeat {
                    readonly property var cell: page.table.seats[index]
                    x: cell.x; y: cell.y; width: cell.width; height: cell.height
                    seatIndex: index
                    colourId: Game.SEAT_COLOURS[index]
                    faceRotation: cell.rotation
                    unit: page.unit
                    grabDrags: page.panelsGrab
                }
            }

            Item { // the bar or spine: no touch handling of its own, so a
                   // drag here belongs to the flickable (the pulley)
                id: bar
                readonly property bool across: page.table.bar.direction === "row"
                x: page.table.bar.x; y: page.table.bar.y
                width: page.table.bar.width; height: page.table.bar.height

                Grid {
                    anchors.centerIn: parent
                    columns: bar.across ? 4 : 1
                    spacing: 6 * page.unit
                    Repeater {
                        model: 4
                        Rectangle {
                            width: (bar.across ? 64 : 40) * page.unit
                            height: (bar.across ? 44 : 64) * page.unit
                            radius: 6 * page.unit
                            color: button.pressed ? app.pal.frostBlue : app.pal.surfaceAlt
                            Label {
                                anchors.centerIn: parent
                                width: parent.width; horizontalAlignment: Text.AlignHCenter
                                wrapMode: Text.WrapAnywhere
                                color: app.pal.primaryText
                                font.pixelSize: 12 * page.unit
                                text: index === 0 ? page.count + "P"
                                    : index === 1 ? "card"
                                    : index === 2 ? "turn " + "ABC"[page.turnMode]
                                    : "grab " + (page.panelsGrab ? "on" : "off")
                            }
                            MouseArea { // stealable: a drag that starts here opens the pulley
                                id: button
                                anchors.fill: parent
                                onClicked: {
                                    if (index === 0) page.count = page.count >= 6 ? 2 : page.count + 1
                                    else if (index === 1) page.cardOpen = true
                                    else if (index === 2) page.turnMode = (page.turnMode + 1) % 3
                                    else page.panelsGrab = !page.panelsGrab
                                }
                                onPressAndHold: if (index === 0)   // hold the count button: reset every seat
                                    for (var i = 0; i < seats.count; i++) seats.itemAt(i).reset()
                            }
                        }
                    }
                }
            }
        }
    }

    // ---- the card: in page coordinates, so upright however the phone is held ----
    Rectangle {
        anchors.fill: parent
        visible: page.cardOpen
        color: "#b3000000"
        MouseArea { anchors.fill: parent; onClicked: page.cardOpen = false }

        Rectangle {
            id: card
            width: Math.min(parent.width, 520 * page.unit) - 24 * page.unit
            height: cardColumn.height + 32 * page.unit
            anchors.centerIn: parent
            radius: 12 * page.unit
            color: app.pal.surface
            border.color: app.pal.hairline
            MouseArea { anchors.fill: parent }   // a tap on the card itself does nothing

            Column {
                id: cardColumn
                width: parent.width - 32 * page.unit
                anchors.centerIn: parent
                spacing: 10 * page.unit

                Label {
                    width: parent.width
                    wrapMode: Text.WordWrap
                    color: app.pal.primaryText
                    font.pixelSize: 14 * page.unit
                    text: "orientation: " + page.orientationName(page.orientation)
                          + "\npage.rotation: " + page.rotation
                          + "\nturn mode " + "ABC"[page.turnMode] + ": table rotation " + page.counterRotation
                          + "\npage " + Math.round(page.width) + "×" + Math.round(page.height)
                          + ", screen " + Screen.width + "×" + Screen.height
                          + ", unit " + page.unit.toFixed(2)
                }
                Repeater { // every icon, white ink on dark, black ink on light
                    model: ["white", "black"]
                    Rectangle {
                        width: cardColumn.width
                        height: icons.height + 16 * page.unit
                        radius: 6 * page.unit
                        color: modelData === "white" ? "#0c0e11" : "#eeeee9"
                        Flow {
                            id: icons
                            readonly property string ink: modelData
                            width: parent.width - 16 * page.unit
                            anchors.centerIn: parent
                            spacing: 8 * page.unit
                            Repeater {
                                model: ["poison", "energy", "experience", "rad", "monarch", "initiative",
                                        "blessing", "custom", "dead", "close", "check", "undo", "redo",
                                        "newgame", "endgame", "reset", "history", "settings", "tools",
                                        "stats", "coin", "coin-rim", "cross", "d20", "edit", "down",
                                        "next", "status-off", "status-on", "menu"]
                                Image {
                                    width: 28 * page.unit; height: width
                                    sourceSize.width: width; sourceSize.height: height
                                    source: "../icons/" + modelData + "-" + icons.ink + ".svg"
                                }
                            }
                        }
                    }
                }
                Button {
                    anchors.horizontalCenter: parent.horizontalCenter
                    text: "Close"
                    onClicked: page.cardOpen = false
                }
            }
        }
    }
}
