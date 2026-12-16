import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createHash } from "node:crypto";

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
    value: "#0B1430", label: "#55627A", line: "#D4DCEB", separator: "#DCE3F0",
    scanStart: "#234FCB", scanEnd: "#C04A36"
  },
  dark: {
    value: "#F2F7FF", label: "#9CB0D0", line: "#1D335C", separator: "#223B66",
    scanStart: "#3A7BFF", scanEnd: "#F06A45"
  }
};

const pad = (value) => String(value).padStart(2, "0");

function baseDefs(p) {
  return `<defs>
    <linearGradient id="scan" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.scanStart}" stop-opacity="0"/><stop offset="0.5" stop-color="${p.scanStart}" stop-opacity="0.85"/><stop offset="0.52" stop-color="${p.scanEnd}" stop-opacity="0.85"/><stop offset="1" stop-color="${p.scanEnd}" stop-opacity="0"/></linearGradient>
  </defs>`;
}

function renderDesktop(stats, theme) {
  const p = themes[theme];
  const cols = metrics.map(([key, label, index]) => {
    const x = 28 + index * 174;
    const separator = index > 0 ? `<line x1="-20" y1="24" x2="-20" y2="90" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.8"/>` : "";
    return `<g transform="translate(${x} 0)">${separator}<text x="0" y="56" fill="${p.value}" font-family="${mono}" font-size="50" font-weight="800">${pad(stats[key])}</text><text x="0" y="86" fill="${p.label}" font-family="${font}" font-size="16" font-weight="600" letter-spacing="1.1">${label}</text></g>`;
  }).join("");
  const desc = metrics.map(([key, label]) => `${label} ${stats[key]}`).join("，");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="120" viewBox="0 0 1100 120" role="img" aria-labelledby="title desc">
  <title id="title">GitHub 实时数据</title>
  <desc id="desc">${desc}；同步于 ${stats.updated}。</desc>
  ${baseDefs(p)}
  ${cols}
  <line x1="28" y1="104" x2="1072" y2="104" stroke="${p.line}" stroke-width="1.4"/>
  <rect x="28" y="103" width="180" height="2.4" fill="url(#scan)" opacity="0.9"><animate attributeName="x" values="28;892;892" keyTimes="0;0.78;1" dur="6s" repeatCount="indefinite"/></rect>
</svg>
`;
}

function renderMobile(stats, theme) {
  const p = themes[theme];
  const xs = [24, 204, 384];
  const rows = [34, 142];
  const cols = metrics.map(([key, label, index]) => {
    const x = xs[index % 3];
    const top = rows[Math.floor(index / 3)];
    const separator = index % 3 > 0 ? `<line x1="${x - 15}" y1="${top}" x2="${x - 15}" y2="${top + 68}" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.8"/>` : "";
    return `<g>${separator}<text x="${x}" y="${top + 30}" fill="${p.value}" font-family="${mono}" font-size="50" font-weight="800">${pad(stats[key])}</text><text x="${x}" y="${top + 58}" fill="${p.label}" font-family="${font}" font-size="17" font-weight="600" letter-spacing="1.1">${label}</text></g>`;
  }).join("");
  const desc = metrics.map(([key, label]) => `${label} ${stats[key]}`).join("，");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="220" viewBox="0 0 560 220" role="img" aria-labelledby="title desc">
  <title id="title">GitHub 实时数据</title>
  <desc id="desc">${desc}；同步于 ${stats.updated}。</desc>
  ${baseDefs(p)}
  <line x1="24" y1="102" x2="536" y2="102" stroke="${p.separator}" stroke-width="1.2" stroke-dasharray="2 7" opacity="0.8"/>
  ${cols}
  <line x1="24" y1="204" x2="536" y2="204" stroke="${p.line}" stroke-width="1.4"/>
  <rect x="24" y="203" width="140" height="2.4" fill="url(#scan)" opacity="0.9"><animate attributeName="x" values="24;396;396" keyTimes="0;0.78;1" dur="6s" repeatCount="indefinite"/></rect>
</svg>
`;
}

const stats = await collect();
const version = createHash("sha1").update(JSON.stringify([stats.repos, stats.followers, stats.following, stats.contributions, stats.commits, stats.issues])).digest("hex").slice(0, 8);
fs.writeFileSync(path.join(ROOT, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`, "utf8");
for (const theme of ["light", "dark"]) {
  fs.writeFileSync(path.join(ROOT, `stats-desktop-${theme}.svg`), renderDesktop(stats, theme), "utf8");
  fs.writeFileSync(path.join(ROOT, `stats-mobile-${theme}.svg`), renderMobile(stats, theme), "utf8");
}
const readmePath = path.join(ROOT, "README.md");
if (fs.existsSync(readmePath)) {
  const source = fs.readFileSync(readmePath, "utf8");
  const next = source.replace(/(stats-(?:desktop|mobile)-(?:light|dark)\.svg)(?:\?v=[a-f0-9]+)?/g, `$1?v=${version}`);
  if (next !== source) fs.writeFileSync(readmePath, next, "utf8");
}
console.log("updated stats", stats, "version", version);
