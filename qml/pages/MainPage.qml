import QtQuick 2.6
import Sailfish.Silica 1.0
import "../components"
import "../js/seating.js" as Seating

/* The main page shows one of two layouts (Settings › Table):
 *
 * The table (the default): every player reads their own panel from
 * their edge of the phone, and every panel touches the centre bar
 * (seating.js). A pull on the page opens the pulley menu only when it
 * starts in the bar: everything else on the table takes its own drags.
 * The bar's coin, d20, New game and Menu open over the table
 * (TableOverlay); the pulley menu's New game and End game open their
 * pages, as in the classic layout.
 *
 * The table turns with the phone. The page follows the device as any
 * Silica page does, and the table is drawn turned back on it by as
 * much, so every seat stays at its own edge of the phone: nobody's
 * panel moves, and the camera stays at the table's top. What is for
 * whoever holds the phone follows the page: the pulley menu, the bar's
 * buttons, the cards. At the turn every press ends, a pull on the menu
 * too, and for 300 ms none begins. On its side the page is too short
 * for the whole pulley menu: it has New game, Undo and "Menu…", which
 * opens the menu card with everything.
 *
 * Classic: rows of panels, with the phone upright only. Panels flip 180° iff they are NOT in the
 * bottom row (the full-width panel for odd counts, the last pair for
 * even), so everyone across the table reads right-side-up:
 *   2p: stacked, top flipped          3p: pair flipped + full-width bottom
 *   4p: 2×2, top row flipped          5p: two pairs flipped + full-width bottom
 *   6p: 3×2, top two rows flipped
 */
Page {
    id: page

    Rectangle { anchors.fill: parent; color: app.canvasColor; z: -1 }
    allowedOrientations: app.tableMode ? Orientation.All : Orientation.Portrait
    // The table is the whole screen, the camera's part too, whichever
    // way the page lies: it keeps clear of the camera by itself.
    cutoutMode: CutoutMode.FullScreen

    // quarter turns the table is drawn turned back on the page
    readonly property int turns: app.tableMode ? Seating.turnsOf(rotation) : 0
    onTurnsChanged: {
        app.tableTurned()
        if (flick.pullDownMenu && flick.pullDownMenu.active) flick.pullDownMenu.close(true)
        overlay.turned()
    }

    readonly property int n: app.rev >= 0 ? app.game.players.length : 2
    readonly property int gutter: Theme.paddingSmall

    // seats per row: pairs, plus a full-width last row for odd counts;
    // 2 players stack full-width
    readonly property var seatRows: {
        var rows = []
        if (n <= 2) {
            for (var i = 0; i < n; i++) rows.push([i])
        } else {
            for (var j = 0; j + 1 < n; j += 2) rows.push([j, j + 1])
            if (n % 2 === 1) rows.push([n - 1])
        }
        return rows
    }

    SilicaFlickable {
        id: flick
        anchors.fill: parent
        contentHeight: height // no scrolling; panels fill the screen
        // Off while a finger is on one of the table's own controls, so
        // only a pull that starts on the bar reaches the pulley menu
        // (see TouchZone). A pull already under way, or an open menu,
        // is never cut off by someone else touching their panel. Nor
        // does a pull start while something is open over the table.
        readonly property bool pullable: (!app.tableTouched && !overlay.shown) || dragging
                                         || (pullDownMenu !== null && pullDownMenu.active)
        interactive: pullable
        // When the table turns, a pull under way ends, and none begins
        // in the quiet moment after. Switched off by hand, not in the
        // binding above: ending the pull changes `dragging`, which the
        // binding reads (a binding loop).
        Connections {
            target: app
            onTableQuietChanged: {
                if (app.tableQuiet) flick.interactive = false
                else flick.interactive = Qt.binding(function () { return flick.pullable })
            }
        }

        PullDownMenu {
            id: pulley
            // on its side, only New game, Undo and Menu…
            readonly property bool full: page.turns % 2 === 0

            MenuItem {
                objectName: "pulley:newgame"
                text: qsTr("New game")
                onClicked: pageStack.push(Qt.resolvedUrl("NewGameDialog.qml"))
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("End game")
                onClicked: pageStack.push(Qt.resolvedUrl("EndGameDialog.qml"))
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("Reset (life %1)").arg(app.game.startingLife)
                onClicked: app.reset()
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("History")
                onClicked: pageStack.push(Qt.resolvedUrl("HistoryPage.qml"))
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("Settings")
                onClicked: pageStack.push(Qt.resolvedUrl("SettingsPage.qml"))
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("Tools")
                onClicked: pageStack.push(Qt.resolvedUrl("ToolsPage.qml"))
            }
            MenuItem {
                visible: pulley.full
                text: qsTr("Stats")
                onClicked: pageStack.push(Qt.resolvedUrl("StatsPage.qml"))
            }
            MenuItem {
                objectName: "pulley:undo"
                text: qsTr("Undo")
                enabled: app.canUndo
                onClicked: app.undoAction()
            }
            MenuItem {
                visible: pulley.full && app.canRedo
                text: qsTr("Redo")
                onClicked: app.redoAction()
            }
            MenuItem {
                objectName: "pulley:menu"
                visible: !pulley.full
                text: qsTr("Menu…")
                onClicked: overlay.openMenu()
            }
        }

        Loader {
            id: layoutLoader
            anchors.fill: parent
            sourceComponent: app.tableMode ? tableComponent : layoutComponent
            // Rebuild the whole panel tree whenever the app returns to the
            // foreground: layout-affecting actions triggered from a cover
            // action while minimized left permanently-stale panel geometry
            // (Qt positioner layout caches don't re-polish from that state,
            // and no binding reaches them). Recreating the tree derives
            // everything from live window dimensions again. Panel count is
            // tiny, so the rebuild on resume is unnoticeable.
            Connections {
                target: Qt.application
                onStateChanged: if (Qt.application.state === Qt.ApplicationActive) {
                    layoutLoader.active = false
                    layoutLoader.active = true
                }
            }
        }
    }

    Component {
        id: layoutComponent
        Item {
            // Explicit rows instead of Grid: Grid sizes a column to its widest
            // child, so a full-width last panel (odd player counts) inflated
            // column 0 and pushed every second panel off the right edge.
            Column {
                id: layout
                anchors { fill: parent; margins: gutter }
                spacing: gutter

                Repeater {
                    model: page.seatRows.length
                    delegate: Row {
                        readonly property var seats: page.seatRows[index]
                        readonly property bool isTopRow: index === 0
                        readonly property bool isBottomRow: index === page.seatRows.length - 1
                        width: layout.width
                        height: (layout.height - gutter * (page.seatRows.length - 1))
                                / page.seatRows.length
                        spacing: gutter

                        Repeater {
                            model: seats.length
                            delegate: PlayerPanel {
                                readonly property int seat: seats[index]
                                playerIndex: seat
                                cutoutEdge: isTopRow ? "bottom" : ""
                                // everyone except the bottom row faces the players across
                                flipped: !isBottomRow
                                width: seats.length === 1 ? parent.width
                                                          : (parent.width - gutter) / 2
                                height: parent.height
                                onDetailRequested: pageStack.push(
                                    Qt.resolvedUrl("PlayerDetailPage.qml"),
                                    { playerIndex: playerIndex })
                            }
                        }
                    }
                }
            }
        }
    }

    Component {
        id: tableComponent
        Item {
            TableView { // always the upright table, turned back on a turned page
                anchors.centerIn: parent
                width: Math.min(parent.width, parent.height)
                height: Math.max(parent.width, parent.height)
                rotation: -90 * page.turns
                turns: page.turns
                gutter: Theme.paddingSmall
                cut: Theme.itemSizeExtraSmall
                onDetailRequested: pageStack.push(Qt.resolvedUrl("PlayerDetailPage.qml"),
                                                  { playerIndex: playerIndex })
                onNewGameRequested: overlay.openNewGame()
                onRollRequested: overlay.openRoll(kind)
                onMenuRequested: overlay.openMenu()
            }
        }
    }

    // What opens over the table: the big die and coin, the menu card,
    // the quick New game and End game. Above the flickable, so nothing
    // under it is touched and the pulley stays shut meanwhile.
    TableOverlay {
        id: overlay
        anchors.fill: parent
        gutter: Theme.paddingSmall
        cut: Theme.itemSizeExtraSmall
        turns: page.turns
        readonly property var pages: ({ newgame: "NewGameDialog.qml", history: "HistoryPage.qml",
                                        settings: "SettingsPage.qml", tools: "ToolsPage.qml",
                                        stats: "StatsPage.qml" })
        onOpened: if (flick.pullDownMenu && flick.pullDownMenu.active) flick.pullDownMenu.close(true)
        onPageRequested: pageStack.push(Qt.resolvedUrl(pages[id]))
    }
}
