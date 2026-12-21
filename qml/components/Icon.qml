import QtQuick 2.6

/* One of the line icons in qml/icons/ (written by tools/make_icons.js),
 * drawn at `size` px. ink: "black" or "white" for icons on a player's
 * colour; the bar's icons also come in "bar", "accent" and "gold", and
 * the ones that sit on an ink-filled control in "on-<colour id>" (the
 * panel's own colour). */
Image {
    property string name
    property string ink: "white"
    property real size: 24

    width: size
    height: size
    sourceSize.width: Math.max(1, Math.ceil(size))
    sourceSize.height: Math.max(1, Math.ceil(size))
    source: name ? "../icons/" + name + "-" + ink + ".svg" : ""
    fillMode: Image.PreserveAspectFit
    smooth: true
}
