#!/bin/sh
# Builds the Android app on Ubuntu or Debian:
#   sudo apt install default-jdk-headless aapt apksigner zipalign dalvik-exchange libandroid-23-java
#   KEYSTORE=/path/airdrums.jks KEYPASS=... sh android/build.sh
# Without KEYSTORE it signs with a throwaway test key.
set -e
cd "$(dirname "$0")"; SDK=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}; O=../dist/android; rm -rf $O; mkdir -p $O/classes $O/assets
cp -r ../app $O/assets/app; cp ../CREDITS.md $O/assets/app/CREDITS.txt
javac -nowarn -source 8 -target 8 -bootclasspath "$SDK" -d $O/classes src/com/eyadzein/airdrums/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=$O/classes.dex $O/classes
# Game files that are already compressed are stored as they are
aapt package -f -M AndroidManifest.xml -S res -A $O/assets -I "$SDK" -0 mp3 -0 webp -0 woff2 -F $O/raw.apk
(cd $O && aapt add raw.apk classes.dex >/dev/null)
zipalign -f 4 $O/raw.apk $O/aligned.apk
if [ -z "$KEYSTORE" ]; then KEYSTORE=$O/test.jks; KEYPASS=testkey; keytool -genkeypair -keystore $KEYSTORE -storepass $KEYPASS -keypass $KEYPASS -alias airdrums -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Air Drums test" >/dev/null 2>&1; fi
export KEYPASS; apksigner sign --ks "$KEYSTORE" --ks-key-alias airdrums --ks-pass env:KEYPASS --out ../dist/AirDrums-Android-1.5.apk $O/aligned.apk
apksigner verify --verbose ../dist/AirDrums-Android-1.5.apk | head -5
