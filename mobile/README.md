# NT Show for iPhone and Android

A small companion app: switch slides on the Mac, see what is on screen, change the order of the service,
add a song, a picture or a video, and fix a typo on a slide. The show always runs on the Mac.

The app talks to NT Show on the Mac over the local network, through the same remote server the web remote uses
(port 5510, socket.io channel `REMOTE`). It finds the Mac by Bonjour (`_freeshow._udp`), or by an address typed in.
If the remote has a password (NT Show sets a 4-digit one on first start: Settings → Connections → Remote),
the app asks for it once.

Built with Svelte + Vite and wrapped with Capacitor 9 (Swift Package Manager on iOS, no CocoaPods).
The design follows the approved mockups («Вариант 2 · просто»).

The remote can be reduced to what is needed (`src/lib/settings.ts`, remembered on the phone), or to three big slides
(`src/components/ThreeSlides.svelte`). What comes before and after the slide on screen is worked out in `src/lib/neighbours.ts`.
Phones stay upright; tablets turn freely and support split screen.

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

## Android

GitHub Actions builds it (`.github/workflows/mobile-android.yml`) on every PR that touches `mobile/`:
a debug and a release APK (artifact `nt-show-android`), then the debug APK walks through the app on Android 13 and 15
emulators (Android 13 and 15) against a pretend Mac (`e2e/mock-mac.mjs`, screenshots in `android-screens-<api>`).
Run the workflow by hand with «release» ticked to put the signed APK on a `mobile-v<version>` GitHub release.

Signing: the keystore is never in the repository. The workflow reads it from the secrets `ANDROID_KEYSTORE_BASE64`,
`ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (and `ANDROID_KEY_PASSWORD` if it differs).
Keep a copy of the keystore: without it, phones cannot update to a newer APK.

Locally: Android Studio (or the SDK command-line tools) and Java 21, then `npm run android`, or
`npm run sync && cd android && ./gradlew assembleDebug`.

Check against the pretend Mac in a browser: `node e2e/mock-mac.mjs`, `npm run dev`, then
`cd e2e && npm ci && node check.mjs --web http://localhost:5173` (password 2468).

## iPhone and iPad

GitHub Actions builds it (`.github/workflows/mobile-ios.yml`) on every PR that touches `mobile/`: the unsigned app for a
real device (to see that it compiles) and the app for the simulator, which then walks through `e2e/ios.yaml` on an iPhone
and an iPad against the pretend Mac.

## TestFlight

From GitHub: run the `mobile-ios` workflow by hand with «testflight» ticked. It needs the repository secrets
`APPSTORE_API_KEY_BASE64` (the `AuthKey_….p8` file in base64), `APPSTORE_API_KEY_ID` and `APPSTORE_API_ISSUER_ID`;
the App Store Connect key must have the Admin role, or Apple refuses to sign on a server. The build number is the date and time.

From a Mac:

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
