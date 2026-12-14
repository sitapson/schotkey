import streamDeck from "@elgato/streamdeck";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ScGauge } from "./actions/sc-gauge";
import { ScHotkey } from "./actions/sc-hotkey";
import { ScKey } from "./actions/sc-key";
import { TelemetryStatus } from "./actions/telemetry-status";
import { Keyboard } from "./input/keyboard";
import { setUserIconDir } from "./render/user-icons";
import { TelemetryClient, TelemetryConfig } from "./telemetry/client";

// bin/plugin.js -> the .sdPlugin folder
const pluginDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Settings: telemetry.config.json (in git), then telemetry.local.json on top if it exists. The local
 * file is git-ignored: put anything private there, such as the Star Citizen 5.0 passphrase, so it
 * never ends up in the repository.
 */
function loadConfig(): TelemetryConfig {
	let cfg: TelemetryConfig = { address: "127.0.0.1:50051" };
	for (const name of ["telemetry.config.json", "telemetry.local.json"]) {
		const file = join(pluginDir, name);
		if (!existsSync(file)) continue;
		try {
			cfg = { ...cfg, ...JSON.parse(readFileSync(file, "utf8")) } as TelemetryConfig;
		} catch (err) {
			streamDeck.logger.error(`Bad ${name}: ${(err as Error).message}`);
		}
	}
	if (cfg.protoFile) cfg.protoFile = resolve(pluginDir, cfg.protoFile);
	return cfg;
}

setUserIconDir(join(pluginDir, "imgs", "icons"));

const config = loadConfig();
streamDeck.logger.setLevel(config.debug ? "debug" : "info");
streamDeck.logger.info(`SC Telemetry Deck started (log level ${config.debug ? "debug" : "info"}, feed ${config.address})`);

const telemetry = new TelemetryClient(config, streamDeck.logger);
const keyboard = new Keyboard(streamDeck.logger);

// SC Button is the one action in the list; it drives the hotkey and gauge engines. Those are also
// registered under their old actions (hidden from the list) so keys already on a deck keep working.
const hotkey = new ScHotkey(telemetry, keyboard);
const gauge = new ScGauge(telemetry, keyboard);
streamDeck.actions.registerAction(new ScKey(hotkey, gauge, telemetry));
streamDeck.actions.registerAction(hotkey);
streamDeck.actions.registerAction(gauge);
streamDeck.actions.registerAction(new TelemetryStatus(telemetry, pluginDir));

streamDeck.connect();
telemetry.start();
keyboard.warmUp();
