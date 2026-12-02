# RateGate – Performance Benchmarks

## 1. Test Environment

RateGate was tested locally using:

- TypeScript and Fastify
- Redis for distributed rate limiting
- Nginx as a reverse proxy and load balancer
- Docker Compose with 2 API instances
- Autocannon for HTTP load testing

## 2. Benchmark Configuration

- Endpoint: `http://localhost:3000`
- Duration: 10 or 30 seconds
- Rate-limiting algorithm: Redis Fixed Window
- Original limit: 2 requests per 60 seconds
- Concurrent connections: 10, 50 and 100

## 3. Results – Rate-Limit Rejection Path

With the original limit of 2 requests per 60 seconds:

| Connections | Avg Throughput | Avg Latency | p99 Latency |
|---:|---:|---:|---:|
| 10 | 2,044 req/sec | 6.51 ms | 17 ms |
| 50 | 2,757.8 req/sec | 17.62 ms | 46 ms |
| 100 | 2,471.81 req/sec | 39.9 ms | 107 ms |
| 100 (30 sec) | 1,106.7 req/sec | 89.44 ms | 553 ms |

Most requests were rejected with HTTP 429 because the rate limit was reached.

## 4. Results – Increased Rate Limit

For a separate test, the limit was temporarily increased to 100,000 requests per 60 seconds.

| Connections | Duration | Avg Throughput | Avg Latency | p99 Latency |
|---:|---:|---:|---:|---:|
| 100 | 30 sec | 1,221.54 req/sec | 81.08 ms | 219 ms |

This test was intended to measure the allowed-request path instead of mostly measuring rejection handling.

The response status breakdown was not recorded separately, so the number of successful responses still needs verification.

## 5. Observations

- Throughput increased when concurrency went from 10 to 50 connections.
- At 100 connections, throughput decreased and latency increased.
- Sustained load resulted in higher latency and lower average throughput.
- Increasing the rate limit allowed the benchmark to exercise the normal API request path.
- Docker statistics showed CPU activity across the API, Nginx and Redis containers.

## 6. Limitations

- These are local benchmark results, not production performance guarantees.
- The tests were performed in a Docker-based local environment.
- Rejected requests and allowed requests exercise different processing paths.
- The allowed-request test needs a verified HTTP response status breakdown.
- A single benchmark run cannot establish the exact system bottleneck.
- Results can vary with available CPU, memory and system load.

## 7. Benchmark Command

```bash
npx autocannon -d 30 -c 100 http://localhost:3000
```

The original rate limit was restored after testing.