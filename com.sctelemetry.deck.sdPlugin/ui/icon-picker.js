/**
 * <icon-picker setting="icon" kind="hotkey|gauge" default="auto">…<optgroup>/<option>…</icon-picker>
 *
 * A visual icon chooser for SC Button. Its options are written like a <select>'s (optgroups of
 * options) and aren't shown themselves; instead the field shows the chosen icon as a thumbnail,
 * and clicking it opens a grid of every icon, grouped, drawn by the plugin exactly as it would
 * look on this key (its colours, pips or gauge). Hover shows the name; click picks it.
 *
 * Needs sdpi-components loaded first (SDPIComponents.useSettings to save, streamDeckClient to ask
 * the plugin for thumbnails: sendToPlugin {event: "iconPreviews", kind, values}).
 */
(() => {
	let requestId = 0;

	class IconPicker extends HTMLElement {
		connectedCallback() {
			// The element is created as soon as its opening tag is read, before its <option>s are:
			// wait for the page to finish loading so they can be read.
			if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => this.init(), { once: true });
			else this.init();
		}

		init() {
			if (this.shadowRoot) return;
			this.kind = this.getAttribute("kind") === "gauge" ? "gauge" : "hotkey";
			this.fallback = this.getAttribute("default") || "auto";
			this.items = [];
			for (const el of this.children) {
				if (el.tagName === "OPTGROUP") for (const o of el.querySelectorAll("option")) this.items.push({ group: el.label, value: o.value, label: o.textContent.trim() });
				else if (el.tagName === "OPTION") this.items.push({ group: "", value: el.value, label: el.textContent.trim() });
			}
			this.images = {};
			this.value = undefined;

			const root = this.attachShadow({ mode: "open" });
			root.innerHTML = `
				<style>
					:host { display: block; font: 9pt "Segoe UI", system-ui, sans-serif; color: #d8d8d8; }
					.field { display: flex; align-items: center; gap: 8px; min-height: 30px; box-sizing: border-box; padding: 3px 8px 3px 3px;
						border-radius: 3px; background: #3d3d3d; border: 1px solid #3d3d3d; cursor: pointer; user-select: none; }
					.field:hover { border-color: #5a5a5a; }
					.field.open { border-color: #3fd0c9; }
					.field img, .field .blank { width: 24px; height: 24px; border-radius: 4px; flex: none; background: #1b1b1b; }
					.field .name { flex: 1; }
					.field .caret { color: #9aa4ad; font-size: 8pt; }
					.panel { display: none; margin-top: 4px; padding: 6px; border-radius: 3px; background: #262626; border: 1px solid #3d3d3d; max-height: 340px; overflow-y: auto; }
					.panel.open { display: block; }
					.hover { min-height: 14px; margin: 0 2px 4px; color: #9aa4ad; font-size: 8pt; }
					.group { margin: 6px 2px 3px; color: #8e959c; font-size: 8pt; }
					.group:first-of-type { margin-top: 0; }
					.grid { display: flex; flex-wrap: wrap; gap: 4px; }
					.tile { width: 44px; height: 44px; padding: 0; border: 2px solid transparent; border-radius: 6px; background: #1b1b1b; cursor: pointer;
						display: flex; align-items: center; justify-content: center; overflow: hidden; }
					.tile:hover { border-color: #7a7a7a; }
					.tile.selected { border-color: #3fd0c9; }
					.tile img { width: 40px; height: 40px; border-radius: 4px; display: block; }
					.tile .text { font-size: 7pt; color: #bbb; text-align: center; line-height: 1.1; padding: 2px; }
				</style>
				<div class="field" tabindex="0" title="Choose an icon"><span class="blank"></span><span class="name"></span><span class="caret">▼</span></div>
				<div class="panel"><div class="hover"></div><div class="groups"></div></div>`;
			this.field = root.querySelector(".field");
			this.panel = root.querySelector(".panel");
			this.hoverText = root.querySelector(".hover");
			this.groupsEl = root.querySelector(".groups");

			const [get, set] = window.SDPIComponents.useSettings(this.getAttribute("setting") || "icon", (v) => this.show(v), 0);
			this.save = set;
			get().then((v) => this.show(v));

			this.field.addEventListener("click", () => this.toggle());
			this.field.addEventListener("keydown", (e) => {
				if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.toggle(); }
				if (e.key === "Escape") this.close();
			});
			document.addEventListener("click", (e) => { if (!e.composedPath().includes(this)) this.close(); });

			window.SDPIComponents.streamDeckClient.sendToPropertyInspector.subscribe((msg) => {
				const p = msg && msg.payload;
				if (!p || p.event !== "iconPreviews" || p.kind !== this.kind || !p.images) return;
				Object.assign(this.images, p.images);
				this.renderField();
				if (this.panel.classList.contains("open")) this.renderGrid();
			});
			this.requestPreviews();
		}

		/** Ask the plugin to draw every icon for this key (again: colours or the button may have changed). */
		requestPreviews() {
			window.SDPIComponents.streamDeckClient.send("sendToPlugin", { event: "iconPreviews", kind: this.kind, values: this.items.map((i) => i.value), request: ++requestId });
		}

		current() {
			const v = this.value ?? this.fallback;
			return this.items.find((i) => i.value === v) ?? this.items.find((i) => i.value === this.fallback) ?? this.items[0];
		}

		show(v) {
			this.value = v ?? undefined;
			this.renderField();
			if (this.panel.classList.contains("open")) this.renderGrid();
		}

		renderField() {
			const item = this.current();
			if (!item) return;
			const thumb = this.images[item.value];
			const old = this.field.firstElementChild;
			const next = thumb ? Object.assign(document.createElement("img"), { src: thumb, alt: "" }) : Object.assign(document.createElement("span"), { className: "blank" });
			old.replaceWith(next);
			this.field.querySelector(".name").textContent = item.label;
		}

		renderGrid() {
			const selected = this.current()?.value;
			this.groupsEl.textContent = "";
			let grid;
			let group = null;
			for (const item of this.items) {
				if (item.group !== group) {
					group = item.group;
					if (group) this.groupsEl.append(Object.assign(document.createElement("div"), { className: "group", textContent: group }));
					grid = this.groupsEl.appendChild(Object.assign(document.createElement("div"), { className: "grid" }));
				}
				const tile = Object.assign(document.createElement("button"), { type: "button", className: "tile" + (item.value === selected ? " selected" : ""), title: item.label });
				const thumb = this.images[item.value];
				tile.append(thumb ? Object.assign(document.createElement("img"), { src: thumb, alt: item.label }) : Object.assign(document.createElement("span"), { className: "text", textContent: item.label }));
				tile.addEventListener("mouseenter", () => (this.hoverText.textContent = item.label));
				tile.addEventListener("mouseleave", () => (this.hoverText.textContent = ""));
				tile.addEventListener("click", () => this.pick(item.value));
				grid.append(tile);
			}
		}

		toggle() {
			if (this.panel.classList.contains("open")) this.close();
			else this.open();
		}

		open() {
			this.renderGrid();
			this.panel.classList.add("open");
			this.field.classList.add("open");
			this.requestPreviews();
		}

		close() {
			this.panel.classList.remove("open");
			this.field.classList.remove("open");
			this.hoverText.textContent = "";
		}

		pick(value) {
			this.value = value;
			this.save(value);
			this.renderField();
			this.close();
		}
	}

	customElements.define("icon-picker", IconPicker);
})();
