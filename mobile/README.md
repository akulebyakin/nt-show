# NT Show for iPhone and Android

A small companion app: switch slides on the Mac, see what is on screen, change the order of the service,
add a song, a picture or a video, and fix a typo on a slide. The show always runs on the Mac.

The app talks to NT Show on the Mac over the local network, through the same remote server the web remote uses
(port 5510, socket.io channel `REMOTE`). It finds the Mac by Bonjour (`_freeshow._udp`), or by an address typed in.
If the remote has a password (NT Show sets a 4-digit one on first start: Settings → Connections → Remote),
the app asks for it once.

Built with Svelte + Vite and wrapped with Capacitor 9 (Swift Package Manager on iOS, no CocoaPods).
The design follows the approved mockups («Вариант 2 · просто»).

## Develop

```sh
cd mobile
npm ci
npm run dev                 # http://localhost:5173/?host=<mac-ip> in a browser
npm run build && npx cap sync
npx cap open ios            # or android
```

Node 24+ is needed for the Capacitor CLI.

## Native parts

- `ios/App/App/CapacitorView.swift`: `DiscoveryPlugin` (NetServiceBrowser) registered in `NTBridgeViewController`.
- `android/app/src/main/java/app/ntshow/mobile/DiscoveryPlugin.java`: the same with `NsdManager`.
- `Info.plist`: local network permission, `NSBonjourServices`, ATS local networking.

## TestFlight

```sh
npm run build && npx cap sync ios
cd ios/App
xcodebuild -project App.xcodeproj -scheme App -configuration Release -destination generic/platform=iOS \
  -archivePath build/App.xcarchive archive -allowProvisioningUpdates \
  -authenticationKeyPath <AuthKey.p8> -authenticationKeyID <key id> -authenticationKeyIssuerID <issuer id>
xcodebuild -exportArchive -archivePath build/App.xcarchive -exportOptionsPlist ExportOptions.plist \
  -exportPath build/export -allowProvisioningUpdates \
  -authenticationKeyPath <AuthKey.p8> -authenticationKeyID <key id> -authenticationKeyIssuerID <issuer id>
```

`ExportOptions.plist` uploads straight to App Store Connect (`destination: upload`). Raise `CURRENT_PROJECT_VERSION`
for every upload.

Fonts: Onest (SIL Open Font License, `public/fonts/OFL.txt`).
