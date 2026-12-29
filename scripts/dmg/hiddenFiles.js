// The .dmg has two hidden files: the background and the volume icon. If Finder is set to show hidden files,
// it puts them into the install window, on top of the picture. This moves them below the visible part.
const HIDDEN_FILES = [".background.tiff", ".VolumeIcon.icns"]

// electron-builder passes the type "position" on to dmgbuild, but does not accept it in the config file,
// so it is added here, after the config has been checked
exports.moveHiddenFiles = function (dmg) {
    if (!dmg?.contents) return

    HIDDEN_FILES.forEach((name, i) => {
        if (dmg.contents.some((item) => item.path === name)) return
        dmg.contents.push({ type: "position", path: name, x: 160 + i * 280, y: 700 })
    })
}
