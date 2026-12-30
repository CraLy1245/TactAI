import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { config, getActiveAiMode, isGeminiConfigured } from "./config.js";
import coachRoutes from "./routes/coach.js";
import healthRoutes from "./routes/health.js";
import playbookRoutes from "./routes/playbook.js";
import scenariosRoutes from "./routes/scenarios.js";
import sessionsRoutes from "./routes/sessions.js";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
  })
);

// Support 1~5 base64 WeChat screenshots (up to 35MB JSON body)
app.use(
  "/api/*",
  bodyLimit({
    maxSize: 35 * 1024 * 1024,
    onError: (c) => c.json({ error: "上传图片体积过大，请压缩或减少截图数量" }, 413),
  })
);

app.get("/", (c) =>
  c.json({
    service: "DealForge Mobile API",
    health: "/api/health",
    aiMode: getActiveAiMode(),
  })
);

app.route("/api/health", healthRoutes);
app.route("/api/scenarios", scenariosRoutes);
app.route("/api/sessions", sessionsRoutes);
app.route("/api/coach", coachRoutes);
app.route("/api/playbook", playbookRoutes);

app.onError((err, c) => {
  console.error("[API Error]", err.message);
  return c.json(
    {
      error: "服务内部处理失败",
      message: err.message || "Unknown server error",
    },
    500
  );
});

serve(
  {
    fetch: app.fetch,
    hostname: config.host,
    port: config.port,
  },
  (info) => {
    console.log(
      `[DealForge API] Listening on http://${config.host}:${info.port} | aiMode=${getActiveAiMode()} | geminiConfigured=${isGeminiConfigured()} | fast=${config.fastModel} | reasoning=${config.reasoningModel}`
    );
  }
);
