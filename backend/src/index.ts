import path from "node:path";
import fs from "node:fs";
import express from "express";
import cors from "cors";
import { config, detectLlmProvider } from "./config.js";
import { seedCatalogIfNeeded } from "./db/seed.js";
import { authRouter } from "./routes/authRoutes.js";
import { commerceRouter } from "./routes/commerceRoutes.js";
import { agentRouter } from "./routes/agentRoutes.js";
import { groupRouter } from "./routes/groupRoutes.js";
import { handleMcpRequest } from "./mcp/mcpServer.js";
import { startOrderSimulator } from "./services/orderSimulator.js";

export function createApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "rasoios",
      version: "2.0.0",
      mcpEndpoint: "/mcp",
      evalTokenEndpoint: "/api/eval/token",
      agentEngine: detectLlmProvider(),
      highValueThresholdInr: config.highValueThresholdInr,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api", authRouter);
  app.use("/api", commerceRouter);
  app.use("/api", groupRouter);
  app.use("/api/agent", agentRouter);

  // Remote Streamable HTTP MCP endpoint authenticated per user via Bearer token
  app.all("/mcp", (req, res) => {
    void handleMcpRequest(req, res);
  });

  // Serve built React frontend if present
  const webDist = path.resolve(process.cwd(), "frontend/dist");
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path.startsWith("/mcp")) return next();
      res.sendFile(path.join(webDist, "index.html"));
    });
  }

  return app;
}

const isDirect =
  process.argv[1] &&
  (process.argv[1].endsWith("backend/src/index.ts") ||
    process.argv[1].endsWith("backend\\src\\index.ts") ||
    process.argv[1].endsWith("backend/dist/index.js") ||
    process.argv[1].endsWith("backend\\dist\\index.js"));

if (isDirect) {
  const seeded = seedCatalogIfNeeded(false);
  startOrderSimulator(config.orderSimIntervalMs);
  const app = createApp();
  app.listen(config.port, () => {
    console.log(
      `[RasoiOS] running on http://localhost:${config.port} | MCP: http://localhost:${config.port}/mcp | Engine: ${detectLlmProvider()} | Catalog: ${seeded.restaurants} restaurants, ${seeded.dishes} dishes`
    );
  });
}
