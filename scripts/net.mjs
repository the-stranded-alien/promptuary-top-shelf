/** Polite requests: a plain name, a timeout, and a wait when a site asks for one. */
const UA = 'Mozilla/5.0 (compatible; topic-reader/1.0)';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url, { tries = 4, wait = 4000, timeout = 45000, ...options } = {}) {
  let last;
  for (let n = 0; n < tries; n++) {
    if (n) await sleep(wait * 2 ** (n - 1));
    try {
      const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeout), ...options, headers: { 'user-agent': UA, ...options.headers } });
      if (res.status === 429 || res.status >= 500) {
        last = new Error(`${res.status} from ${new URL(url).hostname}`);
        // Some sites say how many seconds are left: "retry-after: 30", or "ratelimit: …;t=236"
        const left = Number(res.headers.get('retry-after') ?? res.headers.get('ratelimit')?.match(/t=(\d+)/)?.[1]);
        if (n + 1 < tries && left > 0 && left <= 320) await sleep(left * 1000);
        continue;
      }
      return res;
    } catch (e) { last = e; }
  }
  throw last;
}
