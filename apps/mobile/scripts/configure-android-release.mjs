import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const androidDir = path.join(projectRoot, "android");
const manifestPath = path.join(androidDir, "app", "src", "main", "AndroidManifest.xml");
const gradlePropsPath = path.join(androidDir, "gradle.properties");
const appGradlePath = path.join(androidDir, "app", "build.gradle");
const proguardPath = path.join(androidDir, "app", "proguard-rules.pro");
const javaPkgDir = path.join(
  androidDir,
  "app",
  "src",
  "main",
  "java",
  "com",
  "tactai",
  "mobile"
);
const mainAppKtPath = path.join(javaPkgDir, "MainApplication.kt");
const keystorePath = path.join(androidDir, "app", "tactai-release.jks");

const version = (process.env.VERSION || "1.1.1").trim();
const versionCodeRaw = Number(process.env.VERSION_CODE || "10101");
if (!Number.isInteger(versionCodeRaw) || versionCodeRaw < 1) {
  throw new Error(`Invalid VERSION_CODE: ${process.env.VERSION_CODE}`);
}
const versionCode = String(versionCodeRaw);
const architectures = (process.env.ANDROID_ARCHITECTURES || "arm64-v8a").trim();

// 1. Patch AndroidManifest.xml so release APKs can talk to local proxy/custom HTTP endpoints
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

// 3. Inject native TactAIHttp React Native module (pure-TCP + local proxy probing, adapted from Numa)
fs.mkdirSync(javaPkgDir, { recursive: true });

const tactAIHttpModuleJava = `package com.tactai.mobile;

import androidx.annotation.NonNull;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.ReadableMapKeySetIterator;
import com.facebook.react.bridge.ReadableType;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class TactAIHttpModule extends ReactContextBaseJavaModule {
  private static final int MAX_BODY_BYTES = 12 * 1024 * 1024;
  private final ExecutorService executor = Executors.newCachedThreadPool();
  private final ConcurrentHashMap<String, ProxySpec> hostProxyCache =
      new ConcurrentHashMap<>();

  public TactAIHttpModule(@NonNull ReactApplicationContext reactContext) {
    super(reactContext);
  }

  @Override
  @NonNull
  public String getName() {
    return "TactAIHttp";
  }

  @Override
  public void invalidate() {
    executor.shutdownNow();
    super.invalidate();
  }

  private static final class ProxySpec {
    final String host;
    final int port;
    final String protocol; // "direct" | "http" | "socks"
    final String label;
    final String transportId;

    ProxySpec(
        String host,
        int port,
        String protocol,
        String label,
        String transportId) {
      this.host = host;
      this.port = port;
      this.protocol = protocol;
      this.label = label;
      this.transportId = transportId;
    }

    boolean isDirect() {
      return "direct".equals(protocol);
    }

    Proxy toJavaProxy() {
      if (isDirect()) {
        return Proxy.NO_PROXY;
      }
      Proxy.Type type =
          "socks".equalsIgnoreCase(protocol) ? Proxy.Type.SOCKS : Proxy.Type.HTTP;
      return new Proxy(type, new InetSocketAddress(host, port));
    }

    String key() {
      return isDirect() ? "direct" : (protocol + ":" + host + ":" + port);
    }
  }

  private static final ProxySpec DIRECT_SPEC =
      new ProxySpec("", 0, "direct", "纯 TCP 直连 (适配 VPN TUN)", "native-direct");

  private static final ProxySpec[] LOCAL_PROXY_PRESETS = new ProxySpec[] {
    new ProxySpec(
        "127.0.0.1", 3066, "http", "Karing 全局代理 (HTTP 127.0.0.1:3066)", "proxy-http-3066"),
    new ProxySpec(
        "127.0.0.1", 3067, "http", "Karing 规则代理 (HTTP 127.0.0.1:3067)", "proxy-http-3067"),
    new ProxySpec(
        "127.0.0.1", 3066, "socks", "Karing 全局代理 (SOCKS5 127.0.0.1:3066)", "proxy-socks-3066"),
    new ProxySpec(
        "127.0.0.1", 7890, "http", "Clash / Mihomo (HTTP 127.0.0.1:7890)", "proxy-http-7890"),
    new ProxySpec(
        "127.0.0.1", 10809, "http", "v2rayNG HTTP (127.0.0.1:10809)", "proxy-http-10809"),
    new ProxySpec(
        "127.0.0.1", 10808, "socks", "v2rayNG SOCKS5 (127.0.0.1:10808)", "proxy-socks-10808"),
    new ProxySpec(
        "127.0.0.1", 2080, "http", "NekoBox HTTP (127.0.0.1:2080)", "proxy-http-2080"),
  };

  private static final class HttpResponsePayload {
    final int status;
    final WritableMap headers;
    final String body;

    HttpResponsePayload(int status, WritableMap headers, String body) {
      this.status = status;
      this.headers = headers;
      this.body = body;
    }
  }

  private static String optString(ReadableMap map, String key, String fallback) {
    if (map == null || !map.hasKey(key) || map.isNull(key)) {
      return fallback;
    }
    if (map.getType(key) == ReadableType.String) {
      String val = map.getString(key);
      return val != null ? val : fallback;
    }
    return fallback;
  }

  private static int optInt(ReadableMap map, String key, int fallback) {
    if (map == null || !map.hasKey(key) || map.isNull(key)) {
      return fallback;
    }
    if (map.getType(key) == ReadableType.Number) {
      return (int) Math.round(map.getDouble(key));
    }
    return fallback;
  }

  private static boolean isPortOpen(String host, int port, int timeoutMs) {
    if (host == null || host.isEmpty() || port <= 0 || port > 65535) {
      return false;
    }
    try (Socket s = new Socket()) {
      s.connect(new InetSocketAddress(host, port), timeoutMs);
      return true;
    } catch (IOException e) {
      return false;
    }
  }

  private static ProxySpec getSystemProxySpec() {
    String host = System.getProperty("https.proxyHost");
    String portStr = System.getProperty("https.proxyPort");
    if (host == null || host.trim().isEmpty()) {
      host = System.getProperty("http.proxyHost");
      portStr = System.getProperty("http.proxyPort");
    }
    if (host == null || host.trim().isEmpty()) {
      return null;
    }
    int port = 8080;
    try {
      if (portStr != null && !portStr.trim().isEmpty()) {
        port = Integer.parseInt(portStr.trim());
      }
    } catch (NumberFormatException ignored) {
      return null;
    }
    if (port < 1 || port > 65535) {
      return null;
    }
    String trimmedHost = host.trim();
    return new ProxySpec(
        trimmedHost,
        port,
        "http",
        "系统代理 (HTTP " + trimmedHost + ":" + port + ")",
        "proxy-system-" + port);
  }

  private static boolean preferProxyFirstForHost(String host) {
    if (host == null) return false;
    String lower = host.toLowerCase(Locale.ROOT);
    return lower.contains("googleapis.com")
        || lower.contains("generativelanguage")
        || lower.contains("openai.com")
        || lower.contains("anthropic.com")
        || lower.contains("openrouter.ai")
        || lower.contains("groq.com");
  }

  private static void addUniqueCandidate(
      List<ProxySpec> target, List<String> seen, ProxySpec spec) {
    if (spec == null) return;
    String k = spec.key();
    if (!seen.contains(k)) {
      seen.add(k);
      target.add(spec);
    }
  }

  private HttpResponsePayload executeHttp(
      String urlStr,
      String method,
      ReadableMap reqHeaders,
      String body,
      int connectTimeout,
      int readTimeout,
      ProxySpec proxySpec)
      throws IOException {
    URL url = new URL(urlStr);
    HttpURLConnection conn = (HttpURLConnection) url.openConnection(proxySpec.toJavaProxy());
    try {
      conn.setInstanceFollowRedirects(true);
      conn.setUseCaches(false);
      conn.setConnectTimeout(Math.max(1000, connectTimeout));
      conn.setReadTimeout(Math.max(2000, readTimeout));
      String upperMethod =
          (method == null || method.trim().isEmpty())
              ? "GET"
              : method.trim().toUpperCase(Locale.ROOT);
      conn.setRequestMethod(upperMethod);

      if (reqHeaders != null) {
        ReadableMapKeySetIterator keys = reqHeaders.keySetIterator();
        while (keys.hasNextKey()) {
          String k = keys.nextKey();
          String v = optString(reqHeaders, k, "");
          if (k != null && !v.isEmpty()) {
            conn.setRequestProperty(k, v);
          }
        }
      }

      // Never call setDoOutput(true) on GET/HEAD (HttpURLConnection turns GET into POST)
      if (body != null
          && !"GET".equals(upperMethod)
          && !"HEAD".equals(upperMethod)) {
        conn.setDoOutput(true);
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = conn.getOutputStream()) {
          os.write(bytes);
          os.flush();
        }
      }

      int status = conn.getResponseCode();
      InputStream is = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
      if (is == null && status >= 400) {
        try {
          is = conn.getInputStream();
        } catch (IOException ignored) {
          is = null;
        }
      }

      String responseBody = "";
      if (is != null) {
        try (InputStream stream = is;
            ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
          byte[] buf = new byte[8192];
          int total = 0;
          int n;
          while ((n = stream.read(buf)) != -1) {
            int allowed = Math.min(n, MAX_BODY_BYTES - total);
            if (allowed > 0) {
              baos.write(buf, 0, allowed);
              total += allowed;
            }
            if (total >= MAX_BODY_BYTES) break;
          }
          responseBody = new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }
      }

      WritableMap respHeaders = Arguments.createMap();
      Map<String, List<String>> rawMap = conn.getHeaderFields();
      if (rawMap != null) {
        for (Map.Entry<String, List<String>> entry : rawMap.entrySet()) {
          String key = entry.getKey();
          List<String> values = entry.getValue();
          if (key == null || values == null || values.isEmpty()) continue;
          StringBuilder sb = new StringBuilder();
          for (String val : values) {
            if (val == null) continue;
            if (sb.length() > 0) sb.append(", ");
            sb.append(val);
          }
          respHeaders.putString(key.toLowerCase(Locale.ROOT), sb.toString());
        }
      }

      return new HttpResponsePayload(status, respHeaders, responseBody);
    } finally {
      conn.disconnect();
    }
  }

  @ReactMethod
  public void request(ReadableMap options, Promise promise) {
    String urlStr = optString(options, "url", "").trim();
    if (urlStr.isEmpty()) {
      promise.reject("E_INVALID_URL", "Missing url parameter");
      return;
    }
    String method = optString(options, "method", "GET");
    ReadableMap reqHeaders =
        options.hasKey("headers") && options.getType("headers") == ReadableType.Map
            ? options.getMap("headers")
            : null;
    String body =
        options.hasKey("body") && !options.isNull("body") && options.getType("body") == ReadableType.String
            ? options.getString("body")
            : null;
    int connectTimeout = optInt(options, "connectTimeout", 10000);
    int readTimeout = optInt(options, "readTimeout", 120000);

    String proxyMode = optString(options, "proxyMode", "auto");
    String customHost = optString(options, "proxyHost", "127.0.0.1");
    int customPort = optInt(options, "proxyPort", 3066);
    String customType = optString(options, "proxyType", "http");

    executor.execute(
        () -> {
          try {
            URL parsed = new URL(urlStr);
            String host = parsed.getHost() == null ? "" : parsed.getHost();
            List<ProxySpec> candidates = new ArrayList<>();
            List<String> seen = new ArrayList<>();

            if ("direct".equalsIgnoreCase(proxyMode)) {
              addUniqueCandidate(candidates, seen, DIRECT_SPEC);
            } else if ("custom".equalsIgnoreCase(proxyMode)) {
              String pHost =
                  (customHost != null && !customHost.trim().isEmpty())
                      ? customHost.trim()
                      : "127.0.0.1";
              String pProto =
                  "socks".equalsIgnoreCase(customType) ? "socks" : "http";
              addUniqueCandidate(
                  candidates,
                  seen,
                  new ProxySpec(
                      pHost,
                      customPort,
                      pProto,
                      "自定义代理 (" + pProto.toUpperCase(Locale.ROOT) + " " + pHost + ":" + customPort + ")",
                      "proxy-custom-" + pProto + "-" + customPort));
              addUniqueCandidate(candidates, seen, DIRECT_SPEC);
            } else {
              ProxySpec cached = hostProxyCache.get(host);
              if (cached != null) {
                if (cached.isDirect() || isPortOpen(cached.host, cached.port, 200)) {
                  addUniqueCandidate(candidates, seen, cached);
                } else {
                  hostProxyCache.remove(host);
                }
              }

              List<ProxySpec> openProxies = new ArrayList<>();
              ProxySpec sysProxy = getSystemProxySpec();
              if (sysProxy != null && isPortOpen(sysProxy.host, sysProxy.port, 200)) {
                openProxies.add(sysProxy);
              }
              for (ProxySpec preset : LOCAL_PROXY_PRESETS) {
                if (isPortOpen(preset.host, preset.port, 200)) {
                  openProxies.add(preset);
                }
              }

              if (preferProxyFirstForHost(host)) {
                for (ProxySpec p : openProxies) {
                  addUniqueCandidate(candidates, seen, p);
                }
                addUniqueCandidate(candidates, seen, DIRECT_SPEC);
              } else {
                addUniqueCandidate(candidates, seen, DIRECT_SPEC);
                for (ProxySpec p : openProxies) {
                  addUniqueCandidate(candidates, seen, p);
                }
              }
            }

            IOException lastErr = null;
            boolean multiCandidate = candidates.size() > 1;
            for (ProxySpec spec : candidates) {
              int effectiveConnectTimeout =
                  multiCandidate && !spec.isDirect()
                      ? Math.min(connectTimeout, 6000)
                      : (multiCandidate ? Math.min(connectTimeout, 5000) : connectTimeout);
              try {
                HttpResponsePayload payload =
                    executeHttp(
                        urlStr,
                        method,
                        reqHeaders,
                        body,
                        effectiveConnectTimeout,
                        readTimeout,
                        spec);
                if ("auto".equalsIgnoreCase(proxyMode)) {
                  hostProxyCache.put(host, spec);
                }
                WritableMap res = Arguments.createMap();
                res.putInt("status", payload.status);
                res.putMap("headers", payload.headers);
                res.putString("body", payload.body);
                res.putString("transport", spec.transportId);
                promise.resolve(res);
                return;
              } catch (IOException err) {
                lastErr = err;
                ProxySpec cached = hostProxyCache.get(host);
                if (cached != null && cached.key().equals(spec.key())) {
                  hostProxyCache.remove(host);
                }
              }
            }

            String errDetail =
                lastErr != null
                    ? (lastErr.getClass().getSimpleName() + ": " + lastErr.getMessage())
                    : "All transport channels failed";
            promise.reject("E_NETWORK", errDetail, lastErr);
          } catch (Exception e) {
            promise.reject("E_NETWORK", e.getClass().getSimpleName() + ": " + e.getMessage(), e);
          }
        });
  }

  @ReactMethod
  public void diagnose(ReadableMap options, Promise promise) {
    String urlStr = optString(options, "url", "").trim();
    if (urlStr.isEmpty()) {
      promise.reject("E_INVALID_URL", "Missing url parameter");
      return;
    }
    ReadableMap reqHeaders =
        options.hasKey("headers") && options.getType("headers") == ReadableType.Map
            ? options.getMap("headers")
            : null;
    String proxyMode = optString(options, "proxyMode", "auto");
    String customHost = optString(options, "proxyHost", "127.0.0.1");
    int customPort = optInt(options, "proxyPort", 3066);
    String customType = optString(options, "proxyType", "http");

    executor.execute(
        () -> {
          try {
            URL parsed = new URL(urlStr);
            String host = parsed.getHost() == null ? "" : parsed.getHost();
            List<ProxySpec> probes = new ArrayList<>();
            List<String> seen = new ArrayList<>();

            addUniqueCandidate(probes, seen, DIRECT_SPEC);
            if ("custom".equalsIgnoreCase(proxyMode)) {
              String pHost =
                  (customHost != null && !customHost.trim().isEmpty())
                      ? customHost.trim()
                      : "127.0.0.1";
              String pProto =
                  "socks".equalsIgnoreCase(customType) ? "socks" : "http";
              addUniqueCandidate(
                  probes,
                  seen,
                  new ProxySpec(
                      pHost,
                      customPort,
                      pProto,
                      "自定义代理 (" + pProto.toUpperCase(Locale.ROOT) + " " + pHost + ":" + customPort + ")",
                      "proxy-custom-" + pProto + "-" + customPort));
            }
            ProxySpec sysProxy = getSystemProxySpec();
            if (sysProxy != null) {
              addUniqueCandidate(probes, seen, sysProxy);
            }
            for (ProxySpec preset : LOCAL_PROXY_PRESETS) {
              addUniqueCandidate(probes, seen, preset);
            }

            WritableArray steps = Arguments.createArray();
            boolean anyGeoBlocked = false;
            WritableMap recommendedProxy = null;
            ProxySpec firstWinner = null;

            for (ProxySpec spec : probes) {
              long t0 = System.currentTimeMillis();
              WritableMap step = Arguments.createMap();
              step.putString("channel", spec.label);

              if (!spec.isDirect()) {
                boolean open = isPortOpen(spec.host, spec.port, 200);
                step.putBoolean("portOpen", open);
                if (!open) {
                  step.putBoolean("ok", false);
                  step.putInt("elapsedMs", (int) Math.max(0, System.currentTimeMillis() - t0));
                  step.putString("detail", "本机端口未监听");
                  steps.pushMap(step);
                  continue;
                }
              }

              try {
                HttpResponsePayload payload =
                    executeHttp(urlStr, "GET", reqHeaders, null, 5000, 8000, spec);
                int elapsedMs = (int) Math.max(0, System.currentTimeMillis() - t0);
                String lowerBody =
                    payload.body == null ? "" : payload.body.toLowerCase(Locale.ROOT);
                boolean geoBlocked =
                    lowerBody.contains("user location is not supported")
                        || lowerBody.contains("location is not supported");
                if (geoBlocked) anyGeoBlocked = true;

                boolean statusReachable =
                    (payload.status >= 200 && payload.status < 300)
                        || payload.status == 401
                        || payload.status == 403;
                boolean stepOk = !geoBlocked && statusReachable;

                step.putBoolean("ok", stepOk);
                step.putInt("status", payload.status);
                step.putInt("elapsedMs", elapsedMs);
                if (geoBlocked) {
                  step.putBoolean("geoBlocked", true);
                  step.putString(
                      "detail",
                      "HTTP " + payload.status + " 触发 Google 地区限制 (请换日本、美国或新加坡节点)");
                } else if (stepOk) {
                  if (payload.status == 401 || payload.status == 403) {
                    step.putString(
                        "detail",
                        "HTTP " + payload.status + " 网络已通（API Key 未填或鉴权未过）");
                  } else {
                    step.putString("detail", "HTTP " + payload.status + " 连通正常");
                  }
                  if (firstWinner == null) {
                    firstWinner = spec;
                  }
                  if (recommendedProxy == null && !spec.isDirect()) {
                    recommendedProxy = Arguments.createMap();
                    recommendedProxy.putString("host", spec.host);
                    recommendedProxy.putInt("port", spec.port);
                    recommendedProxy.putString("protocol", spec.protocol);
                    recommendedProxy.putString("label", spec.label);
                  }
                } else {
                  step.putString("detail", "HTTP " + payload.status + " 响应异常");
                }
              } catch (IOException err) {
                int elapsedMs = (int) Math.max(0, System.currentTimeMillis() - t0);
                step.putBoolean("ok", false);
                step.putInt("elapsedMs", elapsedMs);
                step.putString(
                    "detail",
                    "连接失败: " + err.getClass().getSimpleName() + " (" + err.getMessage() + ")");
              }
              steps.pushMap(step);
            }

            if (firstWinner != null) {
              hostProxyCache.put(host, firstWinner);
            }

            WritableMap result = Arguments.createMap();
            result.putArray("steps", steps);
            result.putBoolean("geoBlocked", anyGeoBlocked);
            if (recommendedProxy != null) {
              result.putMap("recommendedProxy", recommendedProxy);
            }
            promise.resolve(result);
          } catch (Exception e) {
            promise.reject("E_DIAGNOSE", e.getClass().getSimpleName() + ": " + e.getMessage(), e);
          }
        });
  }
}
`;

const tactAIHttpPackageJava = `package com.tactai.mobile;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.facebook.react.BaseReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.module.model.ReactModuleInfo;
import com.facebook.react.module.model.ReactModuleInfoProvider;
import java.util.HashMap;
import java.util.Map;

public class TactAIHttpPackage extends BaseReactPackage {
  @Nullable
  @Override
  public NativeModule getModule(
      @NonNull String name, @NonNull ReactApplicationContext reactContext) {
    if ("TactAIHttp".equals(name)) {
      return new TactAIHttpModule(reactContext);
    }
    return null;
  }

  @NonNull
  @Override
  public ReactModuleInfoProvider getReactModuleInfoProvider() {
    return () -> {
      Map<String, ReactModuleInfo> map = new HashMap<>();
      map.put(
          "TactAIHttp",
          new ReactModuleInfo(
              "TactAIHttp",
              TactAIHttpModule.class.getName(),
              false,
              false,
              false,
              false));
      return map;
    };
  }
}
`;

fs.writeFileSync(path.join(javaPkgDir, "TactAIHttpModule.java"), tactAIHttpModuleJava);
fs.writeFileSync(path.join(javaPkgDir, "TactAIHttpPackage.java"), tactAIHttpPackageJava);

// Register TactAIHttpPackage in MainApplication.kt
if (!fs.existsSync(mainAppKtPath)) {
  throw new Error(`Could not find MainApplication.kt at ${mainAppKtPath}`);
}
let mainAppKt = fs.readFileSync(mainAppKtPath, "utf8");
if (!mainAppKt.includes("TactAIHttpPackage()")) {
  const pkgPattern = /(PackageList\(this\)\.packages\.apply\s*\{)/;
  if (!pkgPattern.test(mainAppKt)) {
    throw new Error("Could not find PackageList(this).packages.apply block in MainApplication.kt");
  }
  mainAppKt = mainAppKt.replace(pkgPattern, "$1\n          add(TactAIHttpPackage())");
  fs.writeFileSync(mainAppKtPath, mainAppKt);
}

// Preserve TactAIHttpModule / TactAIHttpPackage under R8 release minification
if (fs.existsSync(proguardPath)) {
  let proguard = fs.readFileSync(proguardPath, "utf8");
  const keepRule = "-keep class com.tactai.mobile.** { *; }";
  if (!proguard.includes(keepRule)) {
    proguard += `\n# TactAI native HTTP proxy module\n${keepRule}\n`;
    fs.writeFileSync(proguardPath, proguard);
  }
}

// 4. Patch android/app/build.gradle version and optional release keystore signing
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
            storeFile file('tactai-release.jks')
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }`;

  if (!/signingConfigs\s*\{[\s\S]*?tactai-release\.jks/.test(appGradle)) {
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
console.log(
  `Configured Android release build: version=${version} versionCode=${versionCode} arch=${architectures} nativeHttp=TactAIHttp`
);
console.log(`SIGNING_MODE=${signingMode}`);
