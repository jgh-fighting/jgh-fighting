import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const USER = process.env.GITHUB_USER || "jgh-fighting";
const TOKEN = process.env.GITHUB_TOKEN || "";
const ROOT = process.cwd();
const font = "Microsoft YaHei UI, PingFang SC, Noto Sans SC, sans-serif";
const mono = "Consolas, Microsoft YaHei UI, PingFang SC, monospace";

const headers = {
  "User-Agent": "jgh-profile-stats",
  "Accept": "application/vnd.github+json",
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
};

async function getJson(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

function readPrevious() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, "stats.json"), "utf8"));
  } catch {
    return {};
  }
}

async function collect() {
  const prev = readPrevious();
  const safe = async (loader, fallback) => {
    try {
      return await loader();
    } catch (error) {
      console.error(`stats fetch failed: ${error.message}`);
      return fallback;
    }
  };
  const [user, contributions, issues, commits] = await Promise.all([
    safe(() => getJson(`https://api.github.com/users/${USER}`), { public_repos: prev.repos, followers: prev.followers, following: prev.following }),
    safe(() => getJson(`https://github-contributions-api.jogruber.de/v4/${USER}?y=last`), { total: { lastYear: prev.contributions } }),
    safe(() => getJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`author:${USER} type:issue`)}&per_page=1`), { total_count: prev.issues }),
    safe(() => getJson(`https://api.github.com/search/commits?q=${encodeURIComponent(`author:${USER}`)}&per_page=1`), { total_count: prev.commits })
  ]);
  const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" }).format(new Date());
  return {
    repos: Number(user.public_repos ?? prev.repos ?? 0),
    followers: Number(user.followers ?? prev.followers ?? 0),
    following: Number(user.following ?? prev.following ?? 0),
    contributions: Number(contributions.total?.lastYear ?? prev.contributions ?? 0),
    commits: Number(commits.total_count ?? prev.commits ?? 0),
    issues: Number(issues.total_count ?? prev.issues ?? 0),
    updated: now.replace("-", ".")
  };
}

const metrics = [
  ["repos", "公开仓库", 0],
  ["followers", "关注者", 1],
  ["following", "关注", 2],
  ["contributions", "年度贡献", 3],
  ["commits", "提交", 4],
  ["issues", "议题", 5]
];

const themes = {
  light: {
    value: "#102522", label: "#5B7771", meta: "#6B8781", line: "#C7DDD6", separator: "#D1E2DD",
    accent: ["#0F766E", "#1D7EA3", "#B98928", "#D95F3F", "#0F766E", "#D95F3F"],
    glow: false, particleOpacity: 0.8
  },
  dark: {
    value: "#F2FCF8", label: "#86B2AA", meta: "#6E9E95", line: "#21433E", separator: "#254840",
    accent: ["#6EFFD2", "#63D8FF", "#FFD166", "#FF8A68", "#6EFFD2", "#FF8A68"],
    glow: true, particleOpacity: 0.95
  }
};

const frac = (n) => n - Math.floor(n);
const rnd = (seed) => frac(Math.sin(seed * 19.19 + 11.7) * 43758.5453);
const pad = (value) => String(value).padStart(2, "0");

function spark(kind, size, color, opacity) {
  if (kind === 0) return `<circle r="${size.toFixed(2)}" fill="${color}" opacity="${opacity}"/>`;
  if (kind === 1) return `<rect x="${(-size).toFixed(2)}" y="${(-size).toFixed(2)}" width="${(size * 2).toFixed(2)}" height="${(size * 2).toFixed(2)}" fill="${color}" opacity="${opacity}" transform="rotate(45)"/>`;
  return `<path d="M${(-size * 1.6).toFixed(2)} 0H${(size * 1.6).toFixed(2)}M0 ${(-size * 1.6).toFixed(2)}V${(size * 1.6).toFixed(2)}" stroke="${color}" stroke-width="${Math.max(0.8, size * 0.55).toFixed(2)}" stroke-linecap="round" opacity="${opacity}"/>`;
}

function particleField(p, width, height, count) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const s = 5 + i * 3.71;
    const x = 10 + rnd(s) * (width - 20);
    const y = 8 + rnd(s + 1) * (height - 16);
    const size = 0.8 + rnd(s + 2) * 1.9;
    const color = p.accent[Math.floor(rnd(s + 3) * p.accent.length)];
    const kind = rnd(s + 4) < 0.68 ? 0 : rnd(s + 5) < 0.55 ? 1 : 2;
    const dur = (2.2 + rnd(s + 6) * 3).toFixed(2);
    const begin = (-rnd(s + 7) * 4).toFixed(2);
    items.push(`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${spark(kind, size, color, p.particleOpacity)}<animate attributeName="opacity" values="0.1;0.96;0.1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></g>`);
  }
  return items.join("");
}

function baseDefs(p) {
  return `<defs>
    <linearGradient id="scan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.accent[0]}" stop-opacity="0"/><stop offset="0.5" stop-color="${p.accent[0]}" stop-opacity="0.85"/><stop offset="0.52" stop-color="${p.accent[3]}" stop-opacity="0.85"/><stop offset="1" stop-color="${p.accent[3]}" stop-opacity="0"/></linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>`;
}

function renderDesktop(stats, theme) {
  const p = themes[theme];
  const glowOpen = p.glow ? `<g filter="url(#glow)">` : `<g>`;
  const particleMarkup = particleField(p, 1100, 170, 26);
  const cols = metrics.map(([key, label, index]) => {
    const x = 28 + index * 174;
    const accent = p.accent[index];
    const separator = index > 0 ? `<line x1="0" y1="46" x2="0" y2="132" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.75"/>` : "";
    return `<g transform="translate(${x} 0)">${separator}<rect x="0" y="42" width="26" height="3" rx="1.5" fill="${accent}"/><text x="34" y="48" fill="${accent}" font-family="${mono}" font-size="12" font-weight="700">${pad(index + 1)}</text><text x="0" y="103" fill="${p.value}" font-family="${mono}" font-size="48" font-weight="800">${pad(stats[key])}</text><text x="0" y="131" fill="${p.label}" font-family="${font}" font-size="16" font-weight="600" letter-spacing="1.1">${label}</text></g>`;
  }).join("");
  const desc = metrics.map(([key, label]) => `${label} ${stats[key]}`).join("，");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="170" viewBox="0 0 1100 170" role="img" aria-labelledby="title desc">
  <title id="title">GitHub 实时数据</title>
  <desc id="desc">${desc}；同步于 ${stats.updated}。</desc>
  ${baseDefs(p)}
  ${glowOpen}${particleMarkup}</g>
  <text x="28" y="22" fill="${p.meta}" font-family="${font}" font-size="13" font-weight="700" letter-spacing="1.3">GitHub 数据 // 实时同步</text>
  <text x="1072" y="22" text-anchor="end" fill="${p.meta}" font-family="${mono}" font-size="12" font-weight="700" letter-spacing="1.1">同步于 ${stats.updated}</text>
  ${cols}
  <line x1="28" y1="152" x2="1072" y2="152" stroke="${p.line}" stroke-width="1.4"/>
  <rect x="28" y="151" width="180" height="2.4" fill="url(#scan)" opacity="0.85"><animate attributeName="x" values="28;892;892" keyTimes="0;0.78;1" dur="6s" repeatCount="indefinite"/></rect>
</svg>
`;
}

function renderMobile(stats, theme) {
  const p = themes[theme];
  const glowOpen = p.glow ? `<g filter="url(#glow)">` : `<g>`;
  const particleMarkup = particleField(p, 560, 280, 24);
  const xs = [24, 204, 384];
  const rows = [42, 152];
  const cols = metrics.map(([key, label, index]) => {
    const x = xs[index % 3];
    const top = rows[Math.floor(index / 3)];
    const accent = p.accent[index];
    const separator = index % 3 > 0 ? `<line x1="${x - 15}" y1="${top + 4}" x2="${x - 15}" y2="${top + 94}" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.75"/>` : "";
    return `<g>${separator}<rect x="${x}" y="${top}" width="24" height="3" rx="1.5" fill="${accent}"/><text x="${x + 31}" y="${top + 6}" fill="${accent}" font-family="${mono}" font-size="12" font-weight="700">${pad(index + 1)}</text><text x="${x}" y="${top + 62}" fill="${p.value}" font-family="${mono}" font-size="50" font-weight="800">${pad(stats[key])}</text><text x="${x}" y="${top + 91}" fill="${p.label}" font-family="${font}" font-size="17" font-weight="600" letter-spacing="1.1">${label}</text></g>`;
  }).join("");
  const desc = metrics.map(([key, label]) => `${label} ${stats[key]}`).join("，");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="280" viewBox="0 0 560 280" role="img" aria-labelledby="title desc">
  <title id="title">GitHub 实时数据</title>
  <desc id="desc">${desc}；同步于 ${stats.updated}。</desc>
  ${baseDefs(p)}
  ${glowOpen}${particleMarkup}</g>
  <text x="24" y="22" fill="${p.meta}" font-family="${font}" font-size="13.5" font-weight="700" letter-spacing="1.3">GitHub 数据 // 实时同步</text>
  <text x="536" y="22" text-anchor="end" fill="${p.meta}" font-family="${mono}" font-size="12.5" font-weight="700" letter-spacing="1.1">同步于 ${stats.updated}</text>
  <line x1="24" y1="144" x2="536" y2="144" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.75"/>
  ${cols}
  <line x1="24" y1="262" x2="536" y2="262" stroke="${p.line}" stroke-width="1.4"/>
  <rect x="24" y="261" width="140" height="2.4" fill="url(#scan)" opacity="0.85"><animate attributeName="x" values="24;396;396" keyTimes="0;0.78;1" dur="6s" repeatCount="indefinite"/></rect>
</svg>
`;
}

const stats = await collect();
fs.writeFileSync(path.join(ROOT, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`, "utf8");
for (const theme of ["light", "dark"]) {
  fs.writeFileSync(path.join(ROOT, `stats-desktop-${theme}.svg`), renderDesktop(stats, theme), "utf8");
  fs.writeFileSync(path.join(ROOT, `stats-mobile-${theme}.svg`), renderMobile(stats, theme), "utf8");
}
console.log("updated stats", stats);
