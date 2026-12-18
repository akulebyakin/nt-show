import type { CapacitorConfig } from "@capacitor/cli"

const config: CapacitorConfig = {
    appId: "app.ntshow.mobile",
    appName: "NT Show",
    webDir: "dist",
    backgroundColor: "#0c0c0d",
    ios: { contentInset: "never", backgroundColor: "#0c0c0d", scheme: "NT Show" },
    android: { backgroundColor: "#0c0c0d" },
    // the Mac answers over plain ws:// on the local network
    server: { androidScheme: "http" },
    plugins: {
        SplashScreen: { launchShowDuration: 0, backgroundColor: "#0c0c0d" },
        // iOS: the app makes room for the keyboard itself (setupKeyboard), SwiftUI undoes the plugin's own resize
        Keyboard: { resize: "none", resizeOnFullScreen: true }
    }
}

export default config
