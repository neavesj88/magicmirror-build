#!/usr/bin/env node
/* Lists the Home Assistant entities MMM-CarBattery can use, so the config can
 * name them exactly. Run on the mirror once the token file is in place:
 *
 *   node ~/MagicMirror/modules/MMM-CarBattery/find-entities.js [haUrl] [tokenFile]
 */
const fs = require("fs");
const os = require("os");
const path = require("path");

const haUrl = (process.argv[2] || "http://homeassistant.local:8123").replace(/\/+$/, "");
const tokenArg = process.argv[3] || "~/.config/mm-ha.token";
const tokenFile = tokenArg.startsWith("~/") ? path.join(os.homedir(), tokenArg.slice(2)) : tokenArg;

const want = [
	["battery", /battery level$/i, /^sensor\./],
	["range", /\brange$/i, /^sensor\./],
	["charging", /\bcharging$/i, /^binary_sensor\./],
	["remaining", /charge remaining time$/i, /^sensor\./],
];

(async () => {
	let token;
	try { token = fs.readFileSync(tokenFile, "utf8").trim(); } catch { console.error(`No token file at ${tokenFile}`); process.exit(1); }
	const res = await fetch(`${haUrl}/api/states`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) })
		.catch((e) => { console.error(`Can't reach ${haUrl}: ${e.cause ? e.cause.code || e.message : e.message}`); process.exit(1); });
	if (!res.ok) { console.error(`${haUrl} answered ${res.status}${res.status === 401 ? " (token rejected)" : ""}`); process.exit(1); }
	const states = await res.json();
	for (const [key, name, domain] of want) {
		const hits = states.filter((s) => domain.test(s.entity_id) && name.test(s.attributes.friendly_name || ""));
		console.log(`${key}:`);
		if (!hits.length) console.log("  (none found)");
		for (const s of hits) console.log(`  ${s.entity_id}  =  ${s.state}${s.attributes.unit_of_measurement ? " " + s.attributes.unit_of_measurement : ""}  (${s.attributes.friendly_name})`);
	}
})();
