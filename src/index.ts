import Fastify from "fastify";
import RateGatePlugin from "./plugins/RateGatePlugin.js";
import { connectRedis } from "./config/client.js";
import { RedisFixedWindow } from "./limiters/redis/RedisFixedWindow.js";
import {hostname} from "node:os";

const app = Fastify({
    logger:true,
    trustProxy:true, ///tells fastify to use only forwarded client ip
});

const limiter = new RedisFixedWindow(2, 60000);

app.register(RateGatePlugin, {   //registered RateGatePlugin
  limiter,
  failurePolicy:"closed",
});

app.get("/", async () => ({ message: "hello" , instance: hostname(), }));

async function start(){
  try{
    await connectRedis();
    await app.listen({port:3000,  host: "0.0.0.0" });
    console.log("running on http://localhost:3000");

  }catch(err){
    console.log("Failed to start a server:", err);
    process.exit(1);

  }
}
start();