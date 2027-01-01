import http from 'node:http';
import https from 'node:https';

const base = new URL(process.env.DHUN_BASE_URL || 'http://127.0.0.1:5000');
const concurrency = Math.max(1, Math.min(200, Number(process.env.CONCURRENCY || 20)));
const requests = Math.max(concurrency, Number(process.env.REQUESTS || 200));
const path = process.env.TEST_PATH || '/api/health';
const client = base.protocol === 'https:' ? https : http;
let completed = 0, failed = 0, active = 0, next = 0;
const latencies = [];
const started = Date.now();
await new Promise((resolve) => {
  const launch = () => {
    while (active < concurrency && next < requests) {
      next++; active++;
      const begin = Date.now();
      const req = client.get(new URL(path, base), (res) => {
        res.resume();
        res.on('end', () => { if (res.statusCode < 200 || res.statusCode >= 400) failed++; completed++; active--; latencies.push(Date.now() - begin); launch(); });
      });
      req.setTimeout(10000, () => req.destroy(new Error('timeout')));
      req.on('error', () => { failed++; completed++; active--; latencies.push(Date.now() - begin); launch(); });
    }
    if (completed >= requests) resolve();
  };
  launch();
});
latencies.sort((a,b)=>a-b);
const percentile = (p) => latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * p))] || 0;
console.log(JSON.stringify({ baseUrl: base.origin, path, concurrency, requests, completed, failed, durationMs: Date.now()-started, requestsPerSecond: +(completed/((Date.now()-started)/1000)).toFixed(2), p50Ms: percentile(.50), p95Ms: percentile(.95), p99Ms: percentile(.99) }, null, 2));
if (failed) process.exitCode = 1;
