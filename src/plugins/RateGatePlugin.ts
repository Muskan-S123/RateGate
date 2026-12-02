import { type FastifyPluginAsync, type FastifyRequest } from "fastify";
import { type RateLimiter } from "../core/types.js";
import fp from "fastify-plugin";

interface RateGateOptions {
    limiter: RateLimiter;  //for every algio
    keyFn?: (request: FastifyRequest) => string;  ///can choose the identifier
    failurePolicy?: "open" | "closed";
    timeoutMs?: number;
}
function withTimeout<T>(
    promise: Promise<T>,
    timedoutMs: number


): Promise<T> {
    let timeout: ReturnType<typeof setTimeout>;
    const timeoutPromise = new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
            reject(new Error(`Rate Limiter timed out after ${timedoutMs}ms`));
        }, timedoutMs);


    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
        clearTimeout(timeout);

    });
}
const RateGatePlugin: FastifyPluginAsync<RateGateOptions> = async (app, options) => {
    const keyFn = options.keyFn ?? ((request) => request.ip);
    const failurePolicy = options.failurePolicy ?? "closed";
    const timeoutMs = options.timeoutMs ?? 2000;
    app.addHook("onRequest", async (request, reply) => {

        try {
            const key = keyFn(request);
            request.log.info({ clientIP: request.ip }, "Detected client IP");
            const result = await withTimeout(
                options.limiter.check(key),
                timeoutMs
            );
            if (!result.allowed) {
                reply.header(
                    "Retry-After",
                    Math.ceil(result.retryAfterMs / 1000)
                )
                return reply.code(429).send({
                    error: "Too many requests",
                    retryAfterMs: result.retryAfterMs,
                });
            }


        } catch (err) {
            request.log.error(err, "RateGate limiter failed");
            if (failurePolicy === "open") {
                return;

            }
            return reply.code(503).send({
                error: "Rate Limiter unavailable",

            });

        }
    });





};
export default fp(RateGatePlugin, { name: "rategate" });



