#!/usr/bin/env bash
# Richtet einen Android-Emulator ein und wartet, bis er benutzbar ist (docs/ABNAHME.md, E13). Für den Workflow
# .github/workflows/geraet.yml; am eigenen Rechner geht er mit einem installierten Android SDK ebenso.
#   SP_ANDROID_BILD  Android-Fassung des Geräts (Vorgabe: Android 15 mit Google-Diensten; bringt eine Kamera-App mit)
#   SP_AUSGABE       Ordner für die Protokolle
#   SP_GRAFIK        womit der Emulator zeichnet (Schalter -gpu). Ohne Grafikkarte sind das verschiedene Rechenwege; siehe geraet.yml
# Die Pakete lädt sdkmanager von Google und prüft dabei ihre Prüfsummen selbst.
set -euo pipefail
BILD="${SP_ANDROID_BILD:-system-images;android-35;google_apis;x86_64}"
GRAFIK="${SP_GRAFIK:-swiftshader_indirect}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?ANDROID_HOME fehlt}}"
AUS="${SP_AUSGABE:-/tmp}"
WERKZEUG="$SDK/cmdline-tools/latest/bin"
export ANDROID_USER_HOME="$HOME/.android" ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME" "$AUS"

(yes || true) | "$WERKZEUG/sdkmanager" --licenses > /dev/null 2>&1 || true
for versuch in 1 2 3; do
  if "$WERKZEUG/sdkmanager" --install emulator platform-tools "$BILD" > "$AUS/sdkmanager.log" 2>&1; then break; fi
  echo "Android-Pakete: Versuch $versuch hat nicht geklappt."
  [ "$versuch" = 3 ] && { tail -20 "$AUS/sdkmanager.log"; exit 1; }
  sleep 20
done

echo no | "$WERKZEUG/avdmanager" create avd --name handy --package "$BILD" --device pixel_6 --force > "$AUS/avd.log" 2>&1
# Ein Handy der Mittelklasse: 4 GB Arbeitsspeicher. Beide Kameras liefern ein Testbild.
cat >> "$ANDROID_AVD_HOME/handy.avd/config.ini" <<'INI'
hw.ramSize=4096
hw.camera.back=emulated
hw.camera.front=emulated
disk.dataPartition.size=6G
INI

# Ohne HardwareDecoder: Der Emulator entschlüsselt H.264 sonst auf dem Rechner davor und verschluckt sich dabei („no frame!“,
# danach steht er still). So nimmt Android seinen eigenen Dekoder, wie ein Handy ohne Hardware dafür.
echo "Emulator $("$SDK/emulator/emulator" -version 2> /dev/null | sed -n 's/.*version \([0-9.]*\).*/\1/p' | head -1), Grafik: $GRAFIK"
nohup "$SDK/emulator/emulator" -avd handy -no-window -no-audio -no-boot-anim -no-snapshot -gpu "$GRAFIK" \
  -feature -HardwareDecoder -camera-back emulated -camera-front emulated > "$AUS/emulator.log" 2>&1 &
export PATH="$SDK/platform-tools:$PATH"
timeout 300 adb wait-for-device
for _ in $(seq 1 180); do
  if [ "$(adb shell getprop sys.boot_completed 2> /dev/null | tr -d '\r')" = 1 ]; then
    adb shell input keyevent 82 > /dev/null 2>&1 || true      # Sperrbildschirm weg
    # Gleich nach dem Hochfahren arbeitet Android noch viel; der Startbildschirm meldet dann „reagiert nicht“ und legt seinen
    # Dialog über alles. Solche Dialoge fremder Apps ausblenden und warten, bis es ruhiger wird.
    adb shell settings put global hide_error_dialogs 1 || true
    for _ in $(seq 1 30); do
      last=$(adb shell cat /proc/loadavg | cut -d' ' -f1 | cut -d. -f1)
      [ "${last:-99}" -lt 4 ] && break
      sleep 3
    done
    echo "Android $(adb shell getprop ro.build.version.release | tr -d '\r') läuft nach $SECONDS s, WebView $(adb shell dumpsys webviewupdate | sed -n 's/.*Current WebView package.*: (\(.*\)).*/\1/p' | tr -d '\r')"
    exit 0
  fi
  sleep 2
done
echo "Der Emulator ist nicht hochgefahren."; tail -30 "$AUS/emulator.log"; exit 1
