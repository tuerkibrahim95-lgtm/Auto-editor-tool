// Sprachmodell (Whisper small, rund 260 MB) als Asset Pack: Google Play erlaubt im Basis-Modul nur 200 MB.
// "install-time" heißt: Play installiert es zusammen mit der App, und die App liest es wie normale Assets.
// Inhalt: src/main/assets/www/asr/ – legt tools/prepare_assets.py an (nicht im Git).
plugins {
    id("com.android.asset-pack")
}

assetPack {
    packName.set("model")
    dynamicDelivery {
        deliveryType.set("install-time")
    }
}
