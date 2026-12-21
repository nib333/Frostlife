import QtQuick 2.6
import Sailfish.Silica 1.0
import "../js/gamestate.js" as Game
import "../js/palette.js" as Palette

/* Cover: compact name+life grid for up to 6 players. Monarch in
 * frost-blue, dead players get the ❄☠ frozen-out marker with muted
 * life. In the table layout each name has its player's colour as a dot,
 * so a seat is easy to find. Everything binds through app.rev. */
CoverBackground {
    id: cover

    readonly property int n: app.rev >= 0 ? app.game.players.length : 0
    readonly property var colours: app.rev >= 0 ? Game.playerColours(app.game.players) : []
    readonly property real nameW: n > 3 ? width * 0.42 : width * 0.8
    readonly property real dot: Theme.paddingMedium

    Rectangle { anchors.fill: parent; color: app.canvasColor }

    Grid {
        anchors.centerIn: parent
        columns: cover.n > 3 ? 2 : 1
        columnSpacing: Theme.paddingLarge
        rowSpacing: Theme.paddingSmall
        horizontalItemAlignment: Grid.AlignHCenter

        Repeater {
            model: cover.n
            delegate: Column {
                readonly property var pl: app.rev >= 0 ? app.game.players[index] : null
                readonly property bool dead: pl ? pl.dead : false
                readonly property bool crowned: pl ? pl.monarch : false
                spacing: 0

                Item { // the colour dot and the name, centred together
                    width: cover.nameW
                    height: nameLabel.height
                    Row {
                        anchors.horizontalCenter: parent.horizontalCenter
                        spacing: Theme.paddingSmall
                        Rectangle {
                            id: colourDot
                            visible: app.tableMode && index < cover.colours.length
                            anchors.verticalCenter: parent.verticalCenter
                            width: cover.dot
                            height: width
                            radius: width / 2
                            color: visible ? Palette.fillOf(cover.colours[index]) : "transparent"
                            border.width: 1
                            border.color: visible ? Palette.onDarkOf(cover.colours[index]) : "transparent"
                        }
                        Label { // name — stays readable at cover scale, fades if long
                            id: nameLabel
                            text: pl ? pl.name : ""
                            textFormat: Text.PlainText
                            color: crowned ? app.pal.frostBlue : app.pal.mutedText
                            font.pixelSize: Theme.fontSizeExtraSmall
                            width: Math.min(implicitWidth, cover.nameW
                                            - (colourDot.visible ? colourDot.width + parent.spacing : 0))
                            truncationMode: TruncationMode.Fade
                        }
                    }
                }
                Row { // life, with the frozen-out marker for dead players
                    anchors.horizontalCenter: parent.horizontalCenter
                    spacing: Theme.paddingSmall / 2
                    Label {
                        text: "❄☠"
                        visible: dead
                        color: app.pal.frostBlue
                        opacity: 0.7
                        font.pixelSize: Theme.fontSizeExtraSmall
                        anchors.verticalCenter: parent.verticalCenter
                    }
                    Label {
                        text: pl ? pl.life : ""
                        color: dead ? app.pal.mutedText
                             : crowned ? app.pal.frostBlue : app.pal.primaryText
                        font.pixelSize: cover.n > 4 ? Theme.fontSizeMedium : Theme.fontSizeLarge
                        font.bold: true
                        anchors.verticalCenter: parent.verticalCenter
                    }
                }
            }
        }
    }

    CoverActionList {
        CoverAction { // undo last action
            iconSource: "image://theme/icon-cover-previous"
            onTriggered: app.undoAction()
        }
        CoverAction { // reset game
            iconSource: "image://theme/icon-cover-refresh"
            onTriggered: app.reset()
        }
    }
}
