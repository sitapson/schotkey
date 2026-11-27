// Measures the drawn area of each supplied icon (imgs/icons/*.svg) so keys can centre and
// scale the artwork itself rather than its page. Uses headless Edge/Chrome to lay out the
// SVGs, then writes imgs/icons/bounds.json. Re-run after adding or editing icons:
//   node scripts/measure-icons.mjs
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

const dir = "com.sctelemetry.deck.sdPlugin/imgs/icons";
const files = readdirSync(dir).filter((f) => f.endsWith(".svg"));
// Power icons with four corner bars around a symbol (the bars can be replaced by pips or dropped).
// Listed by name: other power-*.svg files (e.g. power-plant-01.svg) have no bars.
const SYMBOL_FILES = ["power.svg", "power-coolers.svg", "power-engines.svg", "power-gravity.svg", "power-life-support.svg", "power-quantum.svg", "power-shields.svg", "power-weapons.svg"];
const browser = [
	"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
	"C:/Program Files/Microsoft/Edge/Application/msedge.exe",
	"C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(existsSync);
if (!browser) throw new Error("Needs Microsoft Edge or Chrome installed to measure icons.");

const items = files.map((f) => `<div data-f="${f}">${readFileSync(join(dir, f), "utf8").replace(/<\?xml[\s\S]*?\?>/, "")}</div>`).join("");
const html = `<html><body>${items}<pre id="out"></pre><script>
const out = {};
// Exact drawn area, in the SVG's own units: trace every shape's outline (many points along it)
// through its transforms. getBBox() isn't enough: it boxes each rotated piece in an upright
// rectangle, which can make an icon with rotated parts measure far bigger than it is.
function tightBox(svg, root) {
  const toPage = svg.getScreenCTM().inverse();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of root.querySelectorAll("path,polygon,polyline,circle,ellipse,rect,line")) {
    if (typeof el.getTotalLength !== "function") continue;
    const m = toPage.multiply(el.getScreenCTM());
    const len = el.getTotalLength();
    const n = Math.max(64, Math.min(4000, Math.ceil(len * 4)));
    for (let i = 0; i <= n; i++) {
      const p = el.getPointAtLength((len * i) / n).matrixTransform(m);
      if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y;
    }
  }
  return { x: +x0.toFixed(2), y: +y0.toFixed(2), w: +(x1 - x0).toFixed(2), h: +(y1 - y0).toFixed(2) };
}
for (const d of document.querySelectorAll("div[data-f]")) {
  const svg = d.querySelector("svg");
  // Ignore invisible frame rectangles (fill:none) so only artwork counts.
  for (const r of svg.querySelectorAll("rect")) if ((r.getAttribute("style") || "").includes("fill:none")) r.remove();
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
  while (svg.firstChild) g.appendChild(svg.firstChild);
  svg.appendChild(g);
  out[d.dataset.f] = tightBox(svg, g);
  // Power icons: four corner bars around a symbol. The plugin replaces the bars with pips (or
  // drops them), so record which shapes they are and the symbol's own area ("file#symbol").
  // The bars are the four shapes whose centres sit farthest from the icon's centre.
  if (${JSON.stringify(SYMBOL_FILES)}.includes(d.dataset.f)) {
    const all = g.getBoundingClientRect();
    const mid = [all.x + all.width / 2, all.y + all.height / 2];
    const shapes = [...g.querySelectorAll("path,polygon,circle,ellipse,rect")].map((el) => {
      const r = el.getBoundingClientRect();
      return { el, d: Math.hypot(r.x + r.width / 2 - mid[0], r.y + r.height / 2 - mid[1]) };
    }).sort((a, b) => b.d - a.d);
    const bars = shapes.slice(0, 4).map((s) => s.el);
    const ids = bars.map((el) => el.id);
    bars.forEach((el) => el.remove());
    out[d.dataset.f + "#symbol"] = { ...tightBox(svg, g), bars: ids };
  }
}
document.getElementById("out").textContent = "BOUNDS" + JSON.stringify(out) + "END";
</script></body></html>`;
const tmp = mkdtempSync(join(tmpdir(), "icons-"));
const page = join(tmp, "measure.html");
writeFileSync(page, html);
const dom = execFileSync(browser, ["--headless=new", "--disable-gpu", "--dump-dom", "file:///" + page.replace(/\\/g, "/")], { encoding: "utf8" });
const m = /BOUNDS([\s\S]*?)END/.exec(dom);
if (!m) throw new Error("Could not read measurements from the browser.");
const bounds = JSON.parse(m[1]);
writeFileSync(join(dir, "bounds.json"), JSON.stringify(bounds, null, 2) + "\n");
for (const [f, b] of Object.entries(bounds)) console.log(`${f.padEnd(24)} x=${b.x} y=${b.y} w=${b.w} h=${b.h}`);
