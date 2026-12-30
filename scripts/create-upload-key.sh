#!/usr/bin/env bash
# Makes the upload key: the key that signs what is uploaded to Google Play.
# Run it once; Play accepts later uploads only if they are signed with it.
#
#   scripts/create-upload-key.sh [keystore file]
#
# The keystore file (default ~/grow2gether-upload.jks) gets a random
# password, which is kept in the macOS Keychain and never printed or written
# to a file. scripts/build-android-bundle.sh reads it from there.
#
# Keep a copy of the keystore file somewhere safe. To see or copy the
# password: Keychain Access > login > "Grow2gether upload keystore".
set -euo pipefail

keystore="${1:-$HOME/grow2gether-upload.jks}"
alias="upload"
item="Grow2gether upload keystore"

for tool in keytool security openssl; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "This needs $tool, which was not found." >&2
    exit 1
  fi
done
if [[ -e "$keystore" ]]; then
  echo "$keystore already exists. An upload key is made once; nothing was changed." >&2
  exit 1
fi
if security find-generic-password -s "$item" -a "$alias" >/dev/null 2>&1; then
  echo "The Keychain already holds \"$item\", the password of an earlier keystore." >&2
  echo "Nothing was changed. Remove that item first if its keystore is gone for good." >&2
  exit 1
fi

# Letters and digits only, so it needs no quoting anywhere it is handed on.
password="$(openssl rand -hex 24)"

# Through the tool's own command reader, so the password is not in the
# process list.
printf 'add-generic-password -s "%s" -a "%s" -D "keystore password" -j "%s" -w "%s"\n' \
  "$item" "$alias" "Password of $keystore" "$password" | security -i

if ! STORE_PASSWORD="$password" keytool -genkeypair -storetype PKCS12 -keyalg RSA \
  -keysize 2048 -validity 10000 -alias "$alias" -keystore "$keystore" \
  -storepass:env STORE_PASSWORD -dname "CN=Grow2gether" >/dev/null; then
  security delete-generic-password -s "$item" -a "$alias" >/dev/null 2>&1 || true
  echo "The keystore could not be made; nothing was kept." >&2
  exit 1
fi
chmod 600 "$keystore"

echo "Upload key: $keystore"
echo "Its password is in the macOS Keychain as \"$item\"."
STORE_PASSWORD="$password" keytool -list -v -keystore "$keystore" -alias "$alias" \
  -storepass:env STORE_PASSWORD 2>/dev/null | grep -E 'SHA1:|SHA256:' || true
