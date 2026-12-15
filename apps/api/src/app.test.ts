import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

describe("PaySplit API skeleton", () => {
  const app = createApp();

  it("GET /api/v1/health returns ok status", async () => {
    const res = await request(app).get("/api/v1/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("paysplit-api");
  });

  it("GET /api/docs-json returns OpenAPI 3.1 spec", async () => {
    const res = await request(app).get("/api/docs-json");
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe("3.1.0");
    expect(res.body.info.title).toBe("PaySplit API");
  });

  it("returns 404 JSON for unknown routes", async () => {
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
