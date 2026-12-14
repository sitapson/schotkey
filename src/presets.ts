/**
 * Plain-English choices for the settings panels. Each preset knows which telemetry
 * fields it needs, so the user only picks "Quantum fuel" or "Landing gear".
 *
 * Field paths are from the LIVE 4.10 schema (docs/TELEMETRY_FIELDS.md). "custom" keeps
 * the old behaviour: the user picks the field themselves under Advanced.
 */
import type { GaugeIcon } from "./render/gauge";
import type { HotkeyIcon } from "./render/icons";

export interface GaugePreset {
	field: string;
	/** Optional field holding the maximum (e.g. health.max); otherwise min..max below. */
	maxField?: string;
	min?: number;
	max?: number;
	icon: GaugeIcon;
	/** On/off field that dims the gauge, e.g. engine power for hydrogen. */
	stateField?: string;
	/** Values of stateField that mean ON (blank = true / non-zero). */
	stateOnValues?: string;
	offLabel?: string;
	/**
	 * The game sends 0 when it doesn't actually know (LIVE never fills in quantum fuel).
	 * Until a non-zero value arrives, show "--%" instead of a false empty gauge.
	 */
	zeroMeansUnknown?: boolean;
	/**
	 * The value field may be missing while the state field is reported (shield strength only
	 * exists from 5.0; 4.10 reports just shield power). Then the gauge still shows the system's
	 * on / off state, with an empty ring, instead of going offline.
	 */
	valueOptional?: boolean;
	/**
	 * A repeated field with one value per face (shields: vehicle.state.shields.faces). With exactly
	 * four faces the gauge draws four quadrants instead of one arc; otherwise it uses `field`.
	 */
	facesField?: string;
}

/**
 * The quantum drive's status light: OFF when the drive is unpowered, NOMINAL (or a warning
 * state) when powered. LIVE 4.10 has no other quantum power field. Seen in an RSI Hermes:
 * NOMINAL -> OFF -> NOMINAL as the drive was powered off and on.
 */
const QDRV = "vehicle.state.annunciators.qdrv";
const QDRV_ON = "NOMINAL, MINOR_ON, MINOR_FLASHING, MAJOR_ON, MAJOR_FLASHING";

export const GAUGE_PRESETS: Record<string, GaugePreset> = {
	hydrogen: {
		field: "vehicle.state.flight.instruments.hydrogen_fuel",
		icon: "hydrogen",
		// The game reports hydrogen as 0 while the engines are off.
		stateField: "vehicle.state.power.engines",
		offLabel: "ENG OFF",
	},
	quantum: {
		field: "vehicle.state.flight.instruments.quantum_fuel",
		icon: "quantum",
		stateField: QDRV,
		stateOnValues: QDRV_ON,
		offLabel: "QT OFF",
		zeroMeansUnknown: true,
	},
	// Shield strength (5.0): one arc for the overall level, or four quadrants on ships with
	// front / back / left / right faces. The icon follows shield generator power.
	shields: {
		field: "vehicle.state.shields.level",
		facesField: "vehicle.state.shields.faces",
		icon: "power-shields",
		stateField: "vehicle.state.power.shield_generators",
		offLabel: "SHLD OFF",
		valueOptional: true,
	},
	boost: { field: "vehicle.state.flight.instruments.boost.reserves", icon: "boost" },
	oxygen: { field: "actor.vitals.oxygen.current", maxField: "actor.vitals.oxygen.max", icon: "oxygen" },
	health: { field: "actor.vitals.health.current", maxField: "actor.vitals.health.max", icon: "health" },
};

export interface HotkeyPreset {
	field: string;
	/** Values that mean ON; blank = true / non-zero. In-between states (DEPLOYING…) show a spinning cog. */
	onValues?: string;
	onLabel: string;
	offLabel: string;
	/** Behaviour icon: animations and pips follow it. */
	icon: HotkeyIcon;
	/** Icon from the gauge list drawn by default instead (pips still follow `icon`). */
	defaultIcon?: GaugeIcon;
}

export const HOTKEY_PRESETS: Record<string, HotkeyPreset> = {
	gear: { field: "vehicle.state.flight.state.gear", onValues: "DEPLOYED", onLabel: "GEAR DOWN", offLabel: "GEAR UP", icon: "gear" },
	// The ship's doors (exterior). The game only sends OPENED / CLOSED, no in-between.
	doors: { field: "vehicle.state.doors.open_state", onValues: "OPENED", onLabel: "DOORS OPEN", offLabel: "DOORS SHUT", icon: "doors" },
	lights: { field: "vehicle.state.lights_enabled", onLabel: "LIGHTS ON", offLabel: "LIGHTS OFF", icon: "lights" },
	vtol: { field: "vehicle.state.flight.state.vtol", onValues: "DEPLOYED", onLabel: "VTOL ON", offLabel: "VTOL OFF", icon: "vtol" },
	// Whole-ship power: the power plant running. Ship power off shuts it down.
	shippower: { field: "vehicle.state.power.powerplants", onLabel: "POWER ON", offLabel: "POWER OFF", icon: "shippower", defaultIcon: "power-plant-01" },
	engines: { field: "vehicle.state.power.engines", onLabel: "ENGINES ON", offLabel: "ENGINES OFF", icon: "engines" },
	shields: { field: "vehicle.state.power.shield_generators", onLabel: "SHIELDS ON", offLabel: "SHIELDS OFF", icon: "shields" },
	weapons: { field: "vehicle.state.power.weapons", onLabel: "WEAPONS ON", offLabel: "WEAPONS OFF", icon: "weapons" },
	coolers: { field: "vehicle.state.power.coolers", onLabel: "COOLERS ON", offLabel: "COOLERS OFF", icon: "coolers" },
	lifesupport: { field: "vehicle.state.power.life_support", onLabel: "LIFE SUPPORT ON", offLabel: "LIFE SUPPORT OFF", icon: "power" },
	gravity: { field: "vehicle.state.power.gravity_generators", onLabel: "GRAVITY ON", offLabel: "GRAVITY OFF", icon: "power" },
	sensors: { field: "vehicle.state.power.sensors", onLabel: "SENSORS ON", offLabel: "SENSORS OFF", icon: "power" },
	quantum: { field: QDRV, onValues: QDRV_ON, onLabel: "QT ON", offLabel: "QT OFF", icon: "quantum" },
	coupled: { field: "vehicle.state.flight.settings.ifcs_coupled.active", onLabel: "COUPLED", offLabel: "DECOUPLED", icon: "coupled" },
	cruise: { field: "vehicle.state.flight.settings.ifcs_cruise_mode.active", onLabel: "CRUISE ON", offLabel: "CRUISE OFF", icon: "cruise" },
	limiter: { field: "vehicle.state.flight.settings.ifcs_speed_limiter.active", onLabel: "LIMITER ON", offLabel: "LIMITER OFF", icon: "limiter" },
	gsafe: { field: "vehicle.state.flight.settings.ifcs_g_safe.active", onLabel: "G-SAFE ON", offLabel: "G-SAFE OFF", icon: "gsafe" },
	// Light amplification (night vision) in the pilot seat.
	lamp: { field: "vehicle.state.flight.settings.flight_light_amplification", onLabel: "LAMP ON", offLabel: "LAMP OFF", icon: "lamp" },
	gimbals: { field: "weapons.settings.gimbals_locked", onLabel: "GIMBALS LOCKED", offLabel: "GIMBALS FREE", icon: "gimbals" },
	boost: { field: "vehicle.state.flight.instruments.boost.engaged", onLabel: "BOOST ON", offLabel: "BOOST", icon: "boost" },
};
