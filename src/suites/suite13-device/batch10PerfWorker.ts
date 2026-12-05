// Dedicated Web Worker for #996 Web Worker Performance Tester
// Runs a bounded Sieve of Eratosthenes workload off the main thread.

self.onmessage = (event: MessageEvent<{limit?: number}>) => {
  const raw = Number(event.data?.limit ?? 100000);
  const limit = Math.max(100, Math.min(500000, Math.floor(Number.isFinite(raw) ? raw : 100000)));
  const t0 = performance.now();
  const isPrime = new Uint8Array(limit + 1);
  isPrime.fill(1);
  isPrime[0] = 0;
  if (limit >= 1) isPrime[1] = 0;
  for (let p = 2; p * p <= limit; p++) {
    if (isPrime[p]) {
      for (let m = p * p; m <= limit; m += p) {
        isPrime[m] = 0;
      }
    }
  }
  let primeCount = 0;
  for (let i = 2; i <= limit; i++) {
    if (isPrime[i]) primeCount++;
  }
  const durationMs = Math.max(0, performance.now() - t0);
  self.postMessage({limit, primeCount, durationMs});
};
