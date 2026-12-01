import { type FastifyPluginAsync, type FastifyRequest } from "fastify";
import { type RateLimiter } from "../core/types.js";
import fp from "fastify-plugin";

interface RateGateOptions {
    limiter: RateLimiter;  //for every algio
    keyFn?: (request: FastifyRequest) => string;  ///can choose the identifier
    failurePolicy?: "open" | "closed";
}
const RateGatePlugin: FastifyPluginAsync<RateGateOptions> = async (app, options) => {
    const keyFn = options.keyFn ?? ((request) => request.ip);
    const failurePolicy = options.failurePolicy ?? "closed";
    app.addHook("onRequest", async (request, reply) => {

        try {
            const key=keyFn(request);

            const result = await options.limiter.check(key);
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
export default fp(RateGatePlugin,{name:"rategate"});



