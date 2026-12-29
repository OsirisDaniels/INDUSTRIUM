#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK directory}"
: "${INDUSTRIUM_KEYSTORE:?Set INDUSTRIUM_KEYSTORE to your authorized keystore}"
: "${INDUSTRIUM_KEYSTORE_PASSWORD:?Set the keystore password in the environment}"
mode="${INDUSTRIUM_BUILD_MODE:-release}"
case "$mode" in release|preview|android) ;; *) echo "INDUSTRIUM_BUILD_MODE must be release, preview or android" >&2; exit 1;; esac
tools="$ANDROID_HOME/build-tools/35.0.0"
platform="$ANDROID_HOME/platforms/android-35/android.jar"
output="${1:-$PWD/INDUSTRIUM-$mode.apk}"
if [[ -e "$output" || -L "$output" ]]; then echo "Refusing to replace an existing APK output" >&2; exit 1; fi
# Export only the public certificate (not the private key). Password stays in
# the environment; shell tracing is intentionally disabled by default.
fingerprint=$(keytool -exportcert -keystore "$INDUSTRIUM_KEYSTORE" -alias industrium -storepass:env INDUSTRIUM_KEYSTORE_PASSWORD | sha256sum | awk '{print $1}')
python3 android/package-config.py key "$mode" "$fingerprint"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
read -r version_code version_name < <(python3 android/package-config.py manifest engine/index.html android/AndroidManifest.xml "$work/AndroidManifest.xml" "$mode")
if [[ "$mode" == release ]]; then
  : "${INDUSTRIUM_PREVIOUS_APK:?Set the exact previous release-signed APK to verify in-place upgrade continuity}"
  python3 android/package-config.py previous "$tools" "$INDUSTRIUM_PREVIOUS_APK" "$version_code" release
elif [[ "$mode" == android ]]; then
  if [[ "$version_code" == 61 && -z "${INDUSTRIUM_PREVIOUS_APK:-}" ]]; then
    echo "First separate Android release, no previous package"
  else
    : "${INDUSTRIUM_PREVIOUS_APK:?Set the previous INDUSTRIUM Android APK for update continuity}"
    python3 android/package-config.py previous "$tools" "$INDUSTRIUM_PREVIOUS_APK" "$version_code" android
  fi
fi
mkdir -p "$work/assets" "$work/classes" "$work/dex"
cp -R engine js "$work/assets/"
curl -fsSL 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js' -o "$work/assets/engine/phaser.min.js"
echo "e92ddef111ba42e92d316979c732311757093688ea1810591cb7aa2858eba7a7  $work/assets/engine/phaser.min.js" | sha256sum -c -
sed -i 's|https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.min.js|./phaser.min.js|' "$work/assets/engine/index.html"
"$tools/aapt2" compile --dir android/res -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$work/AndroidManifest.xml" -A "$work/assets" -o "$work/base.apk" "$work/res.zip"
javac --release 8 -classpath "$platform" -d "$work/classes" android/GameActivity.java
jar cf "$work/classes.jar" -C "$work/classes" .
"$tools/d8" --min-api 24 --lib "$platform" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/base.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$INDUSTRIUM_KEYSTORE" --ks-key-alias industrium \
  --ks-pass env:INDUSTRIUM_KEYSTORE_PASSWORD --key-pass env:INDUSTRIUM_KEYSTORE_PASSWORD --out "$work/signed.apk" "$work/aligned.apk"
python3 android/package-config.py verify "$tools" "$work/signed.apk" "$mode" "$fingerprint" "$version_code" "$version_name"
# Never expose an unverified or wrong-key artifact as the requested output.
if [[ -e "$output" || -L "$output" ]]; then echo "Output appeared during build; refusing to overwrite" >&2; exit 1; fi
mv --no-clobber "$work/signed.apk" "$output"
if [[ -e "$work/signed.apk" ]]; then echo "Could not safely install verified APK" >&2; exit 1; fi
sha256sum "$output"
