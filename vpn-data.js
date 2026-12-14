// Bekannte VPN-Anbieter: Schlüsselwörter in ASN/Org/ISP-Feldern -> Anzeigename
const VPN_PROVIDERS = {
  "nordvpn": "NordVPN",
  "expressvpn": "ExpressVPN",
  "surfshark": "Surfshark",
  "private internet access": "Private Internet Access",
  "london trust media": "Private Internet Access",
  "mullvad": "Mullvad",
  "datacamp": "Mullvad",
  "proton ag": "Proton VPN",
  "protonvpn": "Proton VPN",
  "cyberghost": "CyberGhost",
  "windscribe": "Windscribe",
  "torguard": "TorGuard",
  "ovpn.se": "OVPN",
  "ivpn": "IVPN",
  "astrill": "Astrill",
  "hidemyass": "HideMyAss",
  "tunnelbear": "TunnelBear",
  "vyprvpn": "VyprVPN",
  "golden frog": "VyprVPN",
  "purevpn": "PureVPN",
  "zenmate": "ZenMate",
  "hotspot shield": "Hotspot Shield",
  "anchorfree": "Hotspot Shield",
  "pango": "Hotspot Shield",
  "perfect privacy": "Perfect Privacy",
  "privado": "PrivadoVPN",
  "atlasvpn": "Atlas VPN",
  "ipvanish": "IPVanish",
  "highwinds": "IPVanish",
  "strongvpn": "StrongVPN",
  "overplay": "StrongVPN",
  "trustzone": "Trust.Zone",
  "airvpn": "AirVPN",
  "njal.la": "Njalla VPN",
  "packethub": "PacketHub (VPN-Infrastruktur)",
  "m247": "M247 (VPN-Infrastruktur)",
  "sphinx technologies": "Sphinx (VPN-Infrastruktur)",
  "gcore": "Gcore (VPN-Infrastruktur)"
};

// Rechenzentrum-/Cloud-Anbieter: starkes Indiz für VPN/Proxy, aber nicht zwingend
const DATACENTER_KEYWORDS = [
  "amazon", "aws", "google cloud", "google llc", "microsoft", "azure",
  "digitalocean", "hetzner", "ovh", "linode", "akamai", "vultr",
  "choopa", "contabo", "scaleway", "oracle cloud", "alibaba",
  "leaseweb", "choopa llc", "colocation", "hosting"
];

// Preis-Leistungs-Daten (Richtwerte, längster Vertragszeitraum, EUR/USD gemischt als ~EUR)
// features: 0-10 (Servernetz, Geräte, Speed, Extra-Features, Audit-Historie grob gewichtet)
const VPN_CATALOG = [
  { name: "Surfshark",   pricePerMonth: 2.19, devices: "unbegrenzt", features: 8, note: "Sehr günstig, unbegrenzte Geräte, guter Funktionsumfang" },
  { name: "Private Internet Access", pricePerMonth: 2.03, devices: "unbegrenzt", features: 7, note: "Sehr günstig, Open Source, bewährte No-Logs-Politik" },
  { name: "CyberGhost",  pricePerMonth: 2.19, devices: 7, features: 7, note: "Günstig, große Serverauswahl, lange Garantiezeit" },
  { name: "NordVPN",     pricePerMonth: 3.39, devices: 10, features: 9, note: "Top-Speed und Features, etwas teurer" },
  { name: "Proton VPN",  pricePerMonth: 3.59, devices: 10, features: 9, note: "Stark auf Privatsphäre, Open Source, Schweizer Basis" },
  { name: "Mullvad",     pricePerMonth: 5.00, devices: 5, features: 8, note: "Maximal anonym (Konto nur Nummer), flat 5 €/Monat" },
  { name: "ExpressVPN",  pricePerMonth: 6.67, devices: 8, features: 9, note: "Sehr schnell und zuverlässig, aber teuer" },
  { name: "Windscribe",  pricePerMonth: 5.75, devices: "unbegrenzt", features: 7, note: "Flexibel, großzügiger Gratis-Tarif" }
];
