plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "es.primeplug.vending"
    compileSdk = 35

    defaultConfig {
        applicationId = "es.primeplug.vending"
        minSdk = 24
        // La placa lleva Android 11 (API 30)
        targetSdk = 30
        versionCode = 18
        versionName = "0.7.0"
    }

    // Llave de depuración fija: así cada APK nuevo se instala encima del anterior
    // sin tener que desinstalar (y sin perder productos ni ventas guardados).
    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // Acceso a /dev/ttyS* (motores y Nayax) desde la app
    implementation("com.licheedev:android-serialport:2.1.4")
    // Codigo QR del enlace de resenas
    implementation("com.google.zxing:core:3.5.3")

    testImplementation("junit:junit:4.13.2")
    // org.json real para los tests (en Android ya viene incluido)
    testImplementation("org.json:json:20240303")
}
