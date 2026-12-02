
import { describe, it, expect } from "vitest";
import Fastify from "fastify";
import RateGatePlugin from "../../src/plugins/RateGatePlugin.js";
import type { RateLimiter, RateLimiterResult } from "../../src/core/types.js";

describe("RateGatePlugin timeout", () => {
    it("returns 503 when the limiter never responds", async () => {
        const app = Fastify();

        const limiter: RateLimiter = {
            check: () => new Promise<RateLimiterResult>(() => { }),
        };

        await app.register(RateGatePlugin, {
            limiter,
            failurePolicy: "closed",
            timeoutMs: 50,
        });

        app.get("/", async () => {
            return { message: "hello" };
        });

        const response = await app.inject({
            method: "GET",
            url: "/",
        });

        expect(response.statusCode).toBe(503);

        await app.close();
    });

    it("allows the request when the limiter times out with open policy", async () => {
        const app = Fastify();

        const limiter: RateLimiter = {
            check: () => new Promise<RateLimiterResult>(() => { }),
        };

        await app.register(RateGatePlugin, {
            limiter,
            failurePolicy: "open",
            timeoutMs: 50,
        });

        app.get("/", async () => {
            return { message: "hello" };
        });

        const response = await app.inject({
            method: "GET",
            url: "/",
        });

        expect(response.statusCode).toBe(200);

        await app.close();
    });

});

