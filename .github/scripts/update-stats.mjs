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

async function getText(url) {
  const response = await fetch(url, {
    headers: {
      ...headers,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9"
    }
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.text();
}

async function getContributions() {
  const html = await getText(`https://github.com/users/${USER}/contributions`);
  const match = html.match(/id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions\s+in\s+the\s+last\s+year/i);
  if (!match) throw new Error("contribution total not found");
  return Number(match[1].replace(/,/g, ""));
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
    safe(() => getContributions(), prev.contributions),
    safe(() => getJson(`https://api.github.com/search/issues?q=${encodeURIComponent(`author:${USER} type:issue`)}&per_page=1`), { total_count: prev.issues }),
    safe(() => getJson(`https://api.github.com/search/commits?q=${encodeURIComponent(`author:${USER} -repo:${USER}/${USER}`)}&per_page=1`), { total_count: prev.commits })
  ]);
  const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit" }).format(new Date());
  return {
    repos: Number(user.public_repos ?? prev.repos ?? 0),
    followers: Number(user.followers ?? prev.followers ?? 0),
    following: Number(user.following ?? prev.following ?? 0),
    contributions: Number(contributions ?? prev.contributions ?? 0),
    commits: Number(commits.total_count ?? prev.commits ?? 0),
    issues: Number(issues.total_count ?? prev.issues ?? 0),
    updated: now.replace("-", ".")
  };
}

const metrics = [
  { key: "repos", label: "公开仓库" },
  { key: "followers", label: "关注者" },
  { key: "following", label: "关注" },
  { key: "contributions", label: "年度贡献" },
  { key: "commits", label: "提交" },
  { key: "issues", label: "议题" }
];

const buttonThemes = {
  light: {
    bgStart: "#06102B", bgEnd: "#0A1B45", stroke: "#2A4AB0", number: "#F2F8FF", label: "#B6C8EC", arrow: "#B9E6FE",
    accents: { repos: "#3A7BFF", followers: "#B9E6FE", following: "#63A8FF", contributions: "#F06A45", commits: "#5C8DFF", issues: "#D96550" }
  },
  dark: {
    bgStart: "#071025", bgEnd: "#0B1C3B", stroke: "#3358D6", number: "#F3F8FF", label: "#A6C0EA", arrow: "#D7F5FF",
    accents: { repos: "#5595FF", followers: "#D7F5FF", following: "#63A8FF", contributions: "#FF8A68", commits: "#6B98FF", issues: "#F07862" }
  }
};

const pad = (value) => String(value).padStart(2, "0");

function renderButton(stats, metric, theme) {
  const p = buttonThemes[theme];
  const accent = p.accents[metric.key];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="90" viewBox="0 0 150 90" role="img" aria-label="${metric.label} ${stats[metric.key]}">
  <title>${metric.label} ${stats[metric.key]}</title>
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.bgStart}"/><stop offset="1" stop-color="${p.bgEnd}"/></linearGradient></defs>
  <rect x="1.5" y="1.5" width="147" height="87" rx="14" fill="url(#bg)" stroke="${p.stroke}" stroke-width="1.5"/>
  <rect x="15" y="16" width="22" height="3" rx="1.5" fill="${accent}"><animate attributeName="opacity" values="0.55;1;0.55" dur="3.2s" repeatCount="indefinite"/></rect>
  <path d="M124 25L136 13M126 13H136V23" fill="none" stroke="${p.arrow}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.88"/>
  <text x="15" y="57" fill="${p.number}" font-family="${mono}" font-size="38" font-weight="800">${pad(stats[metric.key])}</text>
  <text x="15" y="78" fill="${p.label}" font-family="${font}" font-size="14.5" font-weight="600" letter-spacing="0.8">${metric.label}</text>
</svg>
`;
}

const stats = await collect();
const version = createHash("sha1").update(JSON.stringify([stats.repos, stats.followers, stats.following, stats.contributions, stats.commits, stats.issues])).digest("hex").slice(0, 8);
fs.writeFileSync(path.join(ROOT, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`, "utf8");
const readmePath = path.join(ROOT, "README.md");
const source = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, "utf8") : "";
const previousVersion = source.match(/stat-(?:repos|followers|following|contributions|commits|issues)-(?:light|dark)-([a-f0-9]{8})\.svg/)?.[1] ?? null;
const versionsToKeep = new Set([version, previousVersion].filter(Boolean));
const legacyPattern = /^stat-(?:repos|followers|following|contributions|commits|issues)-(?:light|dark)\.svg$/;
const versionedPattern = /^stat-(?:repos|followers|following|contributions|commits|issues)-(?:light|dark)-([a-f0-9]{8})\.svg$/;
for (const file of fs.readdirSync(ROOT)) {
  if (legacyPattern.test(file)) fs.rmSync(path.join(ROOT, file));
  const match = file.match(versionedPattern);
  if (match && !versionsToKeep.has(match[1])) fs.rmSync(path.join(ROOT, file));
}
for (const theme of ["light", "dark"]) {
  for (const metric of metrics) {
    fs.writeFileSync(path.join(ROOT, `stat-${metric.key}-${theme}-${version}.svg`), renderButton(stats, metric, theme), "utf8");
  }
}
if (source) {
  const next = source.replace(/(stat-(?:repos|followers|following|contributions|commits|issues)-(?:light|dark))(?:-[a-f0-9]{8})?\.svg(?:\?v=[a-f0-9]+)?/g, `$1-${version}.svg`);
  if (next !== source) fs.writeFileSync(readmePath, next, "utf8");
}
console.log("updated button stats", stats, "version", version);
