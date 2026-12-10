/* MMM-CarBattery node helper: reads the car's battery from Home Assistant.
 *
 * Home Assistant already talks to BYD (hass-byd-vehicle), so this only asks HA
 * for the entity states over its REST API. The long-lived token is read from a
 * file on the mirror on every poll - never from config, which is public - so
 * adding or replacing it needs no restart. */
const NodeHelper = require("node_helper");
const fs = require("fs");
const os = require("os");
const path = require("path");

const expandHome = (p) => (p && p.startsWith("~/") ? path.join(os.homedir(), p.slice(2)) : p);

module.exports = NodeHelper.create({
	start() {
		this.timers = {};
		this.last = {};
	},

	socketNotificationReceived(notification, payload) {
		if (notification !== "CAR_START") return;
		const { id, config } = payload;
		// A browser reload sends CAR_START again; one poller per instance.
		if (this.timers[id]) {
			if (this.last[id]) this.sendSocketNotification("CAR_STATE", { id, ...this.last[id] });
			return;
		}
		const run = () => this.poll(id, config);
		run();
		this.timers[id] = setInterval(run, Math.max(15, config.updateInterval) * 1000);
	},

	async poll(id, config) {
		let state;
		try {
			state = { data: await this.read(config), error: null };
		} catch (err) {
			console.error(`[MMM-CarBattery] ${err.message}`);
			// Keep showing the last good reading, marked with what went wrong.
			state = { data: this.last[id] ? this.last[id].data : null, error: err.message };
		}
		state.checked = Date.now();
		this.last[id] = state;
		this.sendSocketNotification("CAR_STATE", { id, ...state });
	},

	async read(config) {
		const tokenFile = expandHome(config.tokenFile);
		let token;
		try {
			token = fs.readFileSync(tokenFile, "utf8").trim();
		} catch {
			throw new Error(`no Home Assistant token at ${config.tokenFile}`);
		}
		if (!token) throw new Error(`${config.tokenFile} is empty`);

		const base = config.haUrl.replace(/\/+$/, "");
		const get = async (entity, required) => {
			if (!entity) return null;
			let res;
			try {
				res = await fetch(`${base}/api/states/${encodeURIComponent(entity)}`, {
					headers: { Authorization: `Bearer ${token}` },
					signal: AbortSignal.timeout(10000),
				});
			} catch (err) {
				const c = err.cause || {};
				const why = c.code || (c.errors && c.errors[0] && c.errors[0].code) || c.message || err.message;
				throw new Error(`Home Assistant unreachable (${why})`);
			}
			if (res.status === 401) throw new Error("Home Assistant rejected the token");
			if (res.status === 404) {
				if (required) throw new Error(`${entity} not found in Home Assistant`);
				return null;
			}
			if (!res.ok) throw new Error(`Home Assistant answered ${res.status}`);
			return res.json();
		};

		const [battery, range, charging, remaining, updated] = await Promise.all([
			get(config.entities.battery, true),
			get(config.entities.range, false),
			get(config.entities.charging, false),
			get(config.entities.remaining, false),
			get(config.entities.updated, false),
		]);

		const num = (s) => {
			const n = s ? Number.parseFloat(s.state) : NaN;
			return Number.isFinite(n) ? n : null;
		};
		const pct = num(battery);
		if (pct === null) throw new Error(`${config.entities.battery} is ${battery.state}`);

		// Time left to full, only while charging. BYD gives "HH:MM", Zeekr
		// "2h 53m" or "45m"; anything else ("Not charging") means no time.
		const toMinutes = (t) => {
			let m = /^(\d{1,3}):(\d{2})$/.exec(t);
			if (m) return Number(m[1]) * 60 + Number(m[2]);
			m = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/i.exec(t);
			return m && (m[1] || m[2]) ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : null;
		};
		const left = remaining ? toMinutes(String(remaining.state).trim()) : null;
		// When HA last heard from the car's service. The BYD and Zeekr
		// integrations only write the battery sensor when the % changes, so a
		// car asleep overnight would look silent; `updated` names an entity
		// they write on every poll. Older HA lacks last_reported.
		const times = [battery, range, charging, remaining, updated]
			.filter(Boolean)
			.map((e) => Date.parse(e.last_reported || e.last_updated))
			.filter(Number.isFinite);
		const seen = times.length ? Math.max(...times) : NaN;

		return {
			pct: Math.max(0, Math.min(100, Math.round(pct))),
			rangeKm: num(range) === null ? null : Math.round(num(range)),
			charging: charging ? charging.state === "on" : false,
			minutesToFull: left,
			seen: Number.isFinite(seen) ? seen : null,
		};
	},
});
