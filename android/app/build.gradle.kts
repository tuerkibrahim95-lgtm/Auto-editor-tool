plugins {
    id("com.android.application")
}

// Versionsnummer: auf GitHub die Nummer des Baus, lokal 1. Google Play nimmt nur steigende Nummern an: Wird die
// Workflow-Datei umbenannt, zählt GitHub wieder ab 1. Dann hier einen festen Betrag addieren.
val build = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
// Play-Upload-Schlüssel nur, wenn er als Datei übergeben wird (GitHub-Secrets, siehe docs/PLAY_STORE.md)
val uploadKeystore: String? = System.getenv("SP_UPLOAD_KEYSTORE")?.takeIf { it.isNotBlank() }

android {
    namespace = "de.schnittplatz.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "de.schnittplatz.app"
        minSdk = 29
        targetSdk = 36
        versionCode = build
        versionName = "1.0.$build"
    }

    signingConfigs {
        // Fester Test-Schlüssel (liegt bewusst im Repo): jede Test-APK installiert sich über die vorige, Projekte bleiben.
        create("test") {
            storeFile = rootProject.file("keystore/test.jks")
            storePassword = "schnittplatz-test"
            keyAlias = "test"
            keyPassword = "schnittplatz-test"
        }
        if (uploadKeystore != null) {
            create("upload") {
                storeFile = file(uploadKeystore)
                storePassword = System.getenv("SP_UPLOAD_STORE_PASSWORD")
                keyAlias = System.getenv("SP_UPLOAD_KEY_ALIAS")
                keyPassword = System.getenv("SP_UPLOAD_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (uploadKeystore != null) "upload" else "test")
        }
        debug {
            signingConfig = signingConfigs.getByName("test")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    assetPacks += listOf(":model")

    androidResources {
        noCompress += listOf("wasm", "onnx", "woff2")
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

// Die Seite kommt aus web/ und wird von tools/prepare_assets.py nach src/main/assets/www gelegt.
val checkAssets by tasks.registering {
    val page = file("src/main/assets/www/index.html")
    val model = rootProject.file("model/src/main/assets/www/asr/manifest.json")
    doLast {
        if (!page.exists() || !model.exists()) {
            throw GradleException("Erst die Inhalte vorbereiten: im Hauptordner des Repos `python tools/prepare_assets.py` ausführen.")
        }
    }
}
tasks.named("preBuild") { dependsOn(checkAssets) }
