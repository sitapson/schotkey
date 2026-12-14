/**
 * SC Gauge: a segmented ring that fills with a telemetry value, e.g. hydrogen fuel.
 *
 * - Value is scaled from min..max (default 0..1, which is how the game sends fuel) to 0..100%.
 * - Segments light up to the level; the last one partly fills.
 * - Yellow at or below the warning %, red at or below the alert % (ring and icon colour only).
 * - Optional state field (e.g. vehicle.state.power.engines): when it's OFF the ring dims
 *   and the text reads e.g. "ENG OFF".
 * - Optional: pressing the key sends a key combo, and (with a state field) shows ⚠ if the
 *   state didn't change, like SC Hotkey.
 */
import streamDeck, {
	action,
	DidReceiveSettingsEvent,
	KeyDownEvent,
	SendToPluginEvent,
	SingletonAction,
	WillAppearEvent,
	WillDisappearEvent,
} from "@elgato/streamdeck";
import type { JsonValue } from "@elgato/utils";
import { Keyboard, parseKeys, Step } from "../input/keyboard";
import { TelemetryClient } from "../telemetry/client";
import type { Leaf } from "../telemetry/flatten";
import { currentIcon, GAUGE_STYLES, GaugeColors, GaugeIcon, GaugeStyle, isGaugeIcon, renderGauge } from "../render/gauge";
import { isOn } from "./on-off";
import { offlineOpacityOf, PENDING_MS, pulseAt } from "./sc-hotkey";
import { GAUGE_PRESETS } from "../presets";

export type GaugeSettings = {
	/** Plain-English choice: "hydrogen", "quantum"… (see presets.ts) or "custom". */
	preset?: string;
	field?: string;
	/** Icon choice; "auto" (or unset) = the gauge's own default. */
	icon?: string;
	min?: number | string;
	max?: number | string;
	/** "percent" shows 0–100%; "value" shows the raw value with `unit`. */
	display?: "percent" | "value";
	unit?: string;
	decimals?: number | string;
	segments?: number | string;
	partial?: boolean;
	warnAt?: number | string;
	alertAt?: number | string;
	keys?: string;
	/** Optional on/off field shown on the gauge, e.g. vehicle.state.power.engines. */
	stateField?: string;
	stateOnValues?: string;
	offLabel?: string;
	bgColor?: string;
	gaugeColor?: string;
	warnColor?: string;
	alertColor?: string;
	/** true (default): the icon takes the gauge's current colour. false: it uses iconColor. */
	iconFollows?: boolean;
	iconColor?: string;
	/** Pip colour (unset = the gauge's normal colour). */
	pipColor?: string;
	textColor?: string;
	/** Message text colour (ENG OFF, QT OFF, --%). */
	msgColor?: string;
	/** Icon colour while the system is off but available. */
	iconOffColor?: string;
	/** Icon colour while the system is changing (powering up). */
	iconChangingColor?: string;
	/** Strength of faded parts, percent (default 20): offline, unlit pips, empty fuel, system off. */
	offlineOpacity?: number | string;
	/** Look: v1 classic ring, v2 split pips/fuel, v3 fuel ring with inner pips. */
	style?: GaugeStyle;
	/** v2 / v3: how many pips in the pip arc (1-12). */
	pips?: number | string;
};

const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{3}([0-9a-f]{3})?([0-9a-f]{2})?$/i.test(v.trim()) ? v.trim() : undefined);

export function colorsOf(s: GaugeSettings): GaugeColors {
	return {
		background: hex(s.bgColor),
		normal: hex(s.gaugeColor),
		warn: hex(s.warnColor),
		alert: hex(s.alertColor),
		pips: hex(s.pipColor),
		text: hex(s.textColor),
		message: hex(s.msgColor),
		iconOff: hex(s.iconOffColor),
		iconChanging: hex(s.iconChangingColor),
		// White by default; "follow level" (iconFollows) uses the gauge colour instead.
		icon: s.iconFollows === true ? undefined : (hex(s.iconColor) ?? "#ffffff"),
	};
}

/**
 * Lit <-> unlit transitions animate quickly: the fuel ring sweeps (filling from the bottom up,
 * draining from the top down) and pips light or go out one after another. Small changes, like
 * fuel slowly burning, are drawn directly.
 */
const ANIM_MS = 250;
const FUEL_JUMP = 0.02;
const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)));

/**
 * Which entry of the game's shield faces list is drawn in each quadrant (front, right, back,
 * left). The schema gives the faces no names; this assumes the game's order is front, back,
 * left, right. Not yet checked against a live 5.0 feed.
 */
const FACE_TO_QUADRANT = [0, 3, 1, 2];

const DEFAULTS = { min: 0, max: 1, segments: 10, partial: true, warnAt: 50, alertAt: 15, decimals: 0, offLabel: "OFF" };

interface Resolved {
	field?: string;
	maxField?: string;
	min: number;
	max: number;
	icon: GaugeIcon;
	stateField?: string;
	stateOnValues?: string;
	offLabel: string;
	zeroMeansUnknown: boolean;
	valueOptional: boolean;
	facesField?: string;
}

/**
 * What a gauge actually reads: from its preset, or (Custom, or keys set up before presets
 * existed) from the fields chosen under Advanced.
 */
function resolve(s: GaugeSettings): Resolved {
	const preset = s.preset && s.preset !== "custom" ? GAUGE_PRESETS[s.preset] : undefined;
	const icon = currentIcon(s.icon);
	const chosenIcon = isGaugeIcon(icon) ? icon : undefined;
	if (preset) {
		return {
			field: preset.field,
			maxField: preset.maxField,
			min: preset.min ?? 0,
			max: preset.max ?? 1,
			icon: chosenIcon ?? preset.icon,
			stateField: preset.stateField,
			stateOnValues: preset.stateOnValues,
			offLabel: s.offLabel || preset.offLabel || DEFAULTS.offLabel,
			zeroMeansUnknown: !!preset.zeroMeansUnknown,
			valueOptional: !!preset.valueOptional,
			facesField: preset.facesField,
		};
	}
	// Custom. A preset-matching field with no state field chosen still gets the preset's
	// state field (so an older hydrogen gauge keeps following engine power).
	const match = Object.values(GAUGE_PRESETS).find((p) => p.field === s.field);
	return {
		field: s.field || undefined,
		maxField: match?.maxField,
		min: num(s.min, match?.min ?? DEFAULTS.min),
		max: num(s.max, match?.max ?? DEFAULTS.max),
		icon: chosenIcon ?? match?.icon ?? "none",
		stateField: (s.stateField === undefined ? match?.stateField : s.stateField) || undefined,
		stateOnValues: s.stateField === undefined ? match?.stateOnValues : s.stateOnValues,
		offLabel: s.offLabel || match?.offLabel || DEFAULTS.offLabel,
		zeroMeansUnknown: !!match?.zeroMeansUnknown,
		valueOptional: false,
	};
}

interface Instance {
	action: { setImage(image?: string): Promise<void> };
	settings: GaugeSettings;
	steps: Step[];
	value?: Leaf;
	/** Whether the field has ever been non-zero (see zeroMeansUnknown). */
	seenNonZero: boolean;
	state?: Leaf;
	unsubscribe: Array<() => void>;
	lastKey?: string;
	/** Pressed while the state field was OFF: pulsing until the game reports ON. */
	pendingSince?: number;
	pulseTimer?: NodeJS.Timeout;
	/** Fuel sweep: from / to fraction and when it started. */
	fFrom?: number;
	fTo?: number;
	fStart?: number;
	/** Pips lighting / dimming in turn: from / to lit count and when it started. */
	pFrom?: number;
	pTo?: number;
	pStart?: number;
	animTimer?: NodeJS.Timeout;
}

const num = (v: unknown, fallback: number) => {
	const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
	return Number.isFinite(n) ? n : fallback;
};

@action({ UUID: "com.sctelemetry.deck.gauge" })
export class ScGauge extends SingletonAction<GaugeSettings> {
	private readonly instances = new Map<string, Instance>();

	constructor(
		private readonly telemetry: TelemetryClient,
		private readonly keyboard: Keyboard,
	) {
		super();
		telemetry.onStatus(() => this.instances.forEach((inst) => this.render(inst)));
	}

	override onWillAppear(ev: WillAppearEvent<GaugeSettings>): void {
		if (!ev.action.isKey()) return;
		const inst: Instance = { action: ev.action, settings: {}, steps: [], unsubscribe: [], seenNonZero: false };
		this.instances.set(ev.action.id, inst);
		this.configure(inst, ev.payload.settings);
	}

	override onWillDisappear(ev: WillDisappearEvent<GaugeSettings>): void {
		const gone = this.instances.get(ev.action.id);
		gone?.unsubscribe.forEach((u) => u());
		if (gone) {
			clearInterval(gone.pulseTimer);
			clearInterval(gone.animTimer);
		}
		this.instances.delete(ev.action.id);
	}

	override onDidReceiveSettings(ev: DidReceiveSettingsEvent<GaugeSettings>): void {
		const inst = this.instances.get(ev.action.id);
		if (inst) this.configure(inst, ev.payload.settings);
	}

	override onKeyDown(ev: KeyDownEvent<GaugeSettings>): void {
		const inst = this.instances.get(ev.action.id);
		if (!inst?.steps.length) return;
		const s = inst.settings;
		const { field, stateField } = resolve(s);
		const tag = `SC Gauge [${s.preset ?? field ?? "unset"}]`;
		const stateBefore = inst.state;
		streamDeck.logger.debug(`${tag}: tap "${s.keys}"${stateField ? ` (${stateField} = ${JSON.stringify(stateBefore)})` : ""}`);
		this.keyboard.tap(inst.steps);
		// Powering on (e.g. engines for hydrogen): pulse the icon until the game reports ON.
		if (stateField && stateBefore !== undefined && !isOn(stateBefore, resolve(s).stateOnValues) && this.telemetry.status === "live") {
			inst.pendingSince = Date.now();
			inst.pulseTimer ??= setInterval(() => this.render(inst), 80);
			this.render(inst);
		}
	}

	/** Field pickers: numbers for the gauge itself, anything for the state field. */
	override onSendToPlugin(ev: SendToPluginEvent<JsonValue, GaugeSettings>): void {
		const event = (ev.payload as { event?: string } | null)?.event;
		if (event !== "getFields" && event !== "getStateFields") return;
		const paths = this.telemetry.paths().filter((p) => event === "getStateFields" || typeof this.telemetry.get(p) === "number");
		const items = paths.map((p) => {
			const v = this.telemetry.get(p);
			return { label: `${p} = ${typeof v === "number" ? v.toFixed(2) : JSON.stringify(v)}`, value: p };
		});
		if (event === "getStateFields") items.unshift({ label: "(none)", value: "" });
		void streamDeck.ui.sendToPropertyInspector({
			event,
			items: items.length ? items : [{ label: "(no telemetry yet: get in a ship, then refresh)", value: "", disabled: true }],
		});
	}

	private configure(inst: Instance, settings: GaugeSettings): void {
		inst.settings = settings;
		try {
			inst.steps = settings.keys ? parseKeys(settings.keys) : [];
		} catch (err) {
			inst.steps = [];
			streamDeck.logger.warn(`SC Gauge: ${(err as Error).message}`);
		}
		inst.unsubscribe.forEach((u) => u());
		inst.unsubscribe = [];
		inst.value = undefined;
		inst.seenNonZero = false;
		// New settings start from the current values with no animation.
		inst.fTo = inst.pTo = inst.fStart = inst.pStart = undefined;
		inst.state = undefined;
		inst.lastKey = undefined;
		const { field, stateField, maxField, facesField } = resolve(settings);
		streamDeck.logger.debug(`SC Gauge [${settings.preset ?? field ?? "unset"}]: configured${field ? ` (${field}${stateField ? `, state ${stateField}` : ""})` : ""}`);
		// Shield faces: the first five entries, so a fifth face appearing (not a four-face ship) redraws too.
		if (facesField) for (let i = 0; i < 5; i++) inst.unsubscribe.push(this.telemetry.subscribe(`${facesField}.${i}`, () => this.render(inst)));
		if (maxField) inst.unsubscribe.push(this.telemetry.subscribe(maxField, () => this.render(inst)));
		if (field) {
			inst.unsubscribe.push(
				this.telemetry.subscribe(field, (value) => {
					inst.value = value;
					this.render(inst);
				}),
			);
		}
		if (stateField) {
			inst.unsubscribe.push(
				this.telemetry.subscribe(stateField, (value) => {
					inst.state = value;
					this.render(inst);
				}),
			);
		}
		this.render(inst);
	}

	private render(inst: Instance): void {
		const s = inst.settings;
		const r = resolve(s);
		const min = r.min;
		const maxFromField = r.maxField ? this.telemetry.get(r.maxField) : undefined;
		const max = typeof maxFromField === "number" && maxFromField > min ? maxFromField : r.max;
		const segments = Math.round(num(s.segments, DEFAULTS.segments));
		const partial = s.partial ?? DEFAULTS.partial;
		const warnAt = num(s.warnAt, DEFAULTS.warnAt);
		const alertAt = num(s.alertAt, DEFAULTS.alertAt);
		const decimals = Math.max(0, Math.min(3, Math.round(num(s.decimals, DEFAULTS.decimals))));
		const icon = r.icon;

		const stateField = r.stateField;
		// Read the state from the latest message, not from inst.state: fuel and engine power change
		// in the same message, and the fuel listener may run first.
		const state = stateField ? this.telemetry.get(stateField) : undefined;
		const hasValue = typeof inst.value === "number";
		// A gauge whose value is optional (shields on 4.10) is still live while its state is reported.
		const live = this.telemetry.status === "live" && !!r.field && (hasValue || (r.valueOptional && state !== undefined && state !== null));
		let fraction: number | undefined;
		let valueText = "--%";
		let level: "normal" | "warn" | "alert" | "offline" = "offline";
		// With a state field: OFF dims the gauge. Unknown state (field not sent) counts as on.
		const inactive = live && state !== undefined && !isOn(state, r.stateOnValues);
		if (inst.pendingSince !== undefined && (!inactive || !live || Date.now() - inst.pendingSince > PENDING_MS)) {
			inst.pendingSince = undefined;
			clearInterval(inst.pulseTimer);
			inst.pulseTimer = undefined;
		}
		const pulse = inst.pendingSince !== undefined ? pulseAt(inst.pendingSince) : undefined;
		if (live && hasValue && inst.value !== 0) inst.seenNonZero = true;
		const levelOf = (pct: number) => (pct <= alertAt ? "alert" : pct <= warnAt ? "warn" : "normal");
		if (live && !hasValue) {
			// Reported system, no value for it (shield strength before 5.0): empty ring, no number.
			level = "normal";
			valueText = inactive ? r.offLabel.slice(0, 9) : "--%";
		} else if (live) {
			// Always the game's live value. While OFF that may be 0 (hydrogen reads 0 with the
			// engines off), so the ring empties, matching the in-game HUD.
			const v = inst.value as number;
			fraction = max === min ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min)));
			// Round to the shown precision so the ring, colour and number always agree.
			const pct = Math.round(fraction * 1000) / 10;
			fraction = pct / 100;
			level = levelOf(pct);
			valueText = s.display === "value" ? `${v.toFixed(decimals)}${s.unit ? ` ${s.unit}` : ""}` : `${Math.round(pct)}%`;
			if (r.zeroMeansUnknown && !inst.seenNonZero) {
				// The game has only ever sent 0 here (LIVE doesn't report quantum fuel): show "no
				// reading" with an empty ring in the normal colour, rather than a false red 0%.
				fraction = undefined;
				level = "normal";
				valueText = "--%";
			}
			if (inactive) valueText = r.offLabel.slice(0, 9);
		} else if (!r.field) {
			valueText = "SET";
		}

		// Only redraw when what's on the key would change (fuel creeps in tiny steps at ~18 Hz).
		const colors = colorsOf(s);
		// Pips: the game doesn't report pip levels, so 66% are lit while the gauge's system is on
		// (no state field = always on), none while it's off or there's no data.
		// Default: style 18 (v19). A key still set to the removed "v2" falls back to v1.
		const style: GaugeStyle = GAUGE_STYLES.includes(s.style as GaugeStyle) ? (s.style as GaugeStyle) : (s.style as string) === "v2" ? "v1" : "v19";
		const pipCount = Math.max(1, Math.min(12, Math.round(num(s.pips, 4))));
		const pips = { count: pipCount, filled: live && !inactive ? Math.round(pipCount * 0.66) : 0 };
		// Animate: fuel sweeps to big changes; pips light or dim one at a time.
		const now = Date.now();
		const fTarget = fraction ?? 0;
		if (inst.fTo === undefined || Math.abs(fTarget - inst.fTo) <= FUEL_JUMP) {
			if (inst.fStart === undefined || now - inst.fStart >= ANIM_MS) inst.fStart = undefined;
			inst.fFrom = inst.fStart === undefined ? fTarget : inst.fFrom;
			inst.fTo = fTarget;
		} else {
			const shown = inst.fStart === undefined ? inst.fTo : inst.fFrom! + (inst.fTo - inst.fFrom!) * ease((now - inst.fStart) / ANIM_MS);
			inst.fFrom = shown;
			inst.fTo = fTarget;
			inst.fStart = now;
		}
		const fuelT = inst.fStart === undefined ? 1 : (now - inst.fStart) / ANIM_MS;
		const shownFraction = fraction === undefined && fuelT >= 1 ? undefined : inst.fFrom! + (inst.fTo - inst.fFrom!) * ease(fuelT);

		if (inst.pTo === undefined) inst.pTo = pips.filled;
		else if (pips.filled !== inst.pTo) {
			inst.pFrom = inst.pTo;
			inst.pTo = pips.filled;
			inst.pStart = now;
		}
		const pipT = inst.pStart === undefined ? 1 : (now - inst.pStart) / ANIM_MS;
		let levels: number[] | undefined;
		if (pipT < 1 && inst.pFrom !== undefined) {
			const from = inst.pFrom, to = inst.pTo, m = Math.abs(to - from);
			levels = Array.from({ length: pipCount }, (_, i) => {
				if (i >= Math.max(from, to)) return 0;
				if (i < Math.min(from, to)) return 1;
				// Each changing pip takes 40% of the time; they start in turn across the first 60%.
				const k = to > from ? i - from : from - 1 - i;
				const local = Math.max(0, Math.min(1, (pipT - (k / Math.max(1, m)) * 0.6) / 0.4));
				return to > from ? local : 1 - local;
			});
		} else inst.pStart = undefined;
		const animating = fuelT < 1 || levels !== undefined;
		if (animating) inst.animTimer ??= setInterval(() => this.render(inst), 40);
		else if (inst.animTimer) {
			clearInterval(inst.animTimer);
			inst.animTimer = undefined;
		}
		const drawnPips = { ...pips, levels };

		// Shield faces: exactly four reported -> four quadrants (drawn directly, no sweep).
		let quadrants: { fraction: number; level: "normal" | "warn" | "alert" }[] | undefined;
		if (live && r.facesField) {
			const faces = [0, 1, 2, 3, 4].map((i) => this.telemetry.get(`${r.facesField}.${i}`));
			if (faces.slice(0, 4).every((v) => typeof v === "number") && faces[4] === undefined) {
				quadrants = FACE_TO_QUADRANT.map((i) => {
					const v = faces[i] as number;
					const pct = Math.round((max === min ? 0 : Math.max(0, Math.min(1, (v - min) / (max - min)))) * 1000) / 10;
					return { fraction: pct / 100, level: levelOf(pct) };
				});
			}
		}

		const key = `${shownFraction?.toFixed(3)}|${levels?.map((l) => l.toFixed(2)).join(",")}|${fraction}|${valueText}|${level}|${segments}|${partial}|${icon}|${inactive}|${JSON.stringify(colors)}|${s.offlineOpacity}|${pulse?.toFixed(2)}|${style}|${pips.count}|${pips.filled}|${quadrants?.map((q) => `${q.fraction}${q.level}`).join(",")}`;
		if (key === inst.lastKey) return;
		inst.lastKey = key;
		void inst.action.setImage(renderGauge({ style, pips: drawnPips, fraction: shownFraction, valueText, icon, segments, partial, level, inactive, colors, fade: offlineOpacityOf(s.offlineOpacity), pulse, quadrants }));
	}
}
