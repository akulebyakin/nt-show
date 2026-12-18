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
        Keyboard: { resize: "native", resizeOnFullScreen: true }
    }
}

export default config
