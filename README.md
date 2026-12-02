# RateGate

**A distributed rate-limiting system built with TypeScript, Redis, Fastify and Docker.**

RateGate provides multiple rate-limiting algorithms through a common interface. It supports in-memory and Redis-backed implementations, with Redis enabling rate-limit state to be shared across multiple API instances.

## Features

- Three rate-limiting algorithms:
  - Fixed Window
  - Sliding Window Counter
  - Token Bucket
- Six implementations: three in-memory and three Redis-backed
- Atomic Redis operations using Lua scripts
- Common asynchronous `RateLimiter` interface
- Fastify middleware integration
- Custom client identification through `keyFn`
- Configurable failure policies (`open` and `closed`)
- Configurable timeout for limiter operations
- Docker Compose deployment with multiple API instances
- Nginx reverse proxy and load balancing
- Unit, integration and contract tests

## Architecture

```mermaid
flowchart TD
    A[Client] --> B[Nginx Reverse Proxy]
    B --> C[Fastify API Instance 1]
    B --> D[Fastify API Instance 2]
    C --> E[RateGate Fastify Plugin]
    D --> E
    E --> F[Rate Limiter]
    F --> G[Redis]
    F --> H[In-Memory Store]
```

Redis-backed implementations share rate-limit state across API instances. In-memory implementations maintain state within an individual process.

## Tech Stack

| Technology | Purpose |
|---|---|
| TypeScript | Application development |
| Node.js | Runtime |
| Fastify | HTTP server and middleware integration |
| Redis | Shared rate-limit storage |
| Lua | Atomic Redis operations |
| Docker | Containerization |
| Docker Compose | Multi-container setup |
| Nginx | Reverse proxy and load balancing |
| Vitest | Testing |
| Autocannon | HTTP load testing |

## Rate-Limiting Algorithms

### 1. Fixed Window

Allows a fixed number of requests within a defined time window.

### 2. Sliding Window Counter

Uses the previous and current window counts to estimate request activity and reduce boundary-related traffic bursts.

### 3. Token Bucket

Maintains a bucket of tokens. Each request consumes a token, and tokens are replenished over time.

### Implementations

| Algorithm | In-memory | Redis |
|---|---|---|
| Fixed Window | Yes | Yes |
| Sliding Window Counter | Yes | Yes |
| Token Bucket | Yes | Yes |

Redis implementations execute Lua scripts to perform rate-limit operations atomically.

## Project Structure

```text
RateGate/
├── src/
│   ├── config/
│   │   └── client.ts
│   ├── core/
│   │   └── types.ts
│   ├── limiters/
│   │   ├── memory/
│   │   │   ├── FixedWindow.ts
│   │   │   ├── SlidingWindow.ts
│   │   │   └── TokenBucket.ts
│   │   └── redis/
│   │       ├── RedisFixedWindow.ts
│   │       ├── RedisSlidingWindow.ts
│   │       ├── RedisTokenBucket.ts
│   │       └── scripts/
│   ├── plugins/
│   │   └── RateGatePlugin.ts
│   └── index.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── contract/
├── Dockerfile
├── compose.yaml
├── nginx.conf
├── BENCHMARKS.md
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- Redis
- Docker and Docker Compose (for containerized deployment)

### 1. Clone the repository

```bash
git clone https://github.com/Muskan-S123/RateGate.git
cd RateGate
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure Redis

The default Redis URL is:

```text
redis://localhost:6379
```

You can override it using the `REDIS_URL` environment variable.

### 4. Build the project

```bash
npm run build
```

### 5. Run the tests

```bash
npm test
```

### 6. Start the application

Ensure Redis is running, then execute:

```bash
npm start
```

The API listens on port `3000`.

## Docker Deployment

RateGate includes a Docker Compose setup with Redis, Fastify API instances and Nginx.

Start the services with two API instances:

```bash
docker compose up --build --scale api=2 -d
```

Check running containers:

```bash
docker compose ps
```

Send a request through Nginx:

```bash
curl -i http://localhost:3000
```

Stop the services:

```bash
docker compose down
```

## Fastify Integration

RateGate exposes a common interface for all limiter implementations.

### RateLimiter Interface

```typescript
export interface RateLimiter {
    check(key: string): Promise<RateLimiterResult>;
}
```

### Example: Redis Fixed Window

```typescript
import Fastify from "fastify";
import RateGatePlugin from "./plugins/RateGatePlugin.js";
import { connectRedis } from "./config/client.js";
import { RedisFixedWindow } from "./limiters/redis/RedisFixedWindow.js";

const app = Fastify({
    logger: true,
    trustProxy: true
});

const limiter = new RedisFixedWindow(100, 60000);

app.register(RateGatePlugin, {
    limiter,
    failurePolicy: "closed",
    timeoutMs: 2000
});

app.get("/", async () => ({
    message: "Hello from RateGate"
}));

async function start() {
    await connectRedis();
    await app.listen({ port: 3000, host: "0.0.0.0" });
}

start();
```

The example allows 100 requests per client per 60 seconds.

### Plugin Options

| Option | Description | Default |
|---|---|---|
| `limiter` | Rate limiter implementation | Required |
| `keyFn` | Function used to identify clients | `request.ip` |
| `failurePolicy` | Behavior when the limiter fails | `closed` |
| `timeoutMs` | Maximum wait for a limiter operation | `2000` |

### Failure Policies

- `closed`: Reject requests with HTTP 503 when the limiter is unavailable or times out.
- `open`: Allow requests through when the limiter is unavailable or times out.

### HTTP Responses

| Status | Meaning |
|---|---|
| `200` | Request allowed and handled by the route |
| `429` | Rate limit exceeded |
| `503` | Rate limiter unavailable under the closed failure policy |

Rate-limited responses include a `Retry-After` header.

## Testing

RateGate uses Vitest for testing.

The test suite is organized into:

- **Unit tests:** Test individual in-memory algorithms and plugin behavior.
- **Integration tests:** Test Redis-backed implementations.
- **Contract tests:** Verify that implementations follow the shared rate-limiter contract.

Run the full test suite:

```bash
npm test
```

## Performance Benchmarks

Initial local performance testing was performed using Autocannon with Docker Compose, Nginx, Redis and two API instances.

The tests examined different connection counts and both rate-limit rejection and allowed-request paths.

See [BENCHMARKS.md](BENCHMARKS.md) for results, observations and limitations.

## Current Scope

RateGate currently focuses on:

- Multiple rate-limiting algorithms
- Shared Redis-backed rate-limit state
- Atomic Redis operations
- Fastify integration
- Multi-instance deployment
- Automated testing and performance measurement

## License

ISC