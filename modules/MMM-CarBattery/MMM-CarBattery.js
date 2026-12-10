/* MMM-CarBattery - the car's battery as a battery icon, from Home Assistant.
 * Sits under MMM-BTCAud in middle_center. See README.md for setup. */
Module.register("MMM-CarBattery", {
	defaults: {
		label: "Atto 3",
		haUrl: "http://homeassistant.local:8123",
		// Long-lived access token, one line. Lives only on the mirror.
		tokenFile: "~/.config/mm-ha.token",
		entities: {
			battery: "sensor.atto_3_battery_level",
			range: "sensor.atto_3_range",
			charging: "binary_sensor.atto_3_charging",
			remaining: "sensor.atto_3_charge_remaining_time",
			updated: "sensor.atto_3_telemetry_last_updated",
		},
		updateInterval: 60, // seconds; HA is local, BYD polling is HA's job
		staleHours: 6, // dimmed, with "x h ago", once HA hasn't heard from the car's service for this long
		lowPercent: 20,
		animationSpeed: 1000,
	},

	getStyles() { return ["MMM-CarBattery.css"]; },

	start() {
		this.state = null;
		this.sendSocketNotification("CAR_START", { id: this.identifier, config: this.config });
		// Re-render each minute so "full by" and "x h ago" stay true between polls.
		setInterval(() => { if (this.state) this.updateDom(); }, 60 * 1000);
	},

	socketNotificationReceived(notification, payload) {
		if (notification !== "CAR_STATE" || payload.id !== this.identifier) return;
		this.state = payload;
		this.updateDom(this.config.animationSpeed);
	},

	clock(ms) {
		const d = new Date(ms);
		const h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
		if (config.timeFormat === 12) return `${((h + 11) % 12) + 1}:${m}${h < 12 ? "am" : "pm"}`;
		return `${String(h).padStart(2, "0")}:${m}`;
	},

	ago(ms) {
		const mins = Math.round((Date.now() - ms) / 60000);
		if (mins < 60) return `${mins} min ago`;
		const h = Math.round(mins / 60);
		return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
	},

	getDom() {
		const wrap = document.createElement("div");
		wrap.className = "carbatt";
		const s = this.state;

		if (!s || !s.data) {
			const msg = document.createElement("div");
			msg.className = "carbatt-msg";
			msg.textContent = s ? `${this.config.label}: ${s.error}` : "";
			wrap.appendChild(msg);
			return wrap;
		}

		const d = s.data;
		const stale = d.seen !== null && Date.now() - d.seen > this.config.staleHours * 3600 * 1000;
		if (stale || s.error) wrap.classList.add("carbatt-stale");
		if (d.charging && !stale) wrap.classList.add("carbatt-charging");
		if (d.pct <= this.config.lowPercent) wrap.classList.add("carbatt-low");

		const batt = document.createElement("div");
		batt.className = "carbatt-body";
		const fill = document.createElement("i");
		fill.style.width = `${d.pct}%`;
		batt.appendChild(fill);
		const pct = document.createElement("b");
		if (d.charging) {
			const bolt = document.createElement("span");
			bolt.className = "carbatt-bolt";
			pct.appendChild(bolt);
		}
		pct.appendChild(document.createTextNode(`${d.pct}%`));
		batt.appendChild(pct);
		wrap.appendChild(batt);

		const parts = [this.config.label];
		if (s.error) parts.push("offline");
		else if (stale) parts.push(this.ago(d.seen));
		// Time left is as of the car's last report, so count from then.
		else if (d.charging) parts.push(d.minutesToFull !== null ? `full by ${this.clock((d.seen || s.checked) + d.minutesToFull * 60000)}` : "charging");
		else if (d.rangeKm !== null) parts.push(`${d.rangeKm} km`);
		const sub = document.createElement("div");
		sub.className = "carbatt-sub";
		sub.textContent = parts.join(" · ");
		wrap.appendChild(sub);
		return wrap;
	},
});
