/* MGRS <-> latitude/longitude (WGS84, UTM zones 80°S–84°N). Same formulas as the watch face (Geo.mc). */
(function (g) {
  "use strict";
  var A = 6378137, F = 1 / 298.257223563, K0 = 0.9996, E2 = F * (2 - F), EP2 = E2 / (1 - E2);
  var BANDS = "CDEFGHJKLMNPQRSTUVWXX", ROWS = "ABCDEFGHJKLMNPQRSTUV", SETS = ["STUVWXYZ", "ABCDEFGH", "JKLMNPQR"];
  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function zoneOf(lat, lon) {
    var z = Math.floor((lon + 180) / 6) + 1; if (z > 60) z = 60;
    if (lat >= 56 && lat < 64 && lon >= 3 && lon < 12) z = 32;
    if (lat >= 72 && lon >= 0 && lon < 42) z = lon < 9 ? 31 : lon < 21 ? 33 : lon < 33 ? 35 : 37;
    return z;
  }
  function toUtm(lat, lon, z) {
    var lon0 = rad((z - 1) * 6 - 180 + 3), phi = rad(lat), sp = Math.sin(phi), cp = Math.cos(phi), tp = Math.tan(phi);
    var n = A / Math.sqrt(1 - E2 * sp * sp), t = tp * tp, c = EP2 * cp * cp, a = cp * (rad(lon) - lon0), e4 = E2 * E2, e6 = e4 * E2;
    var m = A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi) + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi) - (35 * e6 / 3072) * Math.sin(6 * phi));
    var e = K0 * n * (a + (1 - t + c) * Math.pow(a, 3) / 6 + (5 - 18 * t + t * t + 72 * c - 58 * EP2) * Math.pow(a, 5) / 120) + 500000;
    var no = K0 * (m + n * tp * (a * a / 2 + (5 - t + 9 * c + 4 * c * c) * Math.pow(a, 4) / 24 + (61 - 58 * t + t * t + 600 * c - 330 * EP2) * Math.pow(a, 6) / 720));
    if (lat < 0) no += 10000000;
    return { e: e, n: no };
  }
  function fromUtm(z, south, e, no) {
    var x = e - 500000, y = south ? no - 10000000 : no, m = y / K0;
    var mu = m / (A * (1 - E2 / 4 - 3 * E2 * E2 / 64 - 5 * Math.pow(E2, 3) / 256));
    var e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2));
    var p1 = mu + (3 * e1 / 2 - 27 * Math.pow(e1, 3) / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * Math.pow(e1, 4) / 32) * Math.sin(4 * mu) + (151 * Math.pow(e1, 3) / 96) * Math.sin(6 * mu) + (1097 * Math.pow(e1, 4) / 512) * Math.sin(8 * mu);
    var s1 = Math.sin(p1), c1 = Math.cos(p1), t1 = Math.tan(p1) * Math.tan(p1), cc = EP2 * c1 * c1;
    var n1 = A / Math.sqrt(1 - E2 * s1 * s1), r1 = A * (1 - E2) / Math.pow(1 - E2 * s1 * s1, 1.5), d = x / (n1 * K0);
    var lat = p1 - (n1 * Math.tan(p1) / r1) * (d * d / 2 - (5 + 3 * t1 + 10 * cc - 4 * cc * cc - 9 * EP2) * Math.pow(d, 4) / 24 + (61 + 90 * t1 + 298 * cc + 45 * t1 * t1 - 252 * EP2 - 3 * cc * cc) * Math.pow(d, 6) / 720);
    var lon = (d - (1 + 2 * t1 + cc) * Math.pow(d, 3) / 6 + (5 - 2 * cc + 28 * t1 - 3 * cc * cc + 8 * EP2 + 24 * t1 * t1) * Math.pow(d, 5) / 120) / c1;
    return { lat: deg(lat), lon: (z - 1) * 6 - 180 + 3 + deg(lon) };
  }
  // "32U KV 9281 9939" (digits = 1 to 5 per axis)
  function versMgrs(lat, lon, digits) {
    if (lat < -80 || lat > 84) return null;
    digits = digits || 4;
    var z = zoneOf(lat, lon), u = toUtm(lat, lon, z), band = BANDS[Math.min(20, Math.floor((lat + 80) / 8))];
    var col = SETS[z % 3][Math.max(0, Math.min(7, Math.floor(u.e / 100000) - 1))];
    var ri = Math.floor(u.n / 100000) % 20; if (z % 2 === 0) ri = (ri + 5) % 20;
    var div = Math.pow(10, 5 - digits), pad = function (v) { v = String(Math.floor((Math.floor(v) % 100000) / div)); while (v.length < digits) v = "0" + v; return v; };
    return z + band + " " + col + ROWS[ri] + " " + pad(u.e) + " " + pad(u.n);
  }
  // Parses "32U KV 9281 9939", "32ukv92819939"… → { lat, lon } of the square centre, or null
  function depuisMgrs(txt) {
    var s = String(txt || "").toUpperCase().replace(/\s+/g, "");
    var m = /^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d*)$/.exec(s);
    if (!m) return null;
    var z = +m[1], band = m[2], digits = m[5];
    if (z < 1 || z > 60 || digits.length % 2 || digits.length > 10) return null;
    var k = digits.length / 2, div = Math.pow(10, 5 - k);
    var e100 = SETS[z % 3].indexOf(m[3]) + 1; if (e100 < 1) return null;
    var ri = ROWS.indexOf(m[4]); if (z % 2 === 0) ri = (ri - 5 + 20) % 20;
    var e = e100 * 100000 + (k ? +digits.slice(0, k) * div : 0) + div / 2;
    var nIn = (k ? +digits.slice(k) * div : 0) + div / 2;
    // northing: band latitude gives the 2 000 km cycle
    var bi = BANDS.indexOf(band), latMin = -80 + bi * 8, south = latMin < 0;
    var base = toUtm(latMin, (z - 1) * 6 - 180 + 3, z).n;
    var no = ri * 100000 + nIn;
    while (no < base - 100000) no += 2000000;
    var r = fromUtm(z, south, e, no);
    if (r.lat < -80 || r.lat > 84.5 || isNaN(r.lat)) return null;
    return r;
  }
  g.MGRS = { versMgrs: versMgrs, depuisMgrs: depuisMgrs };
  if (typeof module !== "undefined") module.exports = g.MGRS;
})(typeof window !== "undefined" ? window : globalThis);
