#!/usr/bin/env bash
# Builds the signed Android app: android/out/BeybladeRanks-<version>.apk
#
# Needs: Java 17+, aapt2, zipalign, apksigner (Ubuntu: apt install aapt zipalign apksigner), curl, unzip.
# Set KEYSTORE (path) and KEYSTORE_PASS to the app's signing key. Phones only accept an
# update signed with the same key as the installed app, so keep that key safe and private.
set -euo pipefail

VERSION_NAME=1.0.1
VERSION_CODE=2        # raise by 1 for every release
MIN_SDK=26
TARGET_SDK=34

: "${KEYSTORE:?Set KEYSTORE to the signing key file}"
: "${KEYSTORE_PASS:?Set KEYSTORE_PASS to the signing key password}"
export KEYSTORE_PASS

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
tools="${ANDROID_TOOLS_DIR:-$here/.tools}"
out="$here/out"
work="$out/work"

fetch() {  # file, sha256, url
  if [ ! -f "$tools/$1" ]; then
    curl -fsSL -o "$tools/$1.part" "$3"
    mv "$tools/$1.part" "$tools/$1"
  fi
  echo "$2  $tools/$1" | sha256sum -c --quiet
}
mkdir -p "$tools"
# Android 14 framework classes to compile against, and the dex compiler.
fetch android-all.jar 6be2218c6a53fe3c57bc22ebdc723edcb7270a8a6f187545708aa5c0ed813977 \
  https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar
fetch r8.jar badba8e0fd96dc9f41f53a0686f20fc08f1172a9816461fec13b6635b7c883fa \
  https://storage.googleapis.com/r8-releases/raw/8.7.18/r8.jar

rm -rf "$out"
mkdir -p "$work"/{gen,classes,dex,assets/site}

# The current website ships inside the app, so the first start works without internet.
cp -r "$repo/index.html" "$repo/assets" "$repo/data" "$work/assets/site/"

aapt2 compile --dir "$here/res" -o "$work/res.zip"
aapt2 link -o "$work/app.apk" -I "$tools/android-all.jar" --manifest "$here/AndroidManifest.xml" \
  --min-sdk-version $MIN_SDK --target-sdk-version $TARGET_SDK \
  --version-code $VERSION_CODE --version-name $VERSION_NAME \
  --java "$work/gen" -A "$work/assets" "$work/res.zip"

find "$here/src" "$work/gen" -name '*.java' > "$work/sources"
javac -nowarn -Xlint:-options --release 8 -encoding UTF-8 \
  -classpath "$tools/android-all.jar" -d "$work/classes" @"$work/sources"
find "$work/classes" -name '*.class' > "$work/classlist"
# android-all.jar leaves out java.*, so the JDK supplies those classes.
java_home="$(java -XshowSettings:properties -version 2>&1 | sed -n 's/^ *java.home = //p')"
java -cp "$tools/r8.jar" com.android.tools.r8.D8 --release --min-api $MIN_SDK \
  --lib "$java_home" --lib "$tools/android-all.jar" --output "$work/dex" @"$work/classlist"
(cd "$work/dex" && jar --update --no-manifest --file "$work/app.apk" classes.dex)

apk="$out/BeybladeRanks-$VERSION_NAME.apk"
zipalign -p 4 "$work/app.apk" "$apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS "$apk"
rm -f "$apk.idsig"
apksigner verify --verbose "$apk" | head -4
echo "Built $apk"
