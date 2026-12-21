import QtQuick 2.6
import Sailfish.Silica 1.0

/* Rules settings mutate game.settings via app.setSetting() (serialized
 * with the game save, not undoable). Display settings are app-level
 * ConfigurationValues on the root (app.keepAwake / app.trueBlack). */
Page {
    id: page

    Rectangle { anchors.fill: parent; color: app.canvasColor; z: -1 }
    allowedOrientations: Orientation.All     // turns with the phone

    // Settings › How to use: for someone who has never played with it
    readonly property var howTo: [
        { title: qsTr("The table"), text: [
            qsTr("Everyone sits around the phone. Each player reads their own panel from their own side, and everyone can tap at the same time."),
            qsTr("The bar in the middle has the game buttons. To use rows of panels instead, turn on Classic layout above.")
        ] },
        { title: qsTr("Life"), text: [
            qsTr("Tap the − or + side of your panel to lose or gain 1 life. Hold it down to keep going, 5 at a time."),
            qsTr("Tap your name to open your player page. There you can change your name, name your commander and set everything else by hand."),
            qsTr("A player is out at 0 life, 10 poison or 21 damage from one commander, and their panel shows it. You can turn this off above, under Rules.")
        ] },
        { title: qsTr("Counters and damage"), text: [
            qsTr("On the table, tap the strip under your life to open your panel. Each box is the damage one commander has dealt you. Your own box is your commander tax."),
            qsTr("Tap a box to add 1, or hold it to add more. If an opponent has partner commanders, their box is split in two."),
            qsTr("Tap −1 at the top, and taps take away instead. Tap +1 to add again. The tick closes the panel."),
            qsTr("Tap a counter, such as poison, to add 1. Monarch, Initiative and Blessing switch on and off with a tap. On a small panel, tap Counters or Damage to see the other page."),
            qsTr("Tap Custom for counters and statuses of your own. Speed and Ring are ready to add, or make your own with Own name. Tap your name at the top of the open panel to pick your colour."),
            qsTr("A box gets a thick outline and \"!\" at 16 damage from one commander, and a skull at 21. Commander damage also comes off your life, unless you turn that off above.")
        ] },
        { title: qsTr("The bar"), text: [
            qsTr("On the table, the bar has five buttons: Undo, New game, coin, d20 and Menu."),
            qsTr("Undo takes back the last change. Menu has everything else: End game, Reset, History, Settings, Tools and Stats."),
            qsTr("New game shows who is playing. Tap Start to play again with the same players, or Change setup for a different number of players or starting life."),
            qsTr("You can also pull down on the bar to open the pull-down menu.")
        ] },
        { title: qsTr("Dice and coin"), text: [
            qsTr("Tap the coin or the d20 in the bar. It opens big in the middle, with the result facing both sides of the table."),
            qsTr("Tap anywhere to close it. The last result stays in the bar until the next game."),
            qsTr("Tools, in the menu, also has a d6 and picks who goes first.")
        ] },
        { title: qsTr("Ending a game"), text: [
            qsTr("On the table, open Menu and tap End game. Tap the winner's panel, then tap it again to confirm."),
            qsTr("The win is saved in Stats, and a new game starts with the same players. Tap Cancel to go back to the game instead."),
            qsTr("If only one player is still alive, their panel already has a crown.")
        ] },
        { title: qsTr("Undo and saving"), text: [
            qsTr("Changes to the game can be undone, even Reset. Starting a new game cannot be undone. History, in the menu, lists every change, with Undo and Redo."),
            qsTr("The game saves itself as you play. If the app closes or the phone restarts, you carry on where you left off.")
        ] },
        { title: qsTr("Turning the phone"), text: [
            qsTr("With the table, you can turn the phone on its side. The table stays where it is, so everyone keeps their own panel."),
            qsTr("Open panels, the dice and the menu stay open when you turn. Pages like Settings and History turn with the phone."),
            qsTr("On its side, the pull-down menu is shorter. It has New game, Undo, and Menu… for everything else.")
        ] },
        { title: qsTr("Classic layout"), text: [
            qsTr("Panels sit in rows, and the ones at the top are upside down for the players across from you. This layout stays upright when you turn the phone."),
            qsTr("Tap a player's name for their commander damage, counters and statuses. The small pills on a panel have their own − and +, and a \"+N\" pill opens the player page."),
            qsTr("Pull down anywhere on the screen for the menu. To end a game, choose End game there, then pick the winner.")
        ] }
    ]

    SilicaFlickable {
        anchors.fill: parent
        contentHeight: col.height + Theme.paddingLarge * 2

        Column {
            id: col
            width: parent.width - Theme.horizontalPageMargin * 2
            x: Theme.horizontalPageMargin
            spacing: Theme.paddingMedium

            PageHeader { title: qsTr("Settings") }

            SectionHeader { text: qsTr("Rules") }

            TextSwitch {
                text: qsTr("Commander damage reduces life")
                description: qsTr("Damage entered in the matrix also deducts life")
                checked: app.rev >= 0 && app.game.settings.cmdDamageAffectsLife
                automaticCheck: false
                onClicked: app.setSetting("cmdDamageAffectsLife",
                                          !app.game.settings.cmdDamageAffectsLife)
            }
            TextSwitch {
                text: qsTr("Automatic death detection")
                description: qsTr("Life ≤ 0, poison ≥ 10, or 21 damage from one commander")
                checked: app.rev >= 0 && app.game.settings.autoDeath
                automaticCheck: false
                onClicked: app.setSetting("autoDeath", !app.game.settings.autoDeath)
            }

            SectionHeader { text: qsTr("Table") }

            // The stored value is unchanged: only "classic" means the
            // classic rows, anything else (older saves hold "rows" or
            // "around") the table.
            TextSwitch {
                text: qsTr("Classic layout")
                description: qsTr("Rows of panels. Off: the table, where each player reads their own panel from their seat")
                checked: !app.tableMode
                automaticCheck: false
                onClicked: app.seatingLayout = app.tableMode ? "classic" : "around"
            }

            SectionHeader { text: qsTr("Display") }

            TextSwitch {
                text: qsTr("Keep screen awake")
                description: qsTr("Prevent display blanking while the app is open")
                checked: app.keepAwake === true
                automaticCheck: false
                onClicked: app.keepAwake = !(app.keepAwake === true)
            }
            TextSwitch {
                text: qsTr("True black background")
                description: qsTr("Maximum AMOLED battery savings")
                checked: app.trueBlack === true
                automaticCheck: false
                onClicked: app.trueBlack = !(app.trueBlack === true)
            }

            SectionHeader { text: qsTr("About") }

            Label {
                width: parent.width
                wrapMode: Text.WordWrap
                font.pixelSize: Theme.fontSizeSmall
                color: app.pal.primaryText
                text: qsTr("Frostlife")
            }
            Label {
                width: parent.width
                wrapMode: Text.WordWrap
                font.pixelSize: Theme.fontSizeExtraSmall
                color: app.pal.mutedText
                text: qsTr("A life counter for Magic: The Gathering")
            }
            Label {
                width: parent.width
                wrapMode: Text.WordWrap
                font.pixelSize: Theme.fontSizeExtraSmall
                color: app.pal.mutedText
                text: qsTr("No network access — all data stays on your device.")
            }
            BackgroundItem { // the one deliberate exception: an explicit,
                              // user-initiated tap out to the browser — the
                              // app itself still makes no network calls
                width: parent.width
                height: donateLabel.height + Theme.paddingMedium * 2
                onClicked: Qt.openUrlExternally("https://liberapay.com/nib333/donate")
                Label {
                    id: donateLabel
                    text: qsTr("Support Frostlife")
                    color: app.pal.frostBlue
                    font.pixelSize: Theme.fontSizeSmall
                    anchors.verticalCenter: parent.verticalCenter
                }
            }
            SectionHeader { text: qsTr("How to use") }

            // Short sections, each a small heading over a few paragraphs.
            // The page scrolls, and the labels wrap to its width, so it
            // reads the same with the phone upright or on its side.
            Repeater {
                model: page.howTo
                Column {
                    width: col.width
                    spacing: Theme.paddingMedium   // between paragraphs

                    Item { visible: index > 0; width: 1; height: Theme.paddingMedium } // more room between sections
                    Label {
                        width: parent.width
                        wrapMode: Text.WordWrap
                        textFormat: Text.PlainText
                        font.pixelSize: Theme.fontSizeSmall
                        font.bold: true
                        color: app.pal.primaryText
                        text: modelData.title
                    }
                    Repeater {
                        model: modelData.text
                        Label {
                            width: parent.width
                            wrapMode: Text.WordWrap
                            textFormat: Text.PlainText
                            font.pixelSize: Theme.fontSizeSmall
                            color: app.pal.mutedText
                            text: modelData
                        }
                    }
                }
            }
            Item { width: 1; height: Theme.paddingLarge }
        }
        VerticalScrollDecorator {}
    }
}
