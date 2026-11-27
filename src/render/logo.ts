/**
 * The plugin's logo, "Orbit key": a keycap with a cyan orbit ring around it (a hotkey in space),
 * with a ship arrowhead on the key. Original artwork for this plugin.
 *
 * Shown on a new SC Button key until a button is chosen. scripts/make-logo.mjs renders the same
 * drawing to the plugin, category, action and key images in imgs/.
 */
const CYAN = "#3fd0c9";

/** The logo drawn in a 256-unit square. `background` fills the whole square (none = transparent). */
export function logoSvg(background?: string): string {
	const ring = (extra: string) => `<g transform="rotate(-18 128 128)">${extra}</g>`;
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">` +
		(background ? `<rect width="256" height="256" fill="${background}"/>` : "") +
		// Back half of the orbit, behind the key.
		ring(`<ellipse cx="128" cy="128" rx="104" ry="34" fill="none" stroke="${CYAN}" stroke-width="12" opacity="0.35"/>`) +
		// The keycap: outer cap and its face.
		`<rect x="74" y="66" width="108" height="108" rx="20" fill="#ffffff"/>` +
		`<rect x="88" y="78" width="80" height="72" rx="12" fill="#d7dbdf"/>` +
		// Ship arrowhead on the key face.
		`<path d="M128 83.7L152.7 142.6L128 129.3L103.3 142.6Z" fill="#000000"/>` +
		// Front half of the orbit, in front of the key.
		ring(`<path d="M24 128a104 34 0 0 0 208 0" fill="none" stroke="${CYAN}" stroke-width="12"/>`) +
		`</svg>`
	);
}

/** The logo as a key image (black background), for setImage. */
export function logoKeyImage(): string {
	return `data:image/svg+xml;charset=utf8,${encodeURIComponent(logoSvg("#000000"))}`;
}
