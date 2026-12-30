import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const androidDir = path.join(projectRoot, "android");
const manifestPath = path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
const gradlePropsPath = path.join(androidDir, "gradle.properties");
const appGradlePath = path.join(androidDir, "app", "build.gradle");
const keystorePath = path.join(androidDir, "app", "dealforge-release.jks");

const version = (process.env.VERSION || "1.0.0").trim();
const versionCodeRaw = Number(process.env.VERSION_CODE || "10000");
if (!Number.isInteger(versionCodeRaw) || versionCodeRaw < 1) {
  throw new Error(`Invalid VERSION_CODE: ${process.env.VERSION_CODE}`);
}
const versionCode = String(versionCodeRaw);
const architectures = (process.env.ANDROID_ARCHITECTURES || "arm64-v8a").trim();

// 1. Patch AndroidManifest.xml so release APKs can talk to local LAN http://<ip>:3001 backends
let manifest = fs.readFileSync(manifestPath, "utf8");
manifest = manifest.replace(/<application\b([^>]*)>/, (full, attrs) => {
  if (/\bandroid:usesCleartextTraffic=/.test(attrs)) {
    return `<application${attrs.replace(
      /\bandroid:usesCleartextTraffic="[^"]*"/,
      'android:usesCleartextTraffic="true"'
    )}>`;
  }
  return `<application${attrs} android:usesCleartextTraffic="true">`;
});
fs.writeFileSync(manifestPath, manifest);

// 2. Patch gradle.properties for CI architecture selection and JVM heap headroom
let props = fs.readFileSync(gradlePropsPath, "utf8");
if (/^reactNativeArchitectures=/m.test(props)) {
  props = props.replace(
    /^reactNativeArchitectures=.*/m,
    `reactNativeArchitectures=${architectures}`
  );
} else {
  props += `\nreactNativeArchitectures=${architectures}\n`;
}

if (/^org\.gradle\.jvmargs=/m.test(props)) {
  props = props.replace(
    /^org\.gradle\.jvmargs=.*/m,
    "org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m"
  );
} else {
  props += "\norg.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m\n";
}
fs.writeFileSync(gradlePropsPath, props);

// 3. Patch android/app/build.gradle version and optional release keystore signing
let appGradle = fs.readFileSync(appGradlePath, "utf8");
appGradle = appGradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);

const ksBase64 = (process.env.ANDROID_KEYSTORE_BASE64 || "").trim();
const ksPass = process.env.ANDROID_KEYSTORE_PASSWORD || "";
const keyAlias = process.env.ANDROID_KEY_ALIAS || "";
const keyPass = process.env.ANDROID_KEY_PASSWORD || "";
const hasReleaseKeystore = Boolean(ksBase64 && ksPass && keyAlias && keyPass);

let signingMode = "default_keystore";
if (hasReleaseKeystore) {
  fs.writeFileSync(keystorePath, Buffer.from(ksBase64, "base64"));

  const releaseSigningBlock = `        release {
            storeFile file('dealforge-release.jks')
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }`;

  if (!/signingConfigs\s*\{[\s\S]*?dealforge-release\.jks/.test(appGradle)) {
    const inserted = appGradle.replace(
      /(signingConfigs\s*\{)/,
      `$1\n${releaseSigningBlock}`
    );
    if (inserted === appGradle) {
      throw new Error("Could not find signingConfigs block in android/app/build.gradle");
    }
    appGradle = inserted;
  }

  const releaseTypePattern =
    /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/;
  if (releaseTypePattern.test(appGradle)) {
    appGradle = appGradle.replace(
      releaseTypePattern,
      "$1signingConfig signingConfigs.release"
    );
  } else if (!/signingConfig\s+signingConfigs\.release/.test(appGradle)) {
    const fallbackPattern = /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)/;
    if (!fallbackPattern.test(appGradle)) {
      throw new Error("Could not find release block in android/app/build.gradle");
    }
    appGradle = appGradle.replace(
      fallbackPattern,
      "$1\n            signingConfig signingConfigs.release"
    );
  }

  signingMode = "release_keystore";
}

fs.writeFileSync(appGradlePath, appGradle);
console.log(`Configured Android release build: version=${version} versionCode=${versionCode} arch=${architectures}`);
console.log(`SIGNING_MODE=${signingMode}`);
