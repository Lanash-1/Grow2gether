#!/usr/bin/env bash
# Builds the signed app bundle (.aab) to upload to Google Play.
#
#   scripts/build-android-bundle.sh <keystore file> [key alias]
#
# The keystore holds the upload key. Make one once, and keep it and its
# password safe: Play accepts later uploads only if they are signed with it.
#
#   keytool -genkeypair -v -storetype PKCS12 -keyalg RSA -keysize 2048 \
#     -validity 10000 -alias upload -keystore ~/grow2gether-upload.jks
#
# The passwords are asked for here and handed to the build in its
# environment. They are not written anywhere and do not show in the command.
set -euo pipefail

cd "$(dirname "$0")/.."

keystore="${1:-}"
alias="${2:-upload}"
if [[ -z "$keystore" || ! -f "$keystore" ]]; then
  echo "Give the keystore file: scripts/build-android-bundle.sh <keystore file> [key alias]" >&2
  exit 1
fi
keystore="$(cd "$(dirname "$keystore")" && pwd)/$(basename "$keystore")"

if [[ ! -f google-services.json ]]; then
  echo "Note: google-services.json is missing, so this build cannot receive pushes." >&2
fi
# Build with the release values, whatever .env.local says on this machine:
# what is already in the environment wins over every .env file.
set -a
# shellcheck disable=SC1091
[[ -f .env.production ]] && source .env.production
# shellcheck disable=SC1091
[[ -f .env.production.local ]] && source .env.production.local
set +a
if [[ "${EXPO_PUBLIC_WEB_URL:-}" != https://* ]]; then
  echo "Note: EXPO_PUBLIC_WEB_URL is not an https address, so invite links made in this" >&2
  echo "      build will not open the web app. Set it in .env.production." >&2
fi

read -r -s -p "Keystore password: " store_password; echo
read -r -s -p "Key password (Enter if the same): " key_password; echo
key_password="${key_password:-$store_password}"

: "${ANDROID_HOME:=$HOME/Library/Android/sdk}"
export ANDROID_HOME
if [[ -z "${JAVA_HOME:-}" ]] && [[ -x /usr/libexec/java_home ]]; then
  JAVA_HOME="$(/usr/libexec/java_home -v 17)"
  export JAVA_HOME
fi

# Bring the native project in line with app.json (version, icons, permissions).
npx expo prebuild --platform android

cd android
env \
  "ORG_GRADLE_PROJECT_android.injected.signing.store.file=$keystore" \
  "ORG_GRADLE_PROJECT_android.injected.signing.store.password=$store_password" \
  "ORG_GRADLE_PROJECT_android.injected.signing.key.alias=$alias" \
  "ORG_GRADLE_PROJECT_android.injected.signing.key.password=$key_password" \
  NODE_ENV=production \
  ./gradlew bundleRelease

bundle="app/build/outputs/bundle/release/app-release.aab"
echo
echo "Bundle: $(pwd)/$bundle"
echo "Signed with:"
STORE_PASSWORD="$store_password" keytool -list -v -keystore "$keystore" -alias "$alias" \
  -storepass:env STORE_PASSWORD 2>/dev/null | grep -E 'SHA1:|SHA256:' || true
