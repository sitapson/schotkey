/**
 * Thumbnails for SC Button's icon picker (ui/icon-picker.js): each icon drawn exactly as it would
 * look on this key, with the key's own colours, pips (power) or gauge (gauge style). Hotkeys with
 * a state are shown ON (gear down, lights on); a plain hotkey has no state, so it's shown as-is.
 */
import { BUTTONS } from "../buttons";
import { GAUGE_PRESETS, HOTKEY_PRESETS } from "../presets";
import { GAUGE_STYLES, GaugeIcon, GaugeStyle, isGaugeIcon, renderGauge } from "../render/gauge";
import { renderHotkey } from "../render/hotkey-face";
import { HOTKEY_ICONS, HotkeyIcon } from "../render/icons";
import { colorsOf, GaugeSettings } from "./sc-gauge";
import { offlineOpacityOf, PIP_ICONS, PIPS_LIT_WHEN_ON } from "./sc-hotkey";

type Settings = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const count = (v: unknown) => Math.max(1, Math.min(12, Math.round(Number(v ?? 4)) || 4));

/** Hotkey icons with an ON / OFF pose. */
const POSED: HotkeyIcon[] = ["gear", "lights", "doors", "lamp", "coupled"];

export function iconPreviews(kind: "hotkey" | "gauge", values: string[], s: Settings): Record<string, string> {
	const def = BUTTONS[str(s.button) ?? ""] ?? BUTTONS.hotkey;
	const out: Record<string, string> = {};
	for (const value of values) {
		try {
			out[value] = kind === "gauge" ? gaugePreview(value, def.preset, s) : hotkeyPreview(value, s);
		} catch {
			// Leave it out: the picker shows the name only.
		}
	}
	return out;
}

function hotkeyPreview(value: string, s: Settings): string {
	const def = BUTTONS[str(s.button) ?? ""] ?? BUTTONS.hotkey;
	const preset = def.preset && def.preset !== "custom" ? HOTKEY_PRESETS[def.preset] : undefined;
	const choice = value === "auto" ? (def.icon ?? preset?.icon ?? "power") : value;
	const gaugeIcon = choice.startsWith("g:") && isGaugeIcon(choice.slice(2)) ? (choice.slice(2) as GaugeIcon) : undefined;
	const icon: HotkeyIcon = gaugeIcon ? "power" : HOTKEY_ICONS.includes(choice as HotkeyIcon) ? (choice as HotkeyIcon) : "power";
	const hasState = def.kind !== "hotkey";
	const on = hasState;
	const pipCount = count(s.pips);
	const hasPips = def.kind === "power" || PIP_ICONS.includes(icon) || (!!gaugeIcon && !!preset && PIP_ICONS.includes(preset.icon));
	const layout = s.pipLayout === "ring" || s.pipLayout === "icon" ? s.pipLayout : "row";
	return renderHotkey({
		phase: on ? "on" : "off",
		icon,
		gaugeIcon,
		color: str(on ? s.onColor : s.offColor) ?? "#000000",
		iconColor: str(on ? s.onIconColor : s.offIconColor),
		live: true,
		gearAngle: hasState && icon === "gear" ? 0 : undefined,
		switchAmount: hasState && POSED.includes(icon) && icon !== "gear" ? 1 : undefined,
		pips: hasPips ? { count: pipCount, filled: Math.round(pipCount * PIPS_LIT_WHEN_ON), layout, color: str(s.onPipColor) ?? "#ffffff" } : undefined,
	});
}

function gaugePreview(value: string, presetName: string | undefined, s: Settings): string {
	const preset = presetName && presetName !== "custom" ? GAUGE_PRESETS[presetName] : undefined;
	const icon: GaugeIcon = value === "auto" ? (preset?.icon ?? "none") : isGaugeIcon(value) ? value : "none";
	const style: GaugeStyle = GAUGE_STYLES.includes(s.style as GaugeStyle) ? (s.style as GaugeStyle) : "v19";
	const pipCount = count(s.pips);
	return renderGauge({
		style,
		icon,
		segments: Math.max(1, Math.min(40, Math.round(Number(s.segments ?? 10)) || 10)),
		partial: s.partial !== false,
		fraction: 0.8,
		valueText: "80%",
		level: "normal",
		pips: { count: pipCount, filled: Math.round(pipCount * 0.66) },
		colors: colorsOf(s as GaugeSettings),
		fade: offlineOpacityOf(s.offlineOpacity),
	});
}
