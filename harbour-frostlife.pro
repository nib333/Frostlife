# Frostlife — pure QML Sailfish app (no C++)
TARGET = harbour-frostlife

CONFIG += sailfishapp_qml

DISTFILES += \
    qml/harbour-frostlife.qml \
    qml/components/PlayerPanel.qml \
    qml/components/CounterPill.qml \
    qml/components/CounterChip.qml \
    qml/components/StepperRow.qml \
    qml/components/TouchZone.qml \
    qml/components/Icon.qml \
    qml/components/RoundedPart.qml \
    qml/components/StripBox.qml \
    qml/components/OpenBox.qml \
    qml/components/PanelTile.qml \
    qml/components/DashedFrame.qml \
    qml/components/OpenPanel.qml \
    qml/components/TableSeat.qml \
    qml/components/TableBar.qml \
    qml/components/TableView.qml \
    qml/components/OverlayTile.qml \
    qml/components/TableOverlay.qml \
    qml/spike/TableSpikePage.qml \
    qml/spike/SpikeSeat.qml \
    qml/pages/MainPage.qml \
    qml/pages/PlayerDetailPage.qml \
    qml/pages/NewGameDialog.qml \
    qml/pages/EndGameDialog.qml \
    qml/pages/HistoryPage.qml \
    qml/pages/SettingsPage.qml \
    qml/pages/StatsPage.qml \
    qml/pages/ToolsPage.qml \
    qml/cover/CoverPage.qml \
    qml/js/gamestate.js \
    qml/js/stats.js \
    qml/js/palette.js \
    qml/js/seating.js \
    qml/js/table.js \
    qml/js/press.js \
    qml/js/overlay.js \
    rpm/harbour-frostlife.spec \
    harbour-frostlife.desktop \
    LICENSE

SAILFISHAPP_ICONS = 86x86 108x108 128x128 172x172
