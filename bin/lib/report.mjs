// Generate a self-contained HTML dashboard from the ledger + debt scan.
// No dependencies, no backend — a static file the lead opens or publishes.
import { writeFileSync, mkdirSync } from "node:fs";
import { summarize } from "./ledger.mjs";
import { byModule } from "./debt.mjs";

const tone = (debt, cov) => (debt >= 4 || cov < 60 ? "danger" : debt >= 2 || cov < 80 ? "warning" : "success");
const COLORS = { danger: "#d03b3b", warning: "#c98500", success: "#0ca30c" };

export function buildReport(root, ledger, debts, project = "project") {
  const s = summarize(ledger);
  const openDebt = debts.length;
  const modDebt = byModule(debts);

  // Coverage per module: derive from ledger commit files where available; else neutral.
  const modCov = {};
  for (const feat of Object.values(ledger.features || {})) {
    for (const cm of Object.values(feat.commits || {})) {
      for (const mod of cm.modules || []) {
        modCov[mod] ??= { u: 0, t: 0 };
        modCov[mod].t++;
        if (cm.status === "understood") modCov[mod].u++;
      }
    }
  }
  const modules = [...new Set([...modDebt.keys(), ...Object.keys(modCov)])].map((name) => {
    const cov = modCov[name] ? Math.round((modCov[name].u / modCov[name].t) * 100) : 100 - (modDebt.get(name) || 0) * 8;
    const debt = modDebt.get(name) || 0;
    return { name, cov: Math.max(0, Math.min(100, cov)), debt, tone: tone(debt, cov) };
  }).sort((a, b) => b.debt - a.debt || a.cov - b.cov);

  const orphaned = debts.filter((d) => !d.owner).length;
  const rows = modules.map((m) => `
    <div class="row">
      <div class="mod">${m.name}</div>
      <div class="track"><div class="fill" style="width:${m.cov}%;background:${COLORS[m.tone]}"></div></div>
      <div class="cov">${m.cov}%</div>
      <div class="debt" style="color:${m.debt ? COLORS[m.tone] : "var(--muted)"}">${m.debt} debt</div>
    </div>`).join("");

  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${project} — comprehension report</title>
<style>
:root{--bg:#faf9f7;--card:#fff;--line:#e6e4dd;--ink:#1a1a19;--muted:#8a8880;--danger:#d03b3b;--warn:#c98500;--ok:#0ca30c}
@media(prefers-color-scheme:dark){:root{--bg:#1a1a19;--card:#242422;--line:#333330;--ink:#f2f1ec;--muted:#8a8880}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:820px;margin:0 auto;padding:32px 20px}
.head{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
.title{font-size:17px;font-weight:500}.sub{font-size:12px;color:var(--muted)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:24px}
.kpi{background:var(--card);border:.5px solid var(--line);border-radius:10px;padding:16px}
.kpi .l{font-size:13px;color:var(--muted);margin-bottom:6px}.kpi .v{font-size:26px;font-weight:500}
.lbl{font-size:13px;color:var(--muted);margin:0 0 8px}
.list{border:.5px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card)}
.row{display:flex;align-items:center;gap:12px;padding:12px 16px;border-top:.5px solid var(--line)}.row:first-child{border-top:0}
.mod{width:150px;font-size:14px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.track{flex:1;height:8px;background:var(--bg);border-radius:99px;overflow:hidden}.fill{height:100%}
.cov{width:44px;text-align:right;font-size:13px;color:var(--muted)}.debt{min-width:64px;text-align:right;font-size:12px}
.foot{margin-top:14px;font-size:12px;color:var(--muted);display:flex;gap:16px;flex-wrap:wrap}
.note{margin-left:auto}
</style>
<div class="wrap">
  <div class="head">
    <div class="title">${project} — comprehension report</div>
    <div class="sub">generated ${new Date().toISOString().slice(0, 10)}</div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="l">comprehension coverage</div><div class="v">${s.coverage}%</div></div>
    <div class="kpi"><div class="l">open debt</div><div class="v" style="color:var(--danger)">${openDebt}</div></div>
    <div class="kpi"><div class="l">orphaned debt</div><div class="v" style="color:var(--warn)">${orphaned}</div></div>
    <div class="kpi"><div class="l">commits understood</div><div class="v">${s.understood}/${s.total}</div></div>
  </div>
  <p class="lbl">debt by module</p>
  <div class="list">${rows || '<div class="row"><div class="mod">no debt 🎉</div></div>'}</div>
  <div class="foot">
    <span>high risk</span><span>watch</span><span>healthy</span>
    <span class="note">aggregated · no individual dev data</span>
  </div>
</div></html>`;

  mkdirSync(`${root}/.comprehension`, { recursive: true });
  const out = `${root}/.comprehension/report.html`;
  writeFileSync(out, html);
  return out;
}
