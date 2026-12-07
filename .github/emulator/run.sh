#!/bin/bash
# Sull'emulatore: installa l'APK, lo apre e controlla che resti aperto. Fallisce se l'app si chiude da sola.
set -u
PKG=io.github.cyberkawaii.kalendar
APK=android/app/build/outputs/apk/release/app-release.apk

pid() { adb shell pidof "$PKG" | tr -d '\r'; }
report() {
  adb logcat -d > logcat.txt
  echo "----- logcat (errors) -----"
  grep -E "FATAL EXCEPTION|AndroidRuntime|has died|Capacitor/Console|E Capacitor" logcat.txt | tail -80
  grep -A40 "FATAL EXCEPTION" logcat.txt | head -120
}

adb install -r "$APK" || exit 1
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity"
sleep 20
[ -n "$(pid)" ] || { echo "RESULT: the app closed right after opening"; report; exit 1; }
sleep 15
[ -n "$(pid)" ] || { echo "RESULT: the app closed by itself after opening"; report; exit 1; }
adb exec-out screencap -p > screen.png
# il widget "Prossimo evento" deve essere tra quelli che il telefono conosce (solo informazione)
adb shell dumpsys appwidget | grep -q "KWidgetProvider" && echo "Widget: registered" || echo "Widget: NOT registered"
echo "RESULT: OK, the app opens and stays open"
report
exit 0
