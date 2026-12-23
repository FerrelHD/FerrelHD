// Membuat kartu SVG untuk profile README.
//   GITHUB_TOKEN=... node generate.mjs   data asli dari GitHub
//   node generate.mjs --demo             data contoh, untuk mengutak-atik desain
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import opentype from "opentype.js";

const here = (p) => new URL(p, import.meta.url);
const config = JSON.parse(readFileSync(here("config.json"), "utf8"));
const DEMO = process.argv.includes("--demo");

const C = { ink: "#0B0E14", panel: "#171C26", paper: "#F3EEE3", red: "#E23636", blue: "#0055B8", sky: "#7FB2EA", grey: "#7B8494" };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const W = 880;

// ---------- teks ----------
// Huruf diubah jadi path, jadi SVG tidak perlu memuat font sama sekali.
const font = (p) => {
  const b = readFileSync(here(`node_modules/@fontsource/${p}-normal.woff`));
  return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const F = { big: font("unbounded/files/unbounded-latin-800"), body: font("space-grotesk/files/space-grotesk-latin-500"), bold: font("space-grotesk/files/space-grotesk-latin-700") };
const widthOf = (s, f, size) => F[f].getAdvanceWidth(String(s), size);
const fit = (s, f, size, max) => Math.min(size, (size * max) / widthOf(s, f, size));

function text(x, y, s, { f = "body", size = 22, fill = C.paper, anchor = "start", max = Infinity } = {}) {
  size = fit(s, f, size, max);
  const w = widthOf(s, f, size);
  const left = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
  return `<path fill="${fill}" d="${F[f].getPath(String(s), left, y, size).toPathData(1)}"/>`;
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const num = (n) => Number(n).toLocaleString("en-US");
const plural = (n, w) => `${num(n)} ${w}${n === 1 ? "" : "s"}`;
const tile = (x, y, w, h, fill, r = 36) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

function svg(h, title, body, demoY = null) {
  const demo = DEMO && demoY !== null ? `${tile(W - 182, demoY, 158, 32, C.ink, 16)}${text(W - 103, demoY + 22, "SAMPLE DATA", { f: "bold", size: 17, anchor: "middle" })}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
.spin{transform-origin:648px 226px;animation:spin 1.4s cubic-bezier(.16,1,.3,1) both}
.bar{transform-box:fill-box;transform-origin:bottom;animation:bar .8s cubic-bezier(.16,1,.3,1) both}
@keyframes spin{from{transform:rotate(-50deg) scale(.55)}}
@keyframes bar{from{transform:scaleY(0)}}
@media (prefers-reduced-motion:reduce){.spin,.bar{animation:none}}
</style>
${body}${demo}
</svg>`;
}

// ---------- data ----------
function period() {
  const now = new Date();
  // Januari masih kosong, jadi tahun lalu tetap ditampilkan sampai Februari.
  const year = now.getUTCMonth() === 0 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
  const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59));
  return { year, from: new Date(Date.UTC(year, 0, 1)), to: now < end ? now : end };
}

async function fromGitHub({ from, to }) {
  if (!process.env.GITHUB_TOKEN) throw new Error("GITHUB_TOKEN belum diisi. Untuk data contoh, jalankan dengan --demo.");
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){
    contributionsCollection(from:$from,to:$to){
      contributionCalendar{weeks{contributionDays{date contributionCount}}}
      commitContributionsByRepository(maxRepositories:100){contributions{totalCount} repository{...langs}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){nodes{...langs}}}}
    fragment langs on Repository{languages(first:8,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login: config.login, from, to } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors || !json.data?.user) throw new Error(`GitHub API: ${JSON.stringify(json.errors ?? json)}`);
  const { contributionsCollection: cc, repositories } = json.data.user;
  const days = cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, n: d.contributionCount }));
  let repos = cc.commitContributionsByRepository.map((r) => ({ weight: r.contributions.totalCount, edges: r.repository.languages.edges }));
  if (!repos.some((r) => r.edges.length)) repos = repositories.nodes.map((r) => ({ weight: 1, edges: r.languages.edges }));
  return { days, repos };
}

function sample({ from, to }) {
  let s = 11;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const heat = [0.2, 0.3, 0.3, 0.5, 0.4, 0.5, 0.7, 0.6, 1, 0.9, 0.8, 0.6];
  const days = [];
  for (let t = +from; t <= +to; t += 864e5) {
    const d = new Date(t), h = heat[d.getUTCMonth()];
    days.push({ date: d.toISOString().slice(0, 10), n: rnd() < 0.3 + h * 0.5 ? Math.ceil(rnd() ** 2 * 14 * h) : 0 });
  }
  const mix = [["TypeScript", 46], ["JavaScript", 22], ["PHP", 14], ["CSS", 11], ["Swift", 7]];
  return { days, repos: [{ weight: 1, edges: mix.map(([name, size]) => ({ size, node: { name } })) }] };
}

function languages(repos) {
  const sum = new Map();
  for (const { weight, edges } of repos) {
    const all = edges.reduce((a, e) => a + e.size, 0);
    for (const e of edges) sum.set(e.node.name, (sum.get(e.node.name) ?? 0) + (weight * e.size) / all);
  }
  const total = [...sum.values()].reduce((a, b) => a + b, 0);
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, v]) => ({ name, share: v / total }));
  const rest = 1 - top.reduce((a, l) => a + l.share, 0);
  if (top.length && rest > 0.005) top.push({ name: "Other", share: rest });
  return top;
}

function summarize({ days, repos }, { year, to }) {
  days = days.filter((d) => d.date.startsWith(String(year)) && d.date <= to.toISOString().slice(0, 10));
  const month = Array(12).fill(0), weekday = Array(7).fill(0);
  let total = 0, active = 0, run = 0, streak = 0, best = { n: 0, date: null };
  for (const d of days) {
    month[+d.date.slice(5, 7) - 1] += d.n;
    weekday[new Date(d.date).getUTCDay()] += d.n;
    total += d.n;
    if (d.n) active++;
    run = d.n ? run + 1 : 0;
    streak = Math.max(streak, run);
    if (d.n > best.n) best = d;
  }
  return { year, days, month, weekday, total, active, streak, best, langs: languages(repos) };
}

// ---------- kartu ----------
// Jaring kontribusi: satu benang = satu minggu, satu simpul = satu hari.
function web(d, cx, cy, r0, r1) {
  const first = new Date(Date.UTC(d.year, 0, 1)), shift = first.getUTCDay(), weeks = 53;
  const at = (w, r) => { const a = (w / weeks) * 2 * Math.PI - Math.PI / 2; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
  const ring = (i) => r0 + ((r1 - r0) * i) / 6;
  const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let threads = "";
  for (let w = 0; w < weeks; w++) threads += `M${p(at(w, r0))}L${p(at(w, r1 + (w % 4 ? 0 : 400)))}`;
  for (let i = 0; i < 7; i++) {
    threads += `M${p(at(0, ring(i)))}`;
    for (let w = 0; w < weeks; w++) threads += `Q${p(at(w + 0.5, ring(i) - 4))} ${p(at(w + 1, ring(i)))}`;
  }
  const max = Math.max(d.best.n, 1);
  let knots = "";
  for (const day of d.days) {
    if (!day.n) continue;
    const i = Math.round((new Date(day.date) - first) / 864e5) + shift;
    // Hari terakhir di beberapa tahun jatuh di minggu ke-54, ditumpuk ke minggu terakhir.
    const [x, y] = at(Math.min(Math.floor(i / 7), weeks - 1), ring(i % 7));
    knots += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.2 + 5.8 * Math.sqrt(day.n / max)).toFixed(1)}"/>`;
  }
  return `<path d="${threads}" fill="none" stroke="${C.ink}" stroke-width="1.1" stroke-opacity=".6"/><g fill="${C.paper}">${knots}</g>`;
}

function hero(d) {
  const H = 452, cx = 648, cy = 226;
  const [a, b] = config.name.map((s) => s.toUpperCase());
  const size = Math.min(fit(a, "big", 90, 338), fit(b, "big", 90, 338));
  const total = num(d.total);
  const body = `<defs><clipPath id="c">${tile(416, 0, 464, H, "#fff", 48)}</clipPath></defs>
${tile(0, 0, 404, 232, C.panel, 48)}
${text(33, 102, a, { f: "big", size })}
${text(33, 102 + size * 1.2, b, { f: "big", size, fill: C.red })}
${tile(0, 244, 404, 208, C.blue, 48)}
${config.role.map((l, i) => text(36, 298 + i * 32, l, { f: "bold", size: 27, max: 332 })).join("")}
${config.quote.map((l, i) => text(36, 380 + i * 28, l, { size: 22, max: 332 })).join("")}
<g clip-path="url(#c)"><rect x="416" width="464" height="${H}" fill="${C.red}"/>
<g class="spin">${web(d, cx, cy, 82, 200)}</g>
<circle cx="${cx}" cy="${cy}" r="70" fill="${C.ink}"/></g>
${text(cx, cy + 10, total, { f: "big", size: 40, anchor: "middle", max: 112 })}
${text(cx, cy + 38, `in ${d.year}`, { f: "bold", size: 20, anchor: "middle" })}`;
  return svg(H, `${config.name.join(" ")}. ${config.role.join(" ")}. ${total} GitHub contributions in ${d.year}, drawn as a web with one thread per week and one knot per active day.`, body, H - 44);
}

function stats(d) {
  const H = 636, top = (a) => a.indexOf(Math.max(...a));
  const m = top(d.month), w = top(d.weekday), peak = Math.max(...d.month, 1), none = d.total === 0;

  // Kontribusi per bulan
  let s = tile(0, 0, 568, 290, C.blue) + text(36, 52, "Contributions by month", { f: "bold", size: 24 });
  d.month.forEach((v, i) => {
    const x = 36 + i * 42, h = Math.max(6, (v / peak) * 150);
    s += `<rect class="bar" style="animation-delay:${(i * 0.04).toFixed(2)}s" x="${x}" y="${(238 - h).toFixed(1)}" width="34" height="${h.toFixed(1)}" rx="${Math.min(17, h / 2).toFixed(1)}" fill="${i === m && !none ? C.paper : C.sky}"/>`;
    s += text(x + 17, 265, MONTHS[i][0], { f: "bold", size: 18, anchor: "middle" });
  });

  // Streak terpanjang
  s += tile(580, 0, 300, 290, C.paper) + text(730, 52, "Longest streak", { f: "bold", size: 24, fill: C.ink, anchor: "middle" });
  s += text(730, 192, d.streak, { f: "big", size: 124, fill: C.red, anchor: "middle", max: 236 });
  s += text(730, 250, d.streak === 1 ? "day in a row" : "days in a row", { f: "bold", size: 24, fill: C.ink, anchor: "middle" });

  // Tiga panel bawah, angkanya disamakan ukurannya
  const cells = [
    [C.red, "Best month", none ? "None yet" : MONTHS[m], plural(d.month[m], "contribution")],
    [C.panel, "Best weekday", none ? "None yet" : DAYS[w], plural(d.weekday[w], "contribution")],
    [C.panel, "Days active", num(d.active), none ? "so far" : `Most in a day: ${num(d.best.n)}`],
  ];
  const cw = (W - 24) / 3, size = Math.min(...cells.map((c) => fit(c[2], "big", 40, cw - 60)));
  cells.forEach(([fill, label, value, note], i) => {
    const x = i * (cw + 12), tx = x + 30;
    s += tile(x, 302, cw, 162, fill) + text(tx, 346, label, { f: "bold", size: 21 }) + text(tx, 397, value, { f: "big", size }) + text(tx, 435, note, { size: 20, max: cw - 60 });
  });

  // Bahasa
  const colors = [C.red, C.sky, C.paper, C.blue, C.grey], names = d.langs.map((l) => `${l.name} ${Math.round(l.share * 100)}%`);
  const gap = 26, full = W - 72, seg = full - 6 * (d.langs.length - 1);
  const row = (z) => names.reduce((a, n) => a + 22 + widthOf(n, "bold", z) + gap, -gap);
  let x = 36, lx = 36, z = 20;
  while (z > 12 && row(z) > full) z -= 0.5;
  s += tile(0, 476, W, 160, C.panel) + text(36, 522, d.langs.length ? "What I write" : "No languages found yet", { f: "bold", size: 24 });
  d.langs.forEach((l, i) => {
    const lw = l.share * seg;
    s += tile(x.toFixed(1), 542, lw.toFixed(1), 32, colors[i], Math.min(16, lw / 2).toFixed(1));
    x += lw + 6;
    s += `<circle cx="${(lx + 7).toFixed(1)}" cy="600" r="7" fill="${colors[i]}"/>` + text(lx + 22, 607, names[i], { f: "bold", size: z });
    lx += 22 + widthOf(names[i], "bold", z) + gap;
  });
  return svg(H, `${d.year} on GitHub: ${plural(d.total, "contribution")}, longest streak ${plural(d.streak, "day")}, active on ${plural(d.active, "day")}. Languages: ${names.join(", ")}.`, s, 500);
}

function project(p, i) {
  const H = 144, [side, mark] = [[C.red, C.paper], [C.blue, C.paper], [C.paper, C.ink], [C.sky, C.ink]][i % 4];
  const body = `${tile(0, 0, W, H, C.panel, 48)}
<circle cx="${W - 72}" cy="72" r="48" fill="${side}"/>
<path d="M${W - 86} 86L${W - 59} 59M${W - 82} 58H${W - 58}V82" fill="none" stroke="${mark}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
${text(40, 58, p.title, { f: "big", size: 29, max: 690 })}
${text(40, 91, p.text, { size: 22, max: 690 })}
${text(40, 120, p.stack, { size: 19, fill: C.sky, max: 690 })}`;
  return svg(H, `${p.title}: ${p.text}. ${p.stack}.`, body);
}

// ---------- tulis file ----------
const range = period();
const d = summarize(DEMO ? sample(range) : await fromGitHub(range), range);
mkdirSync(here("cards/"), { recursive: true });
const cards = { hero: hero(d), stats: stats(d) };
config.projects.forEach((p, i) => (cards[p.file] = project(p, i)));
for (const [name, content] of Object.entries(cards)) writeFileSync(here(`cards/${name}.svg`), content);
console.log(`${d.year}: ${d.total} kontribusi, streak ${d.streak} hari${DEMO ? " (data contoh)" : ""}`);
