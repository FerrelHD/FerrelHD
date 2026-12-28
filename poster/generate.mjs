// Membuat poster SVG untuk profile README.
//   GITHUB_TOKEN=... node generate.mjs   data asli dari GitHub
//   node generate.mjs --demo             data contoh, untuk mengutak-atik desain
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import opentype from "opentype.js";

const here = (p) => new URL(p, import.meta.url);
const config = JSON.parse(readFileSync(here("config.json"), "utf8"));
const DEMO = process.argv.includes("--demo");

const C = { ink: "#0B0E14", panel: "#171C26", paper: "#F3EEE3", red: "#E23636", blue: "#0055B8", sky: "#7FB2EA", grey: "#7B8494" };
const LANG = [C.red, C.sky, C.paper, C.blue, C.grey];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const W = 880, CX = 440, CY = 572;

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

// Sudut jam 12 = 0, searah jarum jam, satu putaran = 53 minggu.
const WEEKS = 53;
let turn = 0; // putaran jaring, dalam minggu
const angle = (week) => ((week + turn) / WEEKS) * 2 * Math.PI - Math.PI / 2;
const at = (r, a) => [CX + r * Math.cos(a), CY + r * Math.sin(a)];
const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const arc = (r, a, b) => `M${p(at(r, a))}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${p(at(r, b))}`;

// Teks melengkung. Di paruh bawah arahnya dibalik supaya tidak terbaca terbalik.
function curved(s, r, mid, { f = "bold", size = 19, fill = C.paper } = {}) {
  const flip = Math.sin(mid) > 0.05, dir = flip ? -1 : 1, base = r - dir * size * 0.35;
  let a = mid - (dir * widthOf(s, f, size)) / base / 2, out = "";
  for (const ch of String(s)) {
    const w = widthOf(ch, f, size), here = a + (dir * w) / base / 2;
    if (ch !== " ") out += `<path transform="translate(${p(at(base, here))}) rotate(${((here * 180) / Math.PI + (flip ? -90 : 90)).toFixed(2)})" d="${F[f].getPath(ch, -w / 2, 0, size).toPathData(1)}"/>`;
    a += (dir * w) / base;
  }
  return `<g fill="${fill}">${out}</g>`;
}

function svg(h, title, body, demoY = null) {
  const demo = DEMO && demoY !== null ? `<rect x="${W - 182}" y="${demoY}" width="158" height="32" rx="16" fill="${C.ink}"/>${text(W - 103, demoY + 22, "SAMPLE DATA", { f: "bold", size: 17, anchor: "middle" })}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
.spin{transform-origin:${CX}px ${CY}px;animation:spin 1.4s cubic-bezier(.16,1,.3,1) both}
.draw{stroke-dasharray:1;animation:draw 1.2s .5s cubic-bezier(.16,1,.3,1) both}
@keyframes spin{from{transform:rotate(-50deg) scale(.55)}}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){.spin,.draw{animation:none}}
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
  const month = Array(12).fill(0);
  let total = 0, active = 0, run = 0, streak = { n: 0, end: 0 }, best = { n: 0, date: null };
  for (const [i, d] of days.entries()) {
    month[+d.date.slice(5, 7) - 1] += d.n;
    total += d.n;
    if (d.n) active++;
    run = d.n ? run + 1 : 0;
    if (run > streak.n) streak = { n: run, end: i };
    if (d.n > best.n) best = d;
  }
  return { year, days, month, total, active, streak, best, langs: languages(repos) };
}

// ---------- kartu ----------
// Satu jaring untuk satu tahun: benang = minggu, simpul = hari. Semua statistik menempel di jaringnya.
function web(d) {
  const R0 = 132, R1 = 300, RM = 326, RS = 368;
  const first = new Date(Date.UTC(d.year, 0, 1)), shift = first.getUTCDay();
  const dayNo = (date) => Math.round((new Date(date) - first) / 864e5);
  const week = (i) => Math.min(Math.floor((i + shift) / 7), WEEKS - 1);
  const ring = (i) => R0 + ((R1 - R0) * i) / 6;
  let s = `<circle cx="${CX}" cy="${CY}" r="396" fill="${C.ink}"/>`;

  // Bulan tersibuk jadi irisan biru
  const m = d.month.indexOf(Math.max(...d.month));
  const span = (i) => [dayNo(Date.UTC(d.year, i, 1)), dayNo(Date.UTC(d.year, i + 1, 0))].map((x, j) => angle((x + shift) / 7 - 0.5 + (j ? 1 / 7 : 0)));
  if (d.total) {
    const [x, y] = span(m), r = 336, q = 118;
    s += `<path d="${arc(r, x, y)}L${p(at(q, y))}A${q} ${q} 0 0 0 ${p(at(q, x))}Z" fill="${C.blue}" stroke="${C.blue}" stroke-width="16" stroke-linejoin="round"/>`;
  }
  MONTHS.forEach((name, i) => {
    const [x, y] = span(i), hot = i === m && d.total;
    s += curved(hot ? `${name} ${num(d.month[i])}` : name, RM, (x + y) / 2, { size: hot ? 20 : 18, fill: hot ? C.paper : "#A3AEC0" });
  });

  // Jaring
  let threads = "", knots = "";
  for (let w = 0; w < WEEKS; w++) threads += `M${p(at(R0 - 14, angle(w)))}L${p(at(R1 + 8, angle(w)))}`;
  for (let i = 0; i < 7; i++) {
    threads += `M${p(at(ring(i), angle(0)))}`;
    for (let w = 0; w < WEEKS; w++) threads += `Q${p(at(ring(i) - 4, angle(w + 0.5)))} ${p(at(ring(i), angle(w + 1)))}`;
  }
  const max = Math.max(d.best.n, 1), spot = (i) => at(ring((i + shift) % 7), angle(week(i)));
  // Empat ukuran tetap, cukup kecil supaya cincin paling dalam pun tidak berhimpitan.
  const SIZES = [2.8, 4.1, 5.5, 7];
  let idle = "";
  for (const day of d.days) {
    const [x, y] = spot(dayNo(day.date)).map((v) => v.toFixed(1));
    if (!day.n) idle += `<circle cx="${x}" cy="${y}" r="1.7"/>`;
    else if (day.date !== d.best.date) knots += `<circle cx="${x}" cy="${y}" r="${SIZES[Math.ceil(4 * Math.sqrt(day.n / max)) - 1]}"/>`;
  }
  let net = `<path d="${threads}" fill="none" stroke="${C.sky}" stroke-opacity=".2" stroke-width="1"/><g fill="${C.sky}" fill-opacity=".55">${idle}</g><g fill="${C.paper}">${knots}</g>`;
  if (d.best.date) {
    const [x, y] = spot(dayNo(d.best.date));
    net += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="${C.red}" stroke="${C.paper}" stroke-width="3"/>`;
  }
  s += `<g class="spin">${net}</g>`;

  // Streak terpanjang jadi busur merah di tepi
  if (d.streak.n) {
    const x = angle(week(d.streak.end - d.streak.n + 1) - 0.35), y = angle(week(d.streak.end) + 0.35);
    const label = `${plural(d.streak.n, "day")} in a row`, need = (widthOf(label, "bold", 23) + 20) / RS;
    s += `<path class="draw" pathLength="1" d="${arc(RS, x, y)}" fill="none" stroke="${C.red}" stroke-width="38" stroke-linecap="round"/>`;
    // Kalau busurnya terlalu pendek, labelnya pindah ke sebelahnya.
    const beside = y - x < need, side = y + need / 2 + 0.09;
    s += curved(label, RS, beside ? side : (x + y) / 2, { size: 23 });
  }

  // Bahasa jadi cincin di tengah
  const pad = 0.13;
  let t = -Math.PI / 2;
  d.langs.forEach((l, i) => {
    const w = l.share * 2 * Math.PI;
    s += `<path d="${arc(100, t + pad / 2, t + Math.max(w - pad / 2, pad / 2 + 0.01))}" fill="none" stroke="${LANG[i]}" stroke-width="11" stroke-linecap="round"/>`;
    t += w;
  });
  s += text(CX, CY + 10, num(d.total), { f: "big", size: 46, anchor: "middle", max: 158 });
  s += text(CX, CY + 40, `in ${d.year}`, { f: "bold", size: 22, anchor: "middle" });
  return s;
}

const summary = (d) => `${config.name.join(" ")}. ${config.role.join(" ")}. ${d.year} on GitHub drawn as a web: ${plural(d.total, "contribution")}, longest streak ${plural(d.streak.n, "day")}, ${plural(d.active, "active day")}, at most ${num(d.best.n)} in a day. Languages: ${langNames(d).join(", ")}.`;
const langNames = (d) => d.langs.map((l) => `${l.name} ${Math.round(l.share * 100)}%`);
const shortDate = (iso) => { const [, m, day] = iso.split("-"); return `${+day} ${MONTHS[m - 1].slice(0, 3)}`; };

// Tegak, untuk layar HP
function tall(d) {
  const H = 1064;
  turn = 0;
  const [a, b] = config.name.map((s) => s.toUpperCase());

  // Nama dan bio
  const size = fit(`${a} ${b}`, "big", 120, 792), gap = widthOf(`${a} `, "big", size);
  let s = `<rect width="${W}" height="${H}" rx="72" fill="${C.red}"/>`;
  s += text(44, 124, a, { f: "big", size, fill: C.ink }) + text(44 + gap, 124, b, { f: "big", size });
  s += config.role.map((l, i) => text(46, 178 + i * 30, l, { f: "bold", size: 23, max: 250 })).join("");
  s += config.quote.map((l, i) => text(W - 46, 178 + i * 28, l, { size: 21, anchor: "end", max: 230 })).join("");
  s += web(d);

  // Sudut bawah
  s += text(44, 914, num(d.active), { f: "big", size: 48 }) + text(46, 946, d.active === 1 ? "active day" : "active days", { f: "bold", size: 22 });
  s += text(W - 44, 914, num(d.best.n), { f: "big", size: 48, anchor: "end" }) + text(W - 46, 946, d.best.date ? `busiest day, ${shortDate(d.best.date)}` : "in a day", { f: "bold", size: 22, anchor: "end" });

  // Keterangan bahasa
  const names = langNames(d);
  const row = (z) => names.reduce((q, n) => q + 24 + widthOf(n, "bold", z) + 24, -24);
  let z = 21;
  while (z > 12 && row(z) > 736) z -= 0.5;
  s += `<rect x="32" y="980" width="${W - 64}" height="56" rx="28" fill="${C.ink}"/>`;
  if (!names.length) s += text(CX, 1015, "No languages found yet", { f: "bold", size: 21, anchor: "middle" });
  let x = CX - row(z) / 2;
  names.forEach((n, i) => {
    s += `<circle cx="${(x + 8).toFixed(1)}" cy="1008" r="8" fill="${LANG[i]}"/>` + text(x + 24, 1015, n, { f: "bold", size: z });
    x += 48 + widthOf(n, "bold", z);
  });
  return svg(H, summary(d), s, 26);
}

// Melebar, untuk layar laptop. Jaringnya terpotong bingkai merah di kanan bawah.
function wide(d) {
  const H = 520, zoom = 0.733, cx = 672, cy = 312;
  // Hari terbaru selalu dekat jam 12, jadi bulan-bulan terakhir tidak pernah terpotong.
  const last = d.days.length - 1 + new Date(Date.UTC(d.year, 0, 1)).getUTCDay();
  turn = WEEKS - 2 - Math.min(Math.floor(last / 7), WEEKS - 1);
  const [a, b] = config.name.map((s) => s.toUpperCase());
  const size = Math.min(fit(a, "big", 90, 334), fit(b, "big", 90, 334));
  let s = `<clipPath id="card"><rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="42"/></clipPath><rect width="${W}" height="${H}" rx="56" fill="${C.red}"/>`;
  s += `<g clip-path="url(#card)"><g transform="translate(${cx - CX * zoom} ${cy - CY * zoom}) scale(${zoom})">${web(d)}</g></g>`;
  s += text(41, 98, a, { f: "big", size, fill: C.ink }) + text(41, 98 + size * 1.08, b, { f: "big", size });
  s += config.role.map((l, i) => text(44, 218 + i * 31, l, { f: "bold", size: 25, max: 330 })).join("");

  const facts = [[num(d.active), d.active === 1 ? "active day" : "active days"], [num(d.best.n), d.best.date ? `on ${shortDate(d.best.date)}, my best` : "in a day"]];
  const indent = 44 + Math.max(...facts.map(([n]) => widthOf(n, "big", 38))) + 14;
  facts.forEach(([n, l], i) => (s += text(42, 326 + i * 46, n, { f: "big", size: 38 }) + text(indent, 324 + i * 46, l, { f: "bold", size: 21, max: 372 - indent })));

  const names = langNames(d), rows = names.length > 3 ? [names.slice(0, 3), names.slice(3)] : [names];
  const row = (r, z) => r.reduce((q, n) => q + 22 + widthOf(n, "bold", z) + 20, -20);
  let z = 17;
  while (z > 11 && Math.max(...rows.map((r) => row(r, z))) > 324) z -= 0.5;
  s += `<rect x="28" y="404" width="364" height="88" rx="34" fill="${C.ink}"/>`;
  if (!names.length) s += text(56, 455, "No languages found yet", { f: "bold", size: 19 });
  rows.forEach((r, j) => {
    let x = 50;
    const y = rows.length > 1 ? 440 + j * 30 : 455;
    r.forEach((n, i) => {
      s += `<circle cx="${(x + 7).toFixed(1)}" cy="${y - 6}" r="7" fill="${LANG[j * 3 + i]}"/>` + text(x + 22, y, n, { f: "bold", size: z });
      x += 42 + widthOf(n, "bold", z);
    });
  });
  return svg(H, summary(d), s, 14);
}

// Pil jumlah kunjungan. Penghitungnya hits.sh, dipasang sebagai gambar 1px di README.
async function profileViews() {
  if (DEMO) return "1,284";
  const res = await fetch(`https://hits.sh/github.com/${config.login}.svg?label=views`, { signal: AbortSignal.timeout(15000) });
  const count = (await res.text()).match(/<title>[^<]*?:\s*([\d.,]+\s?[kKmM]?)\s*<\/title>/)?.[1];
  if (!res.ok || !count) throw new Error(`jawaban hits.sh tidak dikenali (${res.status})`);
  return /^\d+$/.test(count) ? num(count) : count;
}

function viewsPill(count) {
  const H = 64, label = count === "1" ? "profile view" : "profile views";
  const inner = Math.max(widthOf(count, "big", 25) + 40, 64), w = Math.ceil(8 + inner + 16 + widthOf(label, "bold", 23) + 28);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="${count} ${label}">
<title>${count} ${label}</title>
<rect width="${w}" height="${H}" rx="32" fill="${C.red}"/><rect x="8" y="8" width="${inner.toFixed(1)}" height="48" rx="24" fill="${C.ink}"/>
${text(8 + inner / 2, 41, count, { f: "big", size: 25, anchor: "middle" })}${text(8 + inner + 16, 40, label, { f: "bold", size: 23 })}
</svg>`;
}

// ---------- tulis file ----------
const range = period();
const d = summarize(DEMO ? sample(range) : await fromGitHub(range), range);
mkdirSync(here("cards/"), { recursive: true });
writeFileSync(here("cards/web.svg"), tall(d));
writeFileSync(here("cards/web-wide.svg"), wide(d));
// Kalau penghitungnya sedang mati, pil yang lama dibiarkan dan poster tetap diperbarui.
try {
  writeFileSync(here("cards/views.svg"), viewsPill(await profileViews()));
} catch (e) {
  console.warn(`Jumlah kunjungan dilewati: ${e.message}`);
}
console.log(`${d.year}: ${d.total} kontribusi, streak ${d.streak.n} hari${DEMO ? " (data contoh)" : ""}`);
