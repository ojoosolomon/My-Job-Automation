// Fetches a list of requests in parallel (Node's fetch) and prints the responses as JSON: the harness calls this
// synchronously, which is how Apps Script's UrlFetchApp behaves.
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', async () => {
  const reqs = JSON.parse(input);
  if (process.env.DIAG_OFFLINE) { process.stdout.write(JSON.stringify(reqs.map(() => ({ error: 'offline', ms: 5 })))); return; }
  const out = await Promise.all(reqs.map(async (r) => {
    const t = Date.now();
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 60000);
      const res = await fetch(r.url, { method: (r.method || 'GET').toUpperCase(), headers: Object.assign({ 'User-Agent': 'Mozilla/5.0 (compatible; Google-Apps-Script)' }, r.headers || {}),
        body: r.payload, redirect: r.followRedirects === false ? 'manual' : 'follow', signal: ctl.signal });
      const body = await res.text();
      clearTimeout(timer);
      const headers = {}; res.headers.forEach((v, k) => { headers[k] = v; });
      return { code: res.status, body, headers, ms: Date.now() - t };
    } catch (e) { return { error: String(e.message || e), ms: Date.now() - t }; }
  }));
  process.stdout.write(JSON.stringify(out));
});
