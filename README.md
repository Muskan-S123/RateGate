# RateGate

**A distributed rate limiter built with TypeScript, Redis, Fastify and Docker.**

RateGate is a rate-limiting system that controls how many requests a client can make within a given period. It supports three algorithms, with both in-memory and Redis-backed implementations.

The project explores how rate limiting works in a distributed environment, where multiple API instances need to share request limits without allowing clients to bypass them.

## Features

- Three algorithms: Fixed Window, Sliding Window Counter and Token Bucket
- In-memory and Redis-backed implementations
- Common asynchronous `RateLimiter` interface
- Atomic Redis operations using Lua scripts
- Fastify plugin for request-level rate limiting
- Configurable client identification
- Configurable failure policies and timeout handling
- Multiple API instances behind an Nginx reverse proxy
- Unit, integration and contract tests
- Performance testing using Autocannon

## How RateGate Works

RateGate sits between the incoming request and the application route.

When a client sends a request, the following happens:

1. Nginx receives the request and forwards it to one of the API instances.
2. The RateGate Fastify plugin intercepts the request before it reaches the route.
3. It identifies the client using its IP address (or a custom key function).
4. The selected rate limiter checks whether the client has exceeded the configured limit.
5. If allowed, the request continues to the application route. Otherwise, RateGate returns `429 Too Many Requests`.

### Request Flow

```mermaid
flowchart TD
    A[Client Request] --> B[Nginx]
    B --> C[Fastify API Instance]
    C --> D[RateGate Plugin]
    D --> E[Identify Client]
    E --> F[RateLimiter Interface]
    F --> G{Selected Implementation}
    G --> H[In-memory Limiter]
    G --> I[Redis Limiter]
    I --> J[Lua Script]
    H --> K{Request Allowed?}
    J --> K
    K -->|Yes| L[Application Route]
    K -->|No| M[429 Too Many Requests]
    L --> N[HTTP Response]
```


## Rate-Limiting Algorithms

RateGate implements three algorithms. Each handles request limits differently.

### 1. Fixed Window

Divides time into fixed intervals and counts requests within each interval.

**Example:** Limit = 5 requests per minute.
- Requests 1–5 are allowed.
- Request 6 is rejected.
- The counter resets when the next minute begins.

**Trade-off:** Simple and efficient, but clients can make bursts around window boundaries.

### 2. Sliding Window Counter

Uses the current and previous window counts to estimate how many requests fall within the current rolling time window.

**Example:** Limit = 10 requests per minute.
- The previous window had 8 requests; the current window has 4.
- The algorithm estimates the previous-window contribution based on how much of that window overlaps.
- If the estimated count reaches 10, the next request is rejected.

**Trade-off:** Smoother than Fixed Window without storing every request timestamp, but it is an approximation rather than an exact sliding log.

### 3. Token Bucket

Maintains a bucket of tokens. Requests consume tokens, and the bucket refills over time.

**Example:** Capacity = 5 tokens, refill rate = 1 token per second.
- A client starts with 5 tokens.
- Five requests can be made immediately.
- After the tokens are exhausted, the client must wait for tokens to refill.

**Trade-off:** Allows controlled bursts while maintaining a long-term rate, but requires token and refill-time state.

### Choosing an Algorithm

| Algorithm | Advantage | Trade-off |
|---|---|---|
| Fixed Window | Simple, low storage overhead | Boundary bursts |
| Sliding Window Counter | Smoother request distribution | Approximate count |
| Token Bucket | Supports controlled bursts | More state and refill calculations |

## Project Architecture

All six implementations follow the same `RateLimiter` interface:

```typescript
export interface RateLimiter {
    check(key: string): Promise<RateLimiterResult>;
}
```

This means the Fastify plugin does not need to know which algorithm is being used. It only calls `check()` and handles the result.

### Two Storage Approaches

**In-memory**

- Stores rate-limit state inside the API process.
- Does not require Redis.
- Each API instance maintains separate state.

**Redis-backed**

- Stores rate-limit state in Redis.
- Allows multiple API instances to share the same limits.
- Uses Lua scripts to execute related Redis operations atomically.

### Why Redis?

Imagine two API instances running behind Nginx.

If each instance maintains its own in-memory request counter, a client could send requests to both instances and effectively get a higher limit.

Redis solves this by providing shared rate-limit state. Both API instances check and update the same Redis-backed counters.

In-memory implementations are still useful for simpler, single-process scenarios and for comparing different storage approaches.


### Why Lua Scripts?

Consider two requests arriving at almost exactly the same time.

Without atomic execution, both could read the same counter value before either updates it. This can cause the configured limit to be exceeded.

Lua scripts execute the required read, calculation and update operations as one atomic operation inside Redis.

RateGate keeps these scripts separate from the TypeScript implementations:

```text
src/limiters/redis/scripts/
├── FixedWindow.lua
├── SlidingWindow.lua
└── TokenBucket.lua
```

## Fastify Plugin

RateGate integrates with Fastify through a plugin that intercepts requests using the `onRequest` hook.

The plugin supports:

| Option | Purpose | Default |
|---|---|---|
| `limiter` | Selects the rate limiter | Required |
| `keyFn` | Determines the client key | `request.ip` |
| `failurePolicy` | Controls behavior when the limiter fails | `closed` |
| `timeoutMs` | Maximum wait for a limiter operation | `2000` |

### Failure Handling

A rate limiter should not leave incoming requests waiting indefinitely if Redis becomes unresponsive.

RateGate uses a configurable timeout and two failure policies:

- **Closed:** Reject the request with `503 Service Unavailable` if the limiter fails or times out.
- **Open:** Allow the request to continue if the limiter fails or times out.

When a client exceeds its rate limit, the plugin returns `429 Too Many Requests` with a `Retry-After` header.

## Project Structure

```text
RateGate/
│
├── src/
│   ├── config/
│   │   └── client.ts
│   │
│   ├── core/
│   │   └── types.ts
│   │
│   ├── limiters/
│   │   ├── memory/
│   │   │   ├── FixedWindow.ts
│   │   │   ├── SlidingWindow.ts
│   │   │   └── TokenBucket.ts
│   │   │
│   │   └── redis/
│   │       ├── RedisFixedWindow.ts
│   │       ├── RedisSlidingWindow.ts
│   │       ├── RedisTokenBucket.ts
│   │       └── scripts/
│   │           ├── FixedWindow.lua
│   │           ├── SlidingWindow.lua
│   │           └── TokenBucket.lua
│   │
│   ├── plugins/
│   │   └── RateGatePlugin.ts
│   │
│   └── index.ts
│
├── tests/
│   ├── unit/
│   │   ├── FixedWindow.test.ts
│   │   ├── SlidingWindow.test.ts
│   │   ├── TokenBucket.test.ts
│   │   └── RateGatePlugin.test.ts
│   │
│   ├── integration/
│   │   ├── RedisFixedWindow.test.ts
│   │   ├── RedisSlidingWindow.test.ts
│   │   └── RedisTokenBucket.test.ts
│   │
│   └── contract/
│       ├── RateLimiterContract.ts
│       ├── factories.ts
│       └── limiters.contract.test.ts
│
├── Dockerfile
├── compose.yaml
├── nginx.conf
├── BENCHMARKS.md
├── package.json
├── package-lock.json
├── tsconfig.json
└── tsconfig.build.json
```

### Directory Responsibilities

| Directory / File | Responsibility |
|---|---|
| `src/core/` | Defines shared types and the `RateLimiter` contract |
| `src/config/` | Creates and configures the Redis client |
| `src/limiters/memory/` | Contains the three in-memory algorithms |
| `src/limiters/redis/` | Contains the Redis-backed algorithms |
| `src/limiters/redis/scripts/` | Contains the Lua scripts used for atomic Redis operations |
| `src/plugins/` | Connects the rate limiter to Fastify requests |
| `src/index.ts` | Creates the server, connects Redis and registers the plugin |
| `tests/unit/` | Tests individual algorithms and plugin behavior |
| `tests/integration/` | Tests Redis-backed implementations |
| `tests/contract/` | Checks that implementations follow the same interface |

## Getting Started

### Prerequisites

Install the following:

- Node.js
- npm
- Redis (for local execution)
- Docker and Docker Compose (for containerized execution)

Verify your installations:

```bash
node --version
npm --version
redis-server --version
docker --version
docker compose version
```

### 1. Clone the Repository

```bash
git clone https://github.com/Muskan-S123/RateGate.git
cd RateGate
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Start Redis

RateGate uses Redis to store shared rate-limit state.

For local development on Ubuntu or WSL, start the Redis service:

```bash
sudo service redis-server start
```

Check whether Redis is running:

```bash
redis-cli ping
```

Expected output:

```text
PONG
```

The default Redis connection URL is:

```text
redis://localhost:6379
```

You can override it by setting the `REDIS_URL` environment variable.

### 4. Build the Project

```bash
npm run build
```

### 5. Start the Application

```bash
npm start
```

The server listens on:

```text
http://localhost:3000
```

Test it:

```bash
curl http://localhost:3000
```

The example server uses Redis Fixed Window with a limit of 2 requests per client per 60 seconds.

## Running with Docker Compose

You can run the complete distributed setup without manually starting Redis.

Docker Compose starts:

1. **Redis:** Shared rate-limit storage.
2. **API:** Fastify application.
3. **Nginx:** Reverse proxy that forwards incoming requests to API instances.

Start the containers with two API instances:

```bash
docker compose up --build --scale api=2 -d
```

Check the containers:

```bash
docker compose ps
```

Send a request through Nginx:

```bash
curl -i http://localhost:3000
```

View logs:

```bash
docker compose logs -f
```

Stop the containers:

```bash
docker compose down
```

In this setup, the API containers connect to Redis using the internal Docker service address:

```text
redis://redis:6379
```

You do not need to start a separate local Redis service when using this Docker Compose setup.

## Testing

RateGate uses Vitest and separates tests into three categories.

### Unit Tests

Test individual in-memory algorithms and Fastify plugin behavior.

```bash
npx vitest run tests/unit
```

### Integration Tests

Test the Redis-backed implementations against a running Redis server.

```bash
npx vitest run tests/integration
```

Make sure Redis is running before executing these tests.

### Contract Tests

Verify that the implementations follow the common `RateLimiter` interface and behave consistently.

```bash
npx vitest run tests/contract
```

### Run All Tests

```bash
npm test
```

## Performance Testing

RateGate was tested using Autocannon with:

- Two Fastify API instances
- Redis as shared storage
- Nginx as a reverse proxy
- Different connection counts
- Both allowed-request and rate-limit rejection paths

The benchmark results and test conditions are documented separately:

[View Benchmark Results](BENCHMARKS.md)

These are local measurements, not production capacity guarantees.

## Design Decisions

| Decision | Reason |
|---|---|
| Common `RateLimiter` interface | Makes algorithms interchangeable without changing the Fastify plugin |
| Redis for shared state | Allows multiple API instances to enforce the same client limit |
| Lua scripts | Prevents race conditions during multi-step Redis operations |
| Fastify plugin | Keeps rate-limiting logic separate from application routes |
| Timeout and failure policies | Prevents requests from waiting indefinitely when the limiter fails |
| Docker Compose and Nginx | Makes it possible to run and test multiple API instances together |

## Current Scope

RateGate implements three rate-limiting algorithms with in-memory and Redis-backed storage, atomic Lua operations, and Fastify integration. It supports distributed rate limiting across multiple API instances using Nginx and Docker Compose, with automated testing and performance benchmarking.

## License
MIT
