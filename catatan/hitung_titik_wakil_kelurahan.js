const fs = require("fs");
const path = require("path");

const geo = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/batas_kelurahan_kota_serang_big_juni_2026.geojson"), "utf8"));

function ringAreaCentroid(ring) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const cross = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    area += cross;
    cx += (ring[j][0] + ring[i][0]) * cross;
    cy += (ring[j][1] + ring[i][1]) * cross;
  }
  area *= 0.5;
  if (area === 0) return null;
  return { area, lon: cx / (6 * area), lat: cy / (6 * area) };
}

function ringContains(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonContains(coords, x, y) {
  if (!coords.length || !ringContains(coords[0], x, y)) return false;
  for (let h = 1; h < coords.length; h++) {
    if (ringContains(coords[h], x, y)) return false;
  }
  return true;
}

function featureContains(feature, lon, lat) {
  const g = feature.geometry;
  if (g.type === "Polygon") return polygonContains(g.coordinates, lon, lat);
  if (g.type === "MultiPolygon") return g.coordinates.some((poly) => polygonContains(poly, lon, lat));
  return false;
}

function polygonsOf(feature) {
  if (feature.geometry.type === "Polygon") return [feature.geometry.coordinates];
  if (feature.geometry.type === "MultiPolygon") return feature.geometry.coordinates;
  return [];
}

function featureCentroid(feature) {
  let areaSum = 0;
  let lonSum = 0;
  let latSum = 0;
  for (const poly of polygonsOf(feature)) {
    const outer = ringAreaCentroid(poly[0]);
    if (!outer) continue;
    const sign = outer.area < 0 ? -1 : 1;
    let area = Math.abs(outer.area);
    let lon = outer.lon;
    let lat = outer.lat;
    for (let h = 1; h < poly.length; h++) {
      const hole = ringAreaCentroid(poly[h]);
      if (!hole) continue;
      area -= Math.abs(hole.area);
    }
    areaSum += sign * area;
    lonSum += lon * Math.abs(area);
    latSum += lat * Math.abs(area);
  }
  const weight = polygonsOf(feature).reduce((sum, poly) => {
    const outer = ringAreaCentroid(poly[0]);
    return sum + (outer ? Math.abs(outer.area) : 0);
  }, 0);
  return { lon: lonSum / weight, lat: latSum / weight };
}

function dist2(lon1, lat1, lon2, lat2) {
  const lat0 = ((lat1 + lat2) / 2) * Math.PI / 180;
  const dx = (lon2 - lon1) * Math.cos(lat0);
  const dy = lat2 - lat1;
  return dx * dx + dy * dy;
}

function nearestInterior(feature, lon, lat) {
  let best = null;
  let bestD = Infinity;
  const consider = (x, y) => {
    if (!featureContains(feature, x, y)) return;
    const d = dist2(lon, lat, x, y);
    if (d < bestD) {
      bestD = d;
      best = { lon: x, lat: y };
    }
  };

  for (const poly of polygonsOf(feature)) {
    for (const ring of poly) {
      for (let i = 1; i < ring.length; i++) {
        const ax = ring[i - 1][0], ay = ring[i - 1][1];
        const bx = ring[i][0], by = ring[i][1];
        for (let s = 0; s <= 8; s++) {
          const t = s / 8;
          const x = ax + (bx - ax) * t;
          const y = ay + (by - ay) * t;
          const vx = lon - x;
          const vy = lat - y;
          const len = Math.hypot(vx, vy) || 1;
          for (const step of [1e-6, 5e-6, 2e-5, 8e-5, 2e-4]) {
            consider(x + (vx / len) * step, y + (vy / len) * step);
            consider(x - (vx / len) * step, y - (vy / len) * step);
          }
        }
      }
    }
  }

  if (!best) {
    for (const poly of polygonsOf(feature)) {
      const outer = poly[0];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of outer) {
        minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
        minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
      }
      for (let i = 1; i < 40; i++) {
        for (let j = 1; j < 40; j++) {
          consider(minX + ((maxX - minX) * i) / 40, minY + ((maxY - minY) * j) / 40);
        }
      }
    }
  }
  return best;
}

const rows = [["kode_pum", "kecamatan", "kelurahan", "lat_wakil", "lon_wakil", "metode"]];
let centroidCount = 0;
let fallbackCount = 0;

for (const feature of geo.features) {
  const p = feature.properties;
  const c = featureCentroid(feature);
  let lat = c.lat;
  let lon = c.lon;
  let metode = "centroid";
  if (!featureContains(feature, lon, lat)) {
    const fallback = nearestInterior(feature, lon, lat);
    if (!fallback) throw new Error("Tidak ada titik dalam untuk " + p.KDEPUM);
    lat = fallback.lat;
    lon = fallback.lon;
    metode = "titik_dalam_terdekat";
    fallbackCount++;
  } else {
    centroidCount++;
  }
  if (!featureContains(feature, lon, lat)) throw new Error("Titik wakil di luar " + p.KDEPUM);
  rows.push([p.KDEPUM, p.WADMKC, p.WADMKD, lat.toFixed(7), lon.toFixed(7), metode]);
}

fs.writeFileSync(path.join(__dirname, "../data/titik_wakil_kelurahan.csv"), rows.map((r) => r.join(",")).join("\n") + "\n");
console.log("KELURAHAN", geo.features.length);
console.log("CENTROID_DI_DALAM", centroidCount);
console.log("CADANGAN_TITIK_DALAM", fallbackCount);
