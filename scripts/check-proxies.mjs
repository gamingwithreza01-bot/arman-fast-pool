/**
 * ArMan VPN — Zero-Dependency GitHub Actions Proxy Auto-Checker
 * Runs on GitHub Actions every 15 minutes to harvest & verify live proxies
 * and outputs `fast-pool.json` for instant 1-second extension connections.
 */

import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const SOURCES = [
  {
    id: "proxyscrape_socks5",
    url: "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=socks5&proxy_format=ipport&format=json&timeout=5000",
    kind: "proxyscrape",
    scheme: "socks5",
  },
  {
    id: "proxyscrape_http",
    url: "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=http&proxy_format=ipport&format=json&timeout=5000",
    kind: "proxyscrape",
    scheme: "http",
  },
  {
    id: "geonode",
    url: "https://proxylist.geonode.com/api/proxy-list?limit=400&page=1&sort_by=lastChecked&sort_type=desc",
    kind: "geonode",
    scheme: "http",
  },
  {
    id: "proxifly_all",
    url: "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/all/data.txt",
    kind: "lines",
    scheme: "http",
  },
  {
    id: "speedx_socks5",
    url: "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/socks5.txt",
    kind: "lines",
    scheme: "socks5",
  },
  {
    id: "speedx_http",
    url: "https://raw.githubusercontent.com/TheSpeedX/PROXY-List/master/http.txt",
    kind: "lines",
    scheme: "http",
  },
  {
    id: "monosans_socks5",
    url: "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/socks5.txt",
    kind: "lines",
    scheme: "socks5",
  },
  {
    id: "monosans_http",
    url: "https://raw.githubusercontent.com/monosans/proxy-list/main/proxies/http.txt",
    kind: "lines",
    scheme: "http",
  },
  {
    id: "hookzof_socks5",
    url: "https://raw.githubusercontent.com/hookzof/socks5_list/master/proxy.txt",
    kind: "lines",
    scheme: "socks5",
  },
  {
    id: "clarketm",
    url: "https://raw.githubusercontent.com/clarketm/proxy-list/master/proxy-list-raw.txt",
    kind: "lines",
    scheme: "http",
  },
];

/**
 * @param {string} line
 * @param {string} [fallbackScheme]
 * @param {string | null} [fallbackCC]
 */
export function parseProxyLine(line, fallbackScheme = "http", fallbackCC = null) {
  const s = String(line || "").trim();
  if (!s || s.startsWith("#")) return null;
  const m = s.match(/^(?:(https?|socks[45]):\/\/)?(\d{1,3}(?:\.\d{1,3}){3}):(\d{2,5})$/i);
  if (!m) return null;
  const port = Number(m[3]);
  if (port < 1 || port > 65535) return null;
  const rawScheme = (m[1] || fallbackScheme || "http").toLowerCase();
  const scheme = ["http", "https", "socks4", "socks5"].includes(rawScheme) ? rawScheme : "http";
  return {
    ip: m[2],
    port,
    scheme,
    cc: fallbackCC ? String(fallbackCC).toUpperCase() : null,
    city: null,
    uptime: scheme === "socks5" ? 60 : 30,
  };
}

/**
 * @param {string} kind
 * @param {unknown} raw
 * @param {string} [fallbackScheme]
 * @param {string | null} [fallbackCC]
 */
export function parseSourcePayload(kind, raw, fallbackScheme = "http", fallbackCC = null) {
  const out = [];
  if (kind === "proxyscrape") {
    let data = raw;
    if (typeof raw === "string") {
      try {
        data = JSON.parse(raw);
      } catch {
        return out;
      }
    }
    for (const p of (data && data.proxies) || []) {
      if (!p) continue;
      let ip = p.ip;
      let port = Number(p.port);
      let scheme = fallbackScheme;
      if ((!ip || !port) && typeof p.proxy === "string") {
        const parsed = parseProxyLine(p.proxy, fallbackScheme, fallbackCC);
        if (parsed) {
          ip = parsed.ip;
          port = parsed.port;
          scheme = parsed.scheme;
        }
      }
      if (!ip || !port || port < 1 || port > 65535) continue;
      const proto = String(p.protocol || scheme).toLowerCase();
      scheme = ["http", "https", "socks4", "socks5"].includes(proto) ? proto : fallbackScheme;
      const info = p.ip_data || {};
      const cc = info.countryCode || fallbackCC || null;
      out.push({
        ip: String(ip).trim(),
        port,
        scheme,
        cc: cc ? String(cc).toUpperCase() : null,
        city: info.city || null,
        uptime: Number(p.uptime) || 65,
      });
    }
    return out;
  }

  if (kind === "geonode") {
    let data = raw;
    if (typeof raw === "string") {
      try {
        data = JSON.parse(raw);
      } catch {
        return out;
      }
    }
    for (const p of (data && data.data) || []) {
      if (!p || !p.ip || !p.port) continue;
      const port = Number(p.port);
      if (port < 1 || port > 65535) continue;
      const protos = Array.isArray(p.protocols) ? p.protocols.map((x) => String(x).toLowerCase()) : [];
      const scheme = protos.includes("socks5")
        ? "socks5"
        : protos.includes("https")
        ? "https"
        : protos.includes("socks4")
        ? "socks4"
        : "http";
      const cc = p.country || fallbackCC || null;
      out.push({
        ip: String(p.ip).trim(),
        port,
        scheme,
        cc: cc ? String(cc).toUpperCase() : null,
        city: p.city || null,
        uptime: Number(p.upTime) || 55,
      });
    }
    return out;
  }

  if (typeof raw !== "string") return out;
  for (const line of raw.split(/\r?\n/)) {
    const parsed = parseProxyLine(line, fallbackScheme, fallbackCC);
    if (parsed) out.push(parsed);
  }
  return out;
}

export function mergeAndRank(lists, limit = 1200) {
  const map = new Map();
  for (const list of lists) {
    for (const item of list) {
      if (!item || !item.ip || !item.port) continue;
      const key = `${item.scheme || "http"}://${item.ip}:${item.port}`;
      const prev = map.get(key);
      if (!prev || (item.uptime || 0) > (prev.uptime || 0) || (item.cc && !prev.cc)) {
        map.set(key, { ...prev, ...item });
      }
    }
  }
  return [...map.values()]
    .sort((a, b) => {
      const ccScoreA = a.cc ? 1 : 0;
      const ccScoreB = b.cc ? 1 : 0;
      if (ccScoreA !== ccScoreB) return ccScoreB - ccScoreA;
      const sA = a.scheme === "socks5" ? 2 : a.scheme === "https" ? 1 : 0;
      const sB = b.scheme === "socks5" ? 2 : b.scheme === "https" ? 1 : 0;
      if (sA !== sB) return sB - sA;
      return (b.uptime || 0) - (a.uptime || 0);
    })
    .slice(0, limit);
}

/**
 * Verifies real proxy protocol handshake (SOCKS5 greeting or HTTP CONNECT)
 * over TCP instead of relying on open-port-only checks.
 */
export function probeProxyHandshake(candidate, timeoutMs = 2200) {
  return new Promise((resolve) => {
    const start = Date.now();
    const socket = new net.Socket();
    let settled = false;
    let buf = Buffer.alloc(0);
    let hardTimer = null;

    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (hardTimer) clearTimeout(hardTimer);
      socket.destroy();
      resolve({
        ok,
        latency: Math.max(1, Date.now() - start),
      });
    };

    hardTimer = setTimeout(() => finish(false), timeoutMs + 250);
    socket.setTimeout(timeoutMs);
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.once("end", () => finish(false));
    socket.once("close", () => finish(false));

    socket.once("connect", () => {
      try {
        if (candidate.scheme === "socks5") {
          // SOCKS5 no-auth greeting: VER=5, NMETHODS=1, METHOD=0
          socket.write(Buffer.from([0x05, 0x01, 0x00]));
        } else if (candidate.scheme === "socks4") {
          // Minimal SOCKS4 CONNECT probe to 1.1.1.1:80
          socket.write(Buffer.from([0x04, 0x01, 0x00, 0x50, 1, 1, 1, 1, 0x00]));
        } else {
          // HTTP/HTTPS CONNECT probe
          socket.write("CONNECT api.country.is:443 HTTP/1.1\r\nHost: api.country.is:443\r\n\r\n");
        }
      } catch {
        finish(false);
      }
    });

    socket.on("data", (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (candidate.scheme === "socks5") {
        if (buf.length >= 2) {
          finish(buf[0] === 0x05 && buf[1] !== 0xff);
        }
      } else if (candidate.scheme === "socks4") {
        if (buf.length >= 2) {
          finish(buf[0] === 0x00 && buf[1] === 0x5a);
        }
      } else {
        const head = buf.toString("utf8", 0, Math.min(buf.length, 64));
        if (head.includes("\n") || head.length >= 16) {
          finish(/^HTTP\/1\.[01]\s+200/i.test(head));
        }
      }
    });

    try {
      socket.connect(Number(candidate.port), String(candidate.ip));
    } catch {
      finish(false);
    }
  });
}

export function buildFastPoolJson(verifiedProxies, now = new Date()) {
  /** @type {Record<string, number>} */
  const byCountry = {};
  const sorted = [...verifiedProxies]
    .sort((a, b) => (a.latency || 9999) - (b.latency || 9999))
    .slice(0, 600);

  for (const p of sorted) {
    if (p.cc) byCountry[p.cc] = (byCountry[p.cc] || 0) + 1;
  }

  return {
    app: "ArMan VPN",
    version: 1,
    updatedAt: now.toISOString(),
    total: sorted.length,
    countries: Object.keys(byCountry).length,
    byCountry,
    proxies: sorted.map((p) => ({
      ip: p.ip,
      port: p.port,
      scheme: p.scheme,
      cc: p.cc || null,
      city: p.city || null,
      latency: p.latency,
      uptime: p.uptime || 80,
      verified: true,
    })),
  };
}

async function fetchText(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "ArMan-VPN-FastPool-Action/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function runPoolUpdate() {
  const harvested = [];
  await Promise.allSettled(
    SOURCES.map(async (src) => {
      try {
        const raw = await fetchText(src.url, 8000);
        const parsed = parseSourcePayload(src.kind, raw, src.scheme);
        harvested.push(parsed);
        console.log(`[source] ${src.id}: ${parsed.length} candidates`);
      } catch (err) {
        console.warn(`[source] ${src.id} failed: ${err.message}`);
      }
    })
  );

  const candidates = mergeAndRank(harvested, 1000);
  console.log(`[probe] testing ${candidates.length} ranked candidates...`);

  const verified = [];
  const CONCURRENCY = 50;
  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const slice = candidates.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      slice.map(async (cand) => {
        const res = await probeProxyHandshake(cand, 2200);
        return res.ok ? { ...cand, latency: res.latency } : null;
      })
    );
    for (const item of results) {
      if (item) verified.push(item);
    }
    const doneCount = Math.min(i + CONCURRENCY, candidates.length);
    if (doneCount % 250 === 0 || doneCount === candidates.length) {
      console.log(`[probe] ${doneCount}/${candidates.length} checked · ${verified.length} live`);
    }
  }

  const payload = buildFastPoolJson(verified);
  const jsonText = JSON.stringify(payload, null, 2) + "\n";

  fs.writeFileSync(path.resolve("fast-pool.json"), jsonText, "utf8");
  fs.mkdirSync(path.resolve("docs"), { recursive: true });
  fs.writeFileSync(path.resolve("docs/fast-pool.json"), jsonText, "utf8");

  console.log(`[done] saved ${payload.total} verified live proxies across ${payload.countries} countries.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runPoolUpdate().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
