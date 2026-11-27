// Renders the plugin logo ("Orbit key", src/render/logo.ts) to every image Stream Deck uses:
//   imgs/plugin/icon.png, icon@2x.png   plugin icon, full colour on a black rounded square (256 / 512 px)
//   imgs/plugin/category.svg            category icon in the actions list (white line art, 28 px)
//   imgs/actions/hotkey/icon.svg        SC Button's icon in the actions list (white line art, 20 px)
//   imgs/actions/hotkey/key.svg         SC Button's default key image before the plugin draws it
// Needs Microsoft Edge or Chrome for the PNGs. Run: node scripts/make-logo.mjs
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const plugin = "com.sctelemetry.deck.sdPlugin";
const ts = createRequire(join(process.cwd(), "package.json"))("typescript");
const tmp = mkdtempSync(join(tmpdir(), "logo-"));
const js = ts.transpileModule(readFileSync("src/render/logo.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 } }).outputText;
writeFileSync(join(tmp, "logo.mjs"), js);
const { logoSvg } = await import(pathToFileURL(join(tmp, "logo.mjs")).href);

// Full colour: the logo on a black rounded square (the plugin icon), or filling the key (key image).
const inner = logoSvg().replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect x="8" y="8" width="240" height="240" rx="46" fill="#000000"/>${inner}</svg>`;
writeFileSync(join(plugin, "imgs/actions/hotkey/key.svg"), logoSvg("#000000").replace('width="256" height="256" ', ""));

// White line art for the small list icons (Stream Deck shows these monochrome).
const line = (size) => {
	const k = size / 256;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g transform="scale(${k})" fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">` +
		`<rect x="76" y="68" width="104" height="104" rx="20" stroke-width="16"/>` +
		`<path d="M128 92L150 140L128 128L106 140Z" fill="#ffffff" stroke-width="6"/>` +
		`<g transform="rotate(-18 128 128)"><path d="M24 128a104 34 0 0 0 208 0" stroke-width="16"/><path d="M24 128a104 34 0 0 1 52 -27M232 128a104 34 0 0 0 -52 -27" stroke-width="10" opacity="0.6"/></g>` +
		`</g></svg>`;
};
writeFileSync(join(plugin, "imgs/plugin/category.svg"), line(28));
writeFileSync(join(plugin, "imgs/actions/hotkey/icon.svg"), line(40));

// PNGs of the plugin icon via a headless browser, on a transparent background.
const browser = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(existsSync);
if (!browser) throw new Error("Needs Microsoft Edge or Chrome to render the PNGs.");
for (const [name, px] of [["icon.png", 256], ["icon@2x.png", 512]]) {
	const page = join(tmp, `${px}.html`);
	writeFileSync(page, `<html><body style="margin:0;overflow:hidden;background:transparent">${rounded.replace('width="256" height="256"', `width="${px}" height="${px}"`)}</body></html>`);
	const outFile = join(process.cwd(), plugin, "imgs/plugin", name);
	execFileSync(browser, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", `--window-size=${px},${px}`, `--screenshot=${outFile}`, "file:///" + page.replace(/\\/g, "/")], { stdio: "ignore" });
	console.log("wrote", name);
}
console.log("wrote category.svg, actions/hotkey/icon.svg, actions/hotkey/key.svg");
