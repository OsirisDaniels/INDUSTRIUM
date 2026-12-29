# INDUSTRIUM for Android

The Android build is a native Activity and an offline WebView using the private HTTPS origin `https://appassets.androidplatform.net/engine/index.html`. Phaser is bundled and its known dependency SHA-256 is verified at build time. The app has no Internet permission. Package configuration, including versionCode/versionName, is derived from the matching numbered Build 0.N labels in the web game. Build 0.60 is versionCode 60/versionName 0.60.0.

## Two completely separate package identities

| Mode | Application ID | Name | Signing key |
| --- | --- | --- | --- |
| release (default) | `nz.industrium.game` | INDUSTRIUM | Original release key only |
| preview (explicit) | `nz.industrium.preview` | INDUSTRIUM Preview | Separate disposable key only |

A preview can coexist with the original app and cannot replace or read its app-private WebView saves. It is not an original-release update. Use the manual save-code transfer only if you explicitly want to copy a factory; the original app remains intact.

Build with a JDK, Android SDK Platform 35, Build Tools 35.0.0, and Python 3. Set `ANDROID_HOME`, `INDUSTRIUM_KEYSTORE` and `INDUSTRIUM_KEYSTORE_PASSWORD` through your private environment, then choose one mode:

- For an isolated preview using a separately generated disposable key, set `INDUSTRIUM_BUILD_MODE=preview` and run `bash android/build.sh /absolute/path/INDUSTRIUM-Preview.apk`.
- For an in-place original release upgrade, set `INDUSTRIUM_BUILD_MODE=release`, use the original private key, and set `INDUSTRIUM_PREVIOUS_APK` to the exact previous original-release APK. Run `bash android/build.sh /absolute/path/INDUSTRIUM.apk`.

The script rejects a wrong certificate before building, verifies the original previous APK's package, v2/v3 signatures and versionCode, and refuses a release at the same or lower versionCode. After signing, it verifies package, version, signer and offline permissions before making a new output file available. It refuses to overwrite an existing output. Preview rejects the original release certificate. Never commit, share or expose a signing key or password. The installer guard verifies public certificate fingerprints, not private key data.

## Original release evidence

The two exact saved original artifacts were checked locally without uploading or installing either. The standalone `INDUSTRIUM-Alpha-0.35.0.apk` is 428,582 bytes and SHA-256 `9e1d8b687a457243489fcea731fcfc9d48d107baa92421984517f536660cc52e`. The `INDUSTRIUM-Android-Install.zip` has valid CRC and contains the byte-identical APK. SDK verification confirms one RSA3072 signer, valid v2/v3, public certificate SHA-256 `c719caa8a2fea35749d1ec340ce66d33eddd6d8cc523fb5f8e289dd4f5cdd862`, package `nz.industrium.game`, versionCode 35, minSdk 24, targetSdk 35, no permissions, launchable Activity `nz.industrium.game.GameActivity`. The original APK contains bundled Phaser, the same private HTTPS host and path, and the same engine save key `industrium-phaser-engine-v1`. No corruption/different-APK explanation for the original installation problem was found. The matching original private key has not been verified to be available.

## Preserve factories before any update

In the source game, open Menu → Settings → World management → Show save code. Copy the code to a private note/file and retain it independently from the app. Do not uninstall the original app, clear its data, or overwrite your only factory to test an APK. In a separate destination game, open Paste save code, paste and inspect the confirmation before choosing Import factory. The destination's current factory is replaced on successful import; the original/source is not changed. Keep manual slots and the private copy until you have confirmed the destination works.

If the expected release signer is unavailable, do **not** re-sign or uninstall as a workaround. Use a separate preview package only with explicit authorization and a saved backup.

## Validation scope and next physical test

Software acceptance verifies signatures/package identity and a same-signer upgrade between two disposable preview versions in the Android emulator using a real WebView factory created through the game menu. This does not prove old original-release signing continuity, Samsung's My Files/Package Installer behavior, or physical timing. No original user APK is uploaded to GitHub Actions; only synthetic preview builds from repository source use the emulator.

When a material new APK compatibility test is authorized, prefer one lower-end Galaxy device and one bounded offline test: verify the exact old APK bytes and signature before a one-time approved transfer, attempt a clean installation and record any installer/package-manager error verbatim, launch offline, create one disposable factory, background/reopen and check the seed/save. The lab's direct APK installation is not the same as the user's My Files download/open path. A candidate preview upload is a separate one-time approval, optional only if useful; verify its distinct application ID and do not replace the original app. Do not promote worker by default or claim a signed in-place original upgrade until a matching original private key and compatible, newer release APK are verified. Conserve credits, return devices immediately, and omit any paid top-up. Do not use a real player save in laboratory testing.
