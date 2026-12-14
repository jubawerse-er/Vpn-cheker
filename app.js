"use strict";

const state = {
  ipInfo: null,
  vpnDetected: false,
  vpnName: null,
  webrtc: null,
  timezoneMatch: null,
  speedMbps: null,
  latencyMs: null,
  score: null
};

function el(id) { return document.getElementById(id); }

function setCheck(id, icon, text) {
  const li = el(id);
  if (!li) return;
  li.querySelector(".check-icon").textContent = icon;
  const label = li.childNodes[1];
  if (label && label.nodeType === 3) label.textContent = " " + text;
}

function setStatus(kind, title, detail) {
  const card = el("status-card");
  card.classList.remove("ok", "warn", "bad");
  if (kind) card.classList.add(kind);
  el("status-icon").textContent = kind === "ok" ? "🔒" : kind === "warn" ? "⚠️" : kind === "bad" ? "❌" : "⏳";
  el("status-title").textContent = title;
  el("status-detail").textContent = detail;
}

async function fetchJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

async function fetchIpInfo() {
  const sources = [
    {
      url: "https://ipwho.is/",
      map: (d) => ({
        ok: d.success !== false,
        ip: d.ip,
        org: [d.connection && d.connection.isp, d.connection && d.connection.org]
          .filter(Boolean).join(" / "),
        asn: d.connection && d.connection.asn ? "AS" + d.connection.asn : null,
        country: d.country,
        city: d.city,
        tz: d.timezone && d.timezone.id
      })
    },
    {
      url: "https://ipapi.co/json/",
      map: (d) => ({
        ok: !d.error,
        ip: d.ip,
        org: d.org,
        asn: d.asn,
        country: d.country_name,
        city: d.city,
        tz: d.timezone
      })
    }
  ];
  for (const s of sources) {
    try {
      const raw = await fetchJson(s.url, 8000);
      const info = s.map(raw);
      if (info.ok && info.ip) return info;
    } catch (e) { /* nächste Quelle probieren */ }
  }
  return null;
}

function detectVpn(info) {
  const haystack = ((info.org || "") + " " + (info.asn || "")).toLowerCase();
  for (const [key, name] of Object.entries(VPN_PROVIDERS)) {
    if (haystack.includes(key)) return { vpn: true, name, known: true };
  }
  for (const key of DATACENTER_KEYWORDS) {
    if (haystack.includes(key)) {
      return { vpn: true, name: info.org || "Unbekannter Rechenzentrum-Anbieter", known: false };
    }
  }
  return { vpn: false, name: null, known: false };
}

function webrtcCheck() {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result) => { if (!settled) { settled = true; resolve(result); } };
    const timeout = setTimeout(() => finish({ supported: true, publicIps: [], leak: false, mdnsOnly: false }), 4000);

    let pc;
    try {
      pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
    } catch (e) {
      clearTimeout(timeout);
      finish({ supported: false, publicIps: [], leak: false, mdnsOnly: false });
      return;
    }

    const ips = new Set();
    pc.onicecandidate = (ev) => {
      if (!ev.candidate) {
        clearTimeout(timeout);
        finish({ supported: true, publicIps: [...ips], leak: false, mdnsOnly: false });
        return;
      }
      const m = ev.candidate.candidate.match(
        /(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})|([0-9a-f]{4}(?::[0-9a-f]{4}){3,})/i
      );
      if (!m) return;
      const ip = m[0];
      if (ip.endsWith(".local")) return;
      if (
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.|fe80:|fc|fd)/i.test(ip)
      ) return;
      ips.add(ip);
    };
    pc.createDataChannel("probe");
    pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => {});
  });
}

function browserTimezone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return null; }
}

async function speedTest() {
  const bytes = 10 * 1024 * 1024;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const start = performance.now();
    const res = await fetch("https://speed.cloudflare.com/__down?bytes=" + bytes, {
      signal: ctrl.signal, cache: "no-store"
    });
    const buf = await res.arrayBuffer();
    const seconds = (performance.now() - start) / 1000;
    return (buf.byteLength * 8) / seconds / 1e6;
  } finally {
    clearTimeout(t);
  }
}

async function latencyTest() {
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await fetchJson("https://speed.cloudflare.com/__down?bytes=0", 6000).catch(() => null);
    samples.push(performance.now() - start);
  }
  return Math.round(Math.min(...samples));
}

function computeScore() {
  if (!state.vpnDetected) return null;

  let score = 100;
  const issues = [];

  if (state.webrtc && state.webrtc.supported && state.ipInfo) {
    const leaked = state.webrtc.publicIps.some((ip) => ip !== state.ipInfo.ip);
    if (leaked) {
      score -= 40;
      issues.push("WebRTC-Candidates zeigen eine andere IP als deine HTTP-IP – echte IP kann sichtbar sein.");
    }
  }
  if (state.timezoneMatch === false) {
    score -= 25;
    issues.push("Deine Browser-Zeitzone stimmt nicht mit der Zeitzone der VPN-IP überein – Websites können das als Standort-Hinweis nutzen.");
  }
  if (!state.vpnName) {
    score -= 10;
    issues.push("Verbindung läuft über ein Rechenzentrum, aber kein bekannter VPN-Anbieter wurde erkannt.");
  }
  if (state.speedMbps !== null && state.speedMbps < 10) {
    score -= 10;
    issues.push("Gemessene Geschwindigkeit unter 10 Mbit/s – langsamer Tunnel oder langsame Leitung.");
  }
  if (state.latencyMs !== null && state.latencyMs > 150) {
    score -= 5;
    issues.push("Hohe Latenz (" + state.latencyMs + " ms) – möglicher weit entfernter VPN-Server.");
  }

  return { score: Math.max(0, score), issues };
}

function valueScore(v) {
  return v.features / v.pricePerMonth;
}

function renderRecommendation(scoreResult) {
  const card = el("recommendation-card");
  const body = el("recommendation-body");
  const ranked = [...VPN_CATALOG].sort((a, b) => valueScore(b) - valueScore(a));
  const best = ranked[0];

  let headline;
  if (!state.vpnDetected) {
    headline = "<p><strong>Kein VPN erkannt.</strong> Wenn du deine Verbindung schützen möchtest, ist <strong>" +
      best.name + "</strong> aktuell der beste Preis-Leistungs-Tipp: " + best.note.toLowerCase() +
      " (ca. " + best.pricePerMonth.toFixed(2) + " €/Monat).</p>";
  } else if (scoreResult && scoreResult.score < 70) {
    headline = "<p><strong>Dein VPN (" + (state.vpnName || "unbekannt") + ") schneidet mit " +
      scoreResult.score + "/100 schwach ab.</strong> Als Alternative mit dem besten Preis-Leistungs-Verhältnis empfiehlt sich <strong>" +
      best.name + "</strong>: " + best.note.toLowerCase() + " (ca. " + best.pricePerMonth.toFixed(2) + " €/Monat).</p>";
  } else if (scoreResult) {
    headline = "<p><strong>Dein VPN (" + (state.vpnName || "unbekannt") + ") sieht mit " +
      scoreResult.score + "/100 solide aus.</strong> Falls du trotzdem vergleichen möchtest, hier die aktuellen Preis-Leistungs-Sieger:</p>";
  } else {
    headline = "<p>Die Prüfung konnte nicht vollständig abgeschlossen werden. Hier trotzdem die aktuellen Preis-Leistungs-Sieger:</p>";
  }

  const issuesHtml = scoreResult && scoreResult.issues.length
    ? "<ul class='issues'>" + scoreResult.issues.map((i) => "<li>" + i + "</li>").join("") + "</ul>"
    : "";

  body.innerHTML = headline + issuesHtml;

  const tbody = el("vpn-table-body");
  tbody.innerHTML = ranked.map((v, i) => {
    const cls = i === 0 ? " class='best'" : "";
    return "<tr" + cls + "><td>" + v.name + "</td><td>" + v.pricePerMonth.toFixed(2) +
      " €</td><td>" + v.devices + "</td><td>" + v.features + "/10</td><td><span class='value-badge'>" +
      valueScore(v).toFixed(2) + "</span></td></tr>";
  }).join("");

  card.hidden = false;
}

function renderScore(scoreResult) {
  const ring = el("score-ring");
  const circumference = 2 * Math.PI * 52;
  const value = el("score-value");
  const label = el("score-label");

  if (scoreResult === null) {
    value.textContent = "–";
    label.textContent = "Kein VPN aktiv – Score nicht anwendbar.";
    return;
  }
  const pct = scoreResult.score / 100;
  ring.style.strokeDashoffset = String(circumference * (1 - pct));
  ring.style.stroke = scoreResult.score >= 70 ? "var(--good)" : scoreResult.score >= 40 ? "var(--warn)" : "var(--bad)";
  value.textContent = scoreResult.score;
  label.textContent = scoreResult.score >= 70
    ? "Gut – keine größeren Probleme gefunden."
    : scoreResult.score >= 40
      ? "Mittel – es gibt Verbesserungspotenzial."
      : "Schwach – siehe Empfehlung unten.";
}

async function main() {
  setCheck("check-ipinfo", "⏳", "IP-Informationen werden abgerufen…");

  const ipInfoPromise = fetchIpInfo();
  const webrtcPromise = webrtcCheck();

  const ipInfo = await ipInfoPromise;
  state.ipInfo = ipInfo;

  if (!ipInfo) {
    setCheck("check-ipinfo", "❓", "IP-Informationen konnten nicht abgerufen werden (offline oder blockiert?).");
    setStatus("warn", "Prüfung unvollständig", "Die IP-Abfrage ist fehlgeschlagen – eventuell blockiert ein Werbe-/Tracker-Blocker die Abfrage.");
    el("check-webrtc") && setCheck("check-webrtc", "⏭️", "übersprungen");
    el("check-timezone") && setCheck("check-timezone", "⏭️", "übersprungen");
  } else {
    const detection = detectVpn(ipInfo);
    state.vpnDetected = detection.vpn;
    state.vpnName = detection.known ? detection.name : (detection.vpn ? null : null);

    el("d-ip").textContent = ipInfo.ip;
    el("d-org").textContent = (ipInfo.org || "unbekannt") + (ipInfo.asn ? " (" + ipInfo.asn + ")" : "");
    el("d-loc").textContent = [ipInfo.city, ipInfo.country].filter(Boolean).join(", ") || "unbekannt";

    if (detection.vpn) {
      setCheck("check-ipinfo", "🔒", "VPN-Indizien gefunden" + (detection.known ? ": " + detection.name : " (Rechenzentrum/Hosting-Anbieter)"));
    } else {
      setCheck("check-ipinfo", "🌐", "Direktverbindung – kein VPN erkannt");
    }
  }

  const webrtc = await webrtcPromise;
  state.webrtc = webrtc;
  if (!webrtc.supported) {
    setCheck("check-webrtc", "⏭️", "WebRTC in diesem Browser nicht verfügbar");
  } else if (!state.vpnDetected) {
    setCheck("check-webrtc", "➖", "ohne VPN nicht relevant (" + webrtc.publicIps.length + " öffentliche IP(s) sichtbar)");
  } else if (!state.ipInfo) {
    setCheck("check-webrtc", "❓", "Ergebnis ohne IP-Vergleich nicht bewertbar");
  } else {
    const leaked = webrtc.publicIps.some((ip) => ip !== state.ipInfo.ip);
    if (leaked) {
      setCheck("check-webrtc", "❌", "WebRTC-Leak! Andere IP über WebRTC sichtbar: " + webrtc.publicIps.filter((i) => i !== state.ipInfo.ip).join(", "));
    } else {
      setCheck("check-webrtc", "✅", "Kein WebRTC-Leak (" + (webrtc.publicIps.join(", ") || "keine IP") + ")");
    }
  }

  const btz = browserTimezone();
  el("d-tz-browser").textContent = btz || "unbekannt";
  const itz = ipInfo ? ipInfo.tz : null;
  el("d-tz-ip").textContent = itz || "unbekannt";
  if (!state.vpnDetected) {
    el("d-type").textContent = "Direktverbindung";
    setCheck("check-timezone", "➖", "ohne VPN nicht relevant");
    state.timezoneMatch = null;
  } else if (btz && itz) {
    state.timezoneMatch = btz === itz;
    el("d-type").textContent = "VPN/Tunnel aktiv";
    if (state.timezoneMatch) {
      setCheck("check-timezone", "✅", "Zeitzonen stimmen überein");
    } else {
      setCheck("check-timezone", "⚠️", "Zeitzonen weichen ab (" + btz + " vs. " + itz + ")");
    }
  } else {
    setCheck("check-timezone", "❓", "Zeitzonen nicht vergleichbar");
    state.timezoneMatch = null;
  }

  const speedPromise = speedTest()
    .then((v) => {
      state.speedMbps = v;
      setCheck("check-speed", "✅", v.toFixed(1) + " Mbit/s (Download, 10-MB-Test)");
    })
    .catch(() => {
      state.speedMbps = null;
      setCheck("check-speed", "❓", "Speed-Test fehlgeschlagen");
    });

  const latencyPromise = latencyTest()
    .then((v) => {
      state.latencyMs = v;
      setCheck("check-latency", "✅", v + " ms (beste von 3 Messungen)");
    })
    .catch(() => {
      state.latencyMs = null;
      setCheck("check-latency", "❓", "Latenzmessung fehlgeschlagen");
    });

  await Promise.allSettled([speedPromise, latencyPromise]);

  const scoreResult = computeScore();
  renderScore(scoreResult);
  renderRecommendation(scoreResult);

  if (!state.ipInfo) return;
  if (!state.vpnDetected) {
    setStatus("bad", "Kein VPN erkannt", "Deine Verbindung läuft direkt über deinen Internetanbieter.");
  } else if (scoreResult && scoreResult.score >= 70) {
    setStatus("ok", "VPN aktiv: " + (state.vpnName || "unbekannter Anbieter"), "Qualitäts-Score: " + scoreResult.score + "/100.");
  } else if (scoreResult) {
    setStatus("warn", "VPN aktiv, aber mit Schwächen", (state.vpnName || "Unbekannter Anbieter") + " – Score: " + scoreResult.score + "/100. Siehe Empfehlung.");
  } else {
    setStatus("warn", "VPN vermutet", "Rechenzentrum-Verbindung erkannt, Details unklar.");
  }
}

main();
