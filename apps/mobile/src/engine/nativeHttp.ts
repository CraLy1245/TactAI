import { NativeModules, Platform } from "react-native";
import {
  DEFAULT_NETWORK_PROXY,
  type AIConfig,
  type NetworkDiagnosticReport,
  type NetworkDiagnosticStep,
  type NetworkProxySettings,
} from "../types";

interface TactAIHttpNativeModule {
  request: (opts: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
    connectTimeout?: number;
    readTimeout?: number;
    proxyMode?: "auto" | "custom" | "direct";
    proxyHost?: string;
    proxyPort?: number;
    proxyType?: "http" | "socks";
  }) => Promise<{
    status: number;
    headers?: Record<string, string>;
    body: string;
    transport?: string;
  }>;
  diagnose: (opts: {
    url: string;
    headers?: Record<string, string>;
    proxyMode?: "auto" | "custom" | "direct";
    proxyHost?: string;
    proxyPort?: number;
    proxyType?: "http" | "socks";
  }) => Promise<{
    steps: NetworkDiagnosticStep[];
    geoBlocked?: boolean;
    recommendedProxy?: {
      host: string;
      port: number;
      protocol: "http" | "socks";
      label: string;
    };
  }>;
}

export interface HttpResponseLike {
  ok: boolean;
  status: number;
  headers: Record<string, string>;
  body: string;
  transport: string;
}

let activeNetworkProxy: NetworkProxySettings = { ...DEFAULT_NETWORK_PROXY };

export function sanitizeNetworkProxy(val: unknown): NetworkProxySettings {
  if (!val || typeof val !== "object") {
    return { ...DEFAULT_NETWORK_PROXY };
  }
  const obj = val as Partial<NetworkProxySettings>;
  const mode =
    obj.mode === "custom" || obj.mode === "direct" ? obj.mode : "auto";
  const host =
    typeof obj.host === "string" && obj.host.trim()
      ? obj.host.trim()
      : "127.0.0.1";
  const portNum = Number(obj.port);
  const port =
    Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535
      ? portNum
      : 3066;
  const protocol = obj.protocol === "socks" ? "socks" : "http";
  return { mode, host, port, protocol };
}

export function setActiveNetworkProxy(settings?: NetworkProxySettings): void {
  if (!settings) return;
  activeNetworkProxy = sanitizeNetworkProxy(settings);
}

export function getActiveNetworkProxy(): NetworkProxySettings {
  return { ...activeNetworkProxy };
}

function getNativeHttp(): TactAIHttpNativeModule | null {
  if (Platform.OS !== "android") return null;
  const mod = (NativeModules?.TactAIHttp || NativeModules?.DealForgeHttp) as
    | TactAIHttpNativeModule
    | undefined;
  if (mod && typeof mod.request === "function") {
    return mod;
  }
  return null;
}

export function isNativeProxyAvailable(): boolean {
  return Boolean(getNativeHttp());
}

export function normalizeGeminiRootUrl(baseUrl?: string): string {
  const raw = (baseUrl || "").trim();
  const fallback = "https://generativelanguage.googleapis.com";
  if (!raw) return fallback;
  return raw
    .replace(/\/+$/, "")
    .replace(/\/v1beta\/interactions$/i, "")
    .replace(/\/v1\/interactions$/i, "")
    .replace(/\/v1beta\/models(\/.*)?$/i, "")
    .replace(/\/v1\/models(\/.*)?$/i, "")
    .replace(/\/v1beta\/openai(\/.*)?$/i, "")
    .replace(/\/v1\/openai(\/.*)?$/i, "")
    .replace(/\/v1beta$/i, "")
    .replace(/\/v1$/i, "")
    .replace(/\/+$/, "") || fallback;
}

export function buildGeminiInteractionsUrl(baseUrl?: string): string {
  return `${normalizeGeminiRootUrl(baseUrl)}/v1beta/interactions`;
}

export function buildGeminiModelsUrl(baseUrl?: string): string {
  return `${normalizeGeminiRootUrl(baseUrl)}/v1beta/models`;
}

export function mapHttpErrorMessage(status: number, bodyText: string): string {
  const lower = bodyText.toLowerCase();
  if (
    lower.includes("user location is not supported") ||
    lower.includes("location is not supported")
  ) {
    return "当前代理节点触发 Google 地区限制，请在代理软件切换日本、美国或新加坡节点";
  }
  if (status === 401 || status === 403) {
    return `鉴权失败 (HTTP ${status})，请检查 Gemini API Key 是否正确或已启用权限`;
  }
  if (status === 404) {
    return `接口或模型不存在 (HTTP 404)，请检查 Base URL 与模型名`;
  }
  if (status === 429) {
    return "请求过于频繁或配额已用完 (HTTP 429)，请稍后重试或切换快速模型";
  }
  try {
    const parsed = JSON.parse(bodyText) as {
      error?: { message?: string } | string;
    };
    const msg =
      typeof parsed?.error === "string"
        ? parsed.error
        : parsed?.error?.message;
    if (msg) {
      return `HTTP ${status}: ${msg}`;
    }
  } catch {
    // ignore JSON parse error
  }
  return `请求失败 (HTTP ${status})`;
}

export async function resilientHttpRequest(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  connectTimeout?: number;
  readTimeout?: number;
  proxySettings?: NetworkProxySettings;
}): Promise<HttpResponseLike> {
  const method = (options.method || "GET").toUpperCase();
  const headers = options.headers || {};
  const proxy = options.proxySettings
    ? sanitizeNetworkProxy(options.proxySettings)
    : activeNetworkProxy;

  const nativeHttp = getNativeHttp();
  if (nativeHttp) {
    const res = await nativeHttp.request({
      url: options.url,
      method,
      headers,
      ...(typeof options.body === "string" ? { body: options.body } : {}),
      connectTimeout: options.connectTimeout ?? 10000,
      readTimeout: options.readTimeout ?? 120000,
      proxyMode: proxy.mode,
      proxyHost: proxy.host,
      proxyPort: proxy.port,
      proxyType: proxy.protocol,
    });
    const status = res.status || 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: res.headers || {},
      body: res.body || "",
      transport: res.transport || "native",
    };
  }

  // Fallback for Web preview / Expo Go where TactAIHttpModule is not bundled
  const controller = new AbortController();
  const timeoutMs = options.readTimeout ?? 60000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(options.url, {
      method,
      headers,
      body:
        method !== "GET" && method !== "HEAD" ? options.body : undefined,
      signal: controller.signal,
    });
    const text = await resp.text().catch(() => "");
    const respHeaders: Record<string, string> = {};
    resp.headers.forEach((v, k) => {
      respHeaders[k.toLowerCase()] = v;
    });
    return {
      ok: resp.ok,
      status: resp.status,
      headers: respHeaders,
      body: text,
      transport: Platform.OS === "web" ? "web-fetch" : "rn-fetch",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function diagnoseGeminiNetwork(
  aiConfig: AIConfig,
  proxySettings: NetworkProxySettings = activeNetworkProxy
): Promise<NetworkDiagnosticReport> {
  const targetUrl = buildGeminiModelsUrl(aiConfig.baseUrl);
  const headers: Record<string, string> = {};
  if (aiConfig.apiKey.trim()) {
    headers["x-goog-api-key"] = aiConfig.apiKey.trim();
  }

  const nativeHttp = getNativeHttp();
  if (nativeHttp && typeof nativeHttp.diagnose === "function") {
    try {
      const nativeDiag = await nativeHttp.diagnose({
        url: targetUrl,
        headers,
        proxyMode: proxySettings.mode,
        proxyHost: proxySettings.host,
        proxyPort: proxySettings.port,
        proxyType: proxySettings.protocol,
      });
      const steps = Array.isArray(nativeDiag.steps) ? nativeDiag.steps : [];
      const okStep = steps.find((s) => s.ok);
      const geoBlocked = Boolean(
        nativeDiag.geoBlocked || steps.some((s) => s.geoBlocked)
      );

      let summary = "";
      if (geoBlocked) {
        summary =
          "网络已通但当前出口 IP 触发 Google 地区限制，请在代理软件切换日本、美国或新加坡节点。";
      } else if (okStep) {
        summary = `已找到可用通道：${okStep.channel} (${okStep.elapsedMs}ms)，后续请求将优先复用。`;
      } else {
        summary =
          "直连与常见本机代理端口 (3066、3067、7890、10809、10808、2080) 均未连通，请确认代理软件已开启并允许本机连接。";
      }

      return {
        targetUrl,
        nativeBridgeAvailable: true,
        recommendedProxy: nativeDiag.recommendedProxy,
        geoBlocked,
        summary,
        steps,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        targetUrl,
        nativeBridgeAvailable: true,
        geoBlocked: false,
        summary: `原生网络诊断异常：${msg}`,
        steps: [
          {
            channel: "原生诊断通道",
            ok: false,
            elapsedMs: 0,
            detail: msg,
          },
        ],
      };
    }
  }

  // Browser / Expo Go fallback diagnostic
  const start = Date.now();
  try {
    const res = await resilientHttpRequest({
      url: targetUrl,
      method: "GET",
      headers,
      readTimeout: 10000,
    });
    const elapsedMs = Math.max(0, Date.now() - start);
    const geoBlocked = /user location is not supported|location is not supported/i.test(
      res.body
    );
    const ok =
      !geoBlocked && (res.ok || res.status === 401 || res.status === 403);
    const channelName =
      Platform.OS === "web" ? "浏览器直连通道" : "系统 fetch 通道";

    let summary = "";
    if (geoBlocked) {
      summary =
        "当前节点触发 Google 地区限制，请切换日本、美国或新加坡节点。";
    } else if (res.ok) {
      summary = `当前环境已直连 Gemini (HTTP ${res.status}, ${elapsedMs}ms)。安装 Android APK 后还可自动探测本机代理端口。`;
    } else if (res.status === 401 || res.status === 403) {
      summary = `已连上 Google 服务器 (HTTP ${res.status}, ${elapsedMs}ms)，但 API Key 未填写或无权限。`;
    } else {
      summary = `请求返回 HTTP ${res.status} (${elapsedMs}ms)，请核对 Base URL 与网络。`;
    }

    return {
      targetUrl,
      nativeBridgeAvailable: false,
      geoBlocked,
      summary,
      steps: [
        {
          channel: channelName,
          ok,
          status: res.status,
          elapsedMs,
          geoBlocked,
          detail: res.ok
            ? "HTTP " + res.status + " 连通正常"
            : res.status === 401 || res.status === 403
              ? "HTTP " + res.status + " 网络已通（密钥未填或无权限）"
              : mapHttpErrorMessage(res.status, res.body).slice(0, 120),
        },
      ],
    };
  } catch (err) {
    const elapsedMs = Math.max(0, Date.now() - start);
    const msg = err instanceof Error ? err.message : String(err);
    return {
      targetUrl,
      nativeBridgeAvailable: false,
      geoBlocked: false,
      summary:
        Platform.OS === "web"
          ? `网页端直连失败：${msg}。安装 Android APK 后可使用内置纯 TCP 与本机代理自动探测通道。`
          : `当前未启用原生代理桥接，直连失败：${msg}。请使用本仓库构建的 Android APK 以启用本机代理探测。`,
      steps: [
        {
          channel: Platform.OS === "web" ? "浏览器直连通道" : "系统 fetch 通道",
          ok: false,
          elapsedMs,
          detail: msg,
        },
      ],
    };
  }
}
