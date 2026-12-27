plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "app.hearth.widgets"
    // 36: the stable Health Connect library needs it (the app still targets 35).
    compileSdk = 36

    defaultConfig {
        applicationId = "app.hearth.widgets"
        // Android 12+: rounded widget corners and the S24 Ultra's Android 14/15 are the target.
        minSdk = 31
        targetSdk = 35
        // CI sets the build number so each APK installs over the last.
        versionCode = (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 0) + 100
        versionName = "2.0." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }

    // The release key lives outside the repo: CI decodes it from a secret into HEARTH_KEYSTORE_FILE.
    // One stable key means every update installs over the last, and the site can vouch for the app.
    val keystore = System.getenv("HEARTH_KEYSTORE_FILE")?.let { file(it) }?.takeIf { it.exists() }
    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = keystore
            storePassword = System.getenv("HEARTH_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("HEARTH_KEY_ALIAS") ?: "hearth"
            keyPassword = System.getenv("HEARTH_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            if (keystore != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
    testOptions { unitTests.isReturnDefaultValues = true }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.glance:glance-appwidget:1.1.1")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    // Reads steps, sleep, heart rate and workouts that Zepp (Amazfit) and other apps write to Health Connect.
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("androidx.security:security-crypto:1.1.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Opens Hearth full-screen in Chrome (a Trusted Web Activity): the whole app, same speed as the web.
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
