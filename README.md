# VPN Check

Eine kleine Web-App (rein statisch, kein Build-Schritt), die im Browser prüft:

1. **Läuft ein VPN?** – Erkennt bekannte VPN-Anbieter anhand von ASN/Org/ISP der öffentlichen IP (über `ipwho.is`, Fallback `ipapi.co`) und markiert Rechenzentrum-/Hosting-Verbindungen als VPN-Indiz.
2. **Wie gut ist es?** – Qualitäts-Score (0–100) aus:
   - WebRTC-Leak-Test (zeigt WebRTC eine andere als die HTTP-IP?)
   - Zeitzonen-Abgleich (Browser-Zeitzone vs. Zeitzone der VPN-IP)
   - Download-Geschwindigkeit (10-MB-Test über `speed.cloudflare.com`)
   - Latenz (beste von 3 Messungen)
3. **Empfehlung** – Fällt der Score unter 70 (oder ist gar kein VPN aktiv), empfiehlt die App automatisch das VPN mit dem besten Preis-Leistungs-Verhältnis aus einer eingebauten Vergleichstabelle (Features ÷ Preis pro Monat).

## Starten

Einfach `index.html` im Browser öffnen – oder lokal einen Mini-Server starten:

```bash
cd vpn-checker
python3 -m http.server 8080
# dann http://localhost:8080 öffnen
```

## Grenzen

- DNS-Leak- und Kill-Switch-Tests sind im reinen Browser technisch nicht möglich.
- Die VPN-Erkennung ist eine Heuristik:Cloud-/Rechenzentrum-IPs deuten auf ein VPN hin, sind es aber nicht immer; seriöse VPNs ohne bekannten Namen werden als „Rechenzentrum“ erkannt.
- Preise in der Vergleichstabelle sind Richtwerte (längster Vertragszeitraum) und ändern sich häufig.

## Dateien

- `index.html` – UI
- `style.css` – Styling
- `app.js` – Prüf- und Score-Logik
- `vpn-data.js` – VPN-Anbieter-Schlüsselwörter und Preis-Leistungs-Katalog
