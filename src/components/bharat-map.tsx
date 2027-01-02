import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Clock, List, Map as MapIcon, Search, X } from "lucide-react";
import type { Place } from "@/data/places";
import { INDIA_SKETCH, INDIA_SKETCH_BOX } from "@/data/india-sketch";
import districtHi from "@/data/district-hi.json";
import { getGoogleRoad, getRoadKms, type GoogleRoad, type RoadLabels, type RoadMark } from "@/lib/google-road";

const leafletPromise = typeof window === "undefined" ? null : import("leaflet");
const outlinePromise = import("@/data/india-outline.json");

const JAIPUR = { lat: 26.9124, lng: 75.7873 };
const DEFAULT_HOME = "g1269515";
const HOME_KEY = "manzil-home";

function readHomeId() {
  if (typeof window === "undefined") return DEFAULT_HOME;
  try {
    return localStorage.getItem(HOME_KEY) || DEFAULT_HOME;
  } catch {
    return DEFAULT_HOME;
  }
}

const DIRS = [
  "उत्तर",
  "उत्तर-पूर्व",
  "पूर्व",
  "दक्षिण-पूर्व",
  "दक्षिण",
  "दक्षिण-पश्चिम",
  "पश्चिम",
  "उत्तर-पश्चिम",
] as const;

const CAPITAL: Record<string, string[]> = {
  "अंडमान और निकोबार": ["पोर्ट ब्लेयर"],
  "अरुणाचल प्रदेश": ["ईटानगर"],
  असम: ["दिसपुर"],
  "आंध्र प्रदेश": ["अमरावती"],
  "उत्तर प्रदेश": ["लखनऊ"],
  उत्तराखंड: ["देहरादून"],
  ओडिशा: ["भुवनेश्वर"],
  कर्नाटक: ["बेंगलुरु"],
  केरल: ["तिरुवनंतपुरम"],
  गुजरात: ["गांधीनगर"],
  गोवा: ["पणजी"],
  चंडीगढ़: ["चंडीगढ़"],
  छत्तीसगढ़: ["रायपुर"],
  "जम्मू और कश्मीर": ["जम्मू", "श्रीनगर"],
  झारखंड: ["राँची"],
  तमिलनाडु: ["चेन्नई"],
  तेलंगाना: ["हैदराबाद"],
  त्रिपुरा: ["अगरतला"],
  "दादरा और नगर हवेली और दमन और दीव": ["दमण", "सिलवासा"],
  दिल्ली: ["नई दिल्ली", "दिल्ली"],
  नागालैंड: ["कोहिमा"],
  "पश्चिम बंगाल": ["कोलकाता"],
  पुडुचेरी: ["पुडुचेरी"],
  बिहार: ["पटना"],
  मणिपुर: ["इम्फाल"],
  "मध्य प्रदेश": ["भोपाल"],
  महाराष्ट्र: ["मुम्बई", "मुंबई"],
  मिज़ोरम: ["आइज़ोल"],
  मेघालय: ["शिलांग"],
  राजस्थान: ["जयपुर"],
  लक्षद्वीप: ["कवरत्ती"],
  लद्दाख: ["लेह"],
  सिक्किम: ["गंगटोक"],
  "हिमाचल प्रदेश": ["शिमला"],
};

function foldHi(name: string) {
  return name
    .normalize("NFC")
    .replace(/[\u093c\u0901\u0902\u0903\s]/g, "")
    .replace(/ी/g, "ि")
    .replace(/ू/g, "ु")
    .replace(/ै/g, "े")
    .replace(/ौ/g, "ो")
    .replace(/ॉ/g, "ो");
}

function isCapital(place: Place) {
  if (place.kind !== "राजधानी" && place.tier !== 1) return false;
  return CAPITAL[place.state]?.includes(place.name) ?? false;
}

const INDIA_BOUNDS: [[number, number], [number, number]] = [
  [6.4, 67.8],
  [37.2, 97.6],
];

const STATE_HI: Record<string, string> = {
  "Andaman and Nicobar": "अंडमान और निकोबार",
  Telangana: "तेलंगाना",
  "Andhra Pradesh": "आंध्र प्रदेश",
  "Arunachal Pradesh": "अरुणाचल प्रदेश",
  Assam: "असम",
  Bihar: "बिहार",
  Chandigarh: "चंडीगढ़",
  Chhattisgarh: "छत्तीसगढ़",
  "Dadra and Nagar Haveli": "दादरा और नगर हवेली",
  "Daman and Diu": "दमन और दीव",
  Delhi: "दिल्ली",
  Goa: "गोवा",
  Gujarat: "गुजरात",
  Haryana: "हरियाणा",
  "Himachal Pradesh": "हिमाचल प्रदेश",
  Jharkhand: "झारखंड",
  Karnataka: "कर्नाटक",
  Kerala: "केरल",
  Lakshadweep: "लक्षद्वीप",
  "Madhya Pradesh": "मध्य प्रदेश",
  Maharashtra: "महाराष्ट्र",
  Manipur: "मणिपुर",
  Meghalaya: "मेघालय",
  Mizoram: "मिज़ोरम",
  Nagaland: "नागालैंड",
  Orissa: "ओडिशा",
  Puducherry: "पुडुचेरी",
  Punjab: "पंजाब",
  Rajasthan: "राजस्थान",
  Sikkim: "सिक्किम",
  "Tamil Nadu": "तमिलनाडु",
  Tripura: "त्रिपुरा",
  "Uttar Pradesh": "उत्तर प्रदेश",
  Uttaranchal: "उत्तराखंड",
  "West Bengal": "पश्चिम बंगाल",
  "Jammu and Kashmir": "जम्मू और कश्मीर",
  Ladakh: "लद्दाख",
};

const STATE_EN: Record<string, string> = Object.fromEntries(
  Object.entries(STATE_HI).map(([english, hindi]) => [hindi, english]),
);

function placeQuery(place: { en: string; state: string }) {
  const state = STATE_EN[place.state];
  return state ? `${place.en}, ${state}, India` : `${place.en}, India`;
}

function stateFill(name: string) {
  return (
    STATE_COLOR[name] ??
    `hsl(${[...name].reduce((hash, char) => (hash * 33 + char.charCodeAt(0)) % 360, 0)} 58% 72%)`
  );
}

const STATE_COLOR: Record<string, string> = {
  Rajasthan: "#f3d7a1",
  Gujarat: "#7dcec4",
  Maharashtra: "#f0a07a",
  "Madhya Pradesh": "#9ccc8a",
  "Uttar Pradesh": "#dcc8f0",
  Bihar: "#f0b0c4",
  "West Bengal": "#8eb6e4",
  Orissa: "#f6c3a4",
  Chhattisgarh: "#7eb6d8",
  Jharkhand: "#d98a62",
  Punjab: "#f6c6d2",
  Haryana: "#f7c4a0",
  "Himachal Pradesh": "#b7d4f2",
  Uttaranchal: "#6eae86",
  "Jammu and Kashmir": "#c5b6e8",
  Ladakh: "#e6d7c3",
  Delhi: "#e07080",
  "Tamil Nadu": "#aeb6ea",
  Kerala: "#62c49a",
  Karnataka: "#e8c56a",
  "Andhra Pradesh": "#d7ecc4",
  Telangana: "#e09ab8",
  Goa: "#67c4d0",
  Assam: "#a8d06a",
  "Arunachal Pradesh": "#b9dff0",
  Meghalaya: "#d7b6d4",
  Manipur: "#e0b0d4",
  Mizoram: "#a8d8e0",
  Nagaland: "#e0b48a",
  Tripura: "#f0c8bc",
  Sikkim: "#f0c4de",
  "Andaman and Nicobar": "#9fd6c8",
  Lakshadweep: "#8fd0e0",
  Puducherry: "#f0b8c8",
  Chandigarh: "#f7e7a8",
  "Dadra and Nagar Haveli": "#c9e0a0",
  "Daman and Diu": "#f0d0b0",
};

function featurePoint(feature: GeoJSON.Feature): [number, number] | null {
  const geometry = feature.geometry;
  if (!geometry) return null;
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  let best: number[][] = [];
  for (const polygon of polygons) {
    const ring = polygon[0] as number[][];
    if (ring && ring.length > best.length) best = ring;
  }
  if (!best.length) return null;
  let lat = 0;
  let lng = 0;
  for (const pair of best) {
    lng += pair[0];
    lat += pair[1];
  }
  return [lat / best.length, lng / best.length];
}

function featureBox(feature: GeoJSON.Feature): [number, number, number, number] | null {
  const geometry = feature.geometry;
  if (!geometry) return null;
  let south = Infinity;
  let west = Infinity;
  let north = -Infinity;
  let east = -Infinity;
  const visit = (pair: number[]) => {
    if (pair[0] < west) west = pair[0];
    if (pair[0] > east) east = pair[0];
    if (pair[1] < south) south = pair[1];
    if (pair[1] > north) north = pair[1];
  };
  const polygons =
    geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon"
        ? geometry.coordinates
        : [];
  for (const polygon of polygons) {
    for (const ring of polygon) for (const pair of ring as number[][]) visit(pair);
  }
  if (south === Infinity) return null;
  return [south, west, north, east];
}

type Filter = "सभी" | "शहर" | "कस्बे" | "राजधानी" | "तहसील" | "गाँव" | "धार्मिक" | "पर्यटन";

function formatKm(km: number) {
  return new Intl.NumberFormat("en-IN").format(km);
}

const HI_VOWEL: Record<string, string> = {
  अ: "a",
  आ: "a",
  इ: "i",
  ई: "i",
  उ: "u",
  ऊ: "u",
  ऋ: "ri",
  ए: "e",
  ऐ: "ai",
  ओ: "o",
  औ: "au",
};
const HI_CONS: Record<string, string> = {
  क: "k",
  ख: "kh",
  ग: "g",
  घ: "gh",
  ङ: "n",
  च: "ch",
  छ: "chh",
  ज: "j",
  झ: "jh",
  ञ: "n",
  ट: "t",
  ठ: "th",
  ड: "d",
  ढ: "dh",
  ण: "n",
  त: "t",
  थ: "th",
  द: "d",
  ध: "dh",
  न: "n",
  प: "p",
  फ: "ph",
  ब: "b",
  भ: "bh",
  म: "m",
  य: "y",
  र: "r",
  ल: "l",
  व: "v",
  श: "sh",
  ष: "sh",
  स: "s",
  ह: "h",
  ळ: "l",
  ज़: "z",
  ड़: "r",
  ढ़: "rh",
};
const HI_MATRA: Record<string, string> = {
  "ा": "a",
  "ि": "i",
  "ी": "i",
  "ु": "u",
  "ू": "u",
  "ृ": "ri",
  "े": "e",
  "ै": "ai",
  "ो": "o",
  "ौ": "au",
  "ॉ": "o",
  "ॅ": "e",
};
const HI_NUKTA: Record<string, string> = { क: "q", ख: "kh", ग: "gh", ज: "z", ड: "r", ढ: "rh", फ: "f" };

function transliterateHi(value: string) {
  const chars = [...value.normalize("NFC")];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === " " || ch === "-" || ch === "·") {
      out += ch === "·" ? " " : ch;
      continue;
    }
    if (ch === "ं" || ch === "ँ") {
      out += "n";
      continue;
    }
    if (HI_VOWEL[ch]) {
      out += HI_VOWEL[ch];
      continue;
    }
    if (!HI_CONS[ch]) continue;
    let base = HI_CONS[ch];
    let j = i + 1;
    if (chars[j] === "़") {
      base = HI_NUKTA[ch] ?? base;
      j += 1;
    }
    if (chars[j] === "ं" || chars[j] === "ँ") {
      base += "n";
      j += 1;
    }
    const mark = chars[j];
    if (mark === "्") {
      out += base;
      i = j;
      continue;
    }
    if (HI_MATRA[mark]) {
      out += base + HI_MATRA[mark];
      i = j;
      continue;
    }
    const ahead = chars.slice(j);
    const next = ahead[0];
    const afterNukta = next && HI_CONS[next] ? (ahead[1] === "़" ? ahead[2] : ahead[1]) : "";
    const drop =
      ahead.length === 0 ||
      Boolean(HI_CONS[next] && HI_MATRA[afterNukta]) ||
      !ahead.some((item) => HI_MATRA[item] || HI_VOWEL[item]);
    out += drop ? base : `${base}a`;
    i = j - 1;
  }
  return out
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(^|[\s-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
}

function englishName(place: { name: string; en: string }) {
  const en = place.en.trim();
  if (en && en !== place.name && !/[\u0900-\u097F]/.test(en)) return en;
  return transliterateHi(place.name);
}

function onRoadKm(place: Place) {
  if (place.kind === "राजधानी" || (place.kind === "शहर" && place.tier <= 1)) return 5;
  if (place.kind === "शहर") return 4;
  if (place.kind === "कस्बा" || place.kind === "तहसील") return 3;
  return 0;
}

function googleSaid(place: Place, names: string[]) {
  const en = place.en.trim().toLowerCase();
  if (en.length < 4) return false;
  return names.some((name) => {
    const label = name.toLowerCase();
    return label === en || label.endsWith(` ${en}`) || label.startsWith(`${en},`) || label.startsWith(`${en} `);
  });
}

function stopsAlong(
  path: [number, number][],
  places: Place[],
  dest: Place,
  origin: Place | null,
  named: string[] = [],
) {
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    const dlat = (path[i][0] - path[i - 1][0]) * 111;
    const dlng =
      (path[i][1] - path[i - 1][1]) * 111 * Math.cos((path[i - 1][0] * Math.PI) / 180);
    cum.push(cum[i - 1] + Math.hypot(dlat, dlng));
  }
  const hits: { place: Place; at: number; off: number }[] = [];
  for (const place of places) {
    if (place.note?.startsWith("बस स्टैंड") && place.id !== dest.id) continue;
    if (place.note?.startsWith("बाज़ार") && place.id !== dest.id) continue;
    const major = place.kind === "शहर" || place.kind === "राजधानी";
    const town = place.kind === "कस्बा";
    const tehsil = place.kind === "तहसील";
    const village = place.kind === "गाँव" && place.pop >= 6000;
    if (!major && !town && !tehsil && !village && place.id !== dest.id) continue;
    const roadEnd = cum[cum.length - 1];
    const smallDest = dest.kind === "गाँव" || dest.kind === "कस्बा" || dest.pop < 20000;
    const limit = place.id === dest.id ? 12 : village ? 3 : onRoadKm(place);
    let bestOff = Infinity;
    let bestAt = 0;
    const py = place.lat * 111;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      if (place.lat < Math.min(a[0], b[0]) - 0.3 || place.lat > Math.max(a[0], b[0]) + 0.3) continue;
      if (place.lng < Math.min(a[1], b[1]) - 0.3 || place.lng > Math.max(a[1], b[1]) + 0.3) continue;
      const cos = Math.cos((a[0] * Math.PI) / 180);
      const ax = a[1] * 111 * cos;
      const ay = a[0] * 111;
      const bx = b[1] * 111 * cos;
      const by = b[0] * 111;
      const px = place.lng * 111 * cos;
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (off < bestOff) {
        bestOff = off;
        bestAt = cum[i - 1] + t * Math.hypot(dx, dy);
      }
    }
    if (bestOff > limit) {
      const approach =
        smallDest &&
        place.pop >= 6000 &&
        bestOff <= 12 &&
        bestAt > roadEnd - 45 &&
        bestAt < roadEnd - 4 &&
        place.kind !== "पर्यटन" &&
        place.kind !== "धार्मिक";
      if (!approach) continue;
    }
    hits.push({ place, at: bestAt, off: bestOff });
  }
  const roadEnd = cum[cum.length - 1];
  const onWay = hits.filter((row) => {
    if (row.place.id === dest.id) return true;
    if (row.at < 10) return false;
    if (row.at > roadEnd - 12 && row.place.kind !== "शहर" && row.place.kind !== "राजधानी") return false;
    return row.at <= roadEnd + 6;
  });
  onWay.sort((a, b) => a.at - b.at || a.place.tier - b.place.tier);
  const kept: typeof onWay = [];
  const rank = (row: (typeof onWay)[number]) =>
    (row.place.id === dest.id ? -1 : 0) +
    (row.place.kind === "राजधानी" ? 0 : row.place.kind === "शहर" ? 1 : 3) +
    row.place.tier;
  for (const hit of onWay) {
    const prev = kept[kept.length - 1];
    if (
      prev &&
      hit.at - prev.at < 4 &&
      hit.place.id !== dest.id &&
      prev.place.id !== dest.id
    ) {
      if (rank(hit) < rank(prev)) kept[kept.length - 1] = hit;
      continue;
    }
    kept.push(hit);
  }
  const rows: { place: Place; at: number }[] = [];
  const seen = new Set<string>();
  for (const row of kept) {
    if (seen.has(row.place.id)) continue;
    seen.add(row.place.id);
    rows.push({ place: row.place, at: row.at });
  }
  if (rows[0]?.place.id !== (origin?.id ?? "")) {
    const start = origin ?? places.find((place) => place.km === 0) ?? null;
    if (start && rows[0]?.place.id !== start.id) rows.unshift({ place: start, at: 0 });
  }
  const destAt = rows.findIndex((row) => row.place.id === dest.id);
  if (destAt === -1) rows.push({ place: dest, at: cum[cum.length - 1] });
  else if (destAt !== rows.length - 1) rows.push(rows.splice(destAt, 1)[0]);
  return rows;
}

function foldName(value: string) {
  return value
    .toLowerCase()
    .replace(/़/g, "")
    .replace(/\s+/g, "")
    .replace(/पुरा$/u, "पुर")
    .replace(/pura$/i, "pur");
}

function consonants(value: string) {
  return foldName(value)
    .replace(/ं|ँ/g, "न")
    .replace(/्/g, "")
    .replace(/[ािीुूेैोौ]/g, "");
}

function namesClose(a: string, b: string) {
  const left = consonants(a);
  const right = consonants(b);
  if (left.length < 3 || right.length < 3) return left === right && left.length > 0;
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (left.length === right.length) {
      i += 1;
      j += 1;
    } else if (left.length > right.length) i += 1;
    else j += 1;
  }
  return true;
}

function hasHindi(value: string) {
  return /[\u0900-\u097F]/.test(value);
}

type StateShape = {
  hindi: string;
  bbox: [number, number, number, number];
  rings: [number, number][][];
};

let stateShapes: StateShape[] | null = null;

function ringHits(lng: number, lat: number, ring: [number, number][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][1];
    const yj = ring[j][1];
    if ((yi > lat) === (yj > lat)) continue;
    const xi = ring[i][0];
    const xj = ring[j][0];
    const cross = ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (lng < cross) inside = !inside;
  }
  return inside;
}

function rememberStates(collection: { features: { properties?: { name?: string }; geometry?: { type?: string; coordinates?: unknown } }[] }) {
  stateShapes = collection.features.flatMap((feature) => {
    const english = feature.properties?.name ?? "";
    const hindi = STATE_HI[english];
    const geometry = feature.geometry;
    if (!hindi || !geometry?.coordinates) return [];
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates as [number, number][][]]
        : geometry.type === "MultiPolygon"
          ? (geometry.coordinates as [number, number][][][])
          : [];
    const rings = polygons.flat();
    let minLng = 180;
    let minLat = 90;
    let maxLng = -180;
    let maxLat = -90;
    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
    return [{ hindi, bbox: [minLng, minLat, maxLng, maxLat] as [number, number, number, number], rings }];
  });
}

function stateHindiAt(lat: number, lng: number) {
  if (!stateShapes) return "";
  for (const state of stateShapes) {
    const [minLng, minLat, maxLng, maxLat] = state.bbox;
    if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) continue;
    let inside = false;
    for (const ring of state.rings) if (ringHits(lng, lat, ring)) inside = !inside;
    if (inside) return state.hindi;
  }
  return "";
}

outlinePromise.then((mod) => {
  const collection = (mod as { default?: { features: { properties?: { name?: string }; geometry?: { type?: string; coordinates?: unknown } }[] } }).default ?? mod;
  rememberStates(collection as { features: { properties?: { name?: string }; geometry?: { type?: string; coordinates?: unknown } }[] });
});

function stopsFromLabels(
  path: [number, number][],
  labels: RoadLabels,
  catalog: Place[],
  dest: Place,
  origin: Place | null,
) {
  const rows: { place: Place; at: number }[] = [];
  const used = new Set<string>();
  const start = origin ?? catalog.find((place) => place.km === 0) ?? null;
  if (start) {
    rows.push({ place: start, at: 0 });
    used.add(foldName(start.name));
  }
  for (const spot of labels.spots) {
    const key = foldName(spot.name);
    if (used.has(key) || key === foldName(dest.name)) continue;
    let match: Place | null = null;
    let matchScore = Infinity;
    for (const place of catalog) {
      if (place.kind === "धार्मिक") continue;
      const km = haversineKm(spot.lat, spot.lng, place.lat, place.lng);
      if (km > 15) continue;
      const exact = foldName(place.name) === key || foldName(place.en) === key;
      const fuzzy = !exact && km <= 8 && namesClose(place.name, spot.name);
      if (!exact && !fuzzy) continue;
      const score = km + (exact ? 0 : 3);
      if (score < matchScore) {
        match = place;
        matchScore = score;
      }
    }
    if (!match && !hasHindi(spot.name)) continue;
    const located = stateHindiAt(spot.lat, spot.lng);
    const place =
      match ??
      ({
        id: `way-${spot.lat.toFixed(3)}-${spot.lng.toFixed(3)}`,
        name: spot.name,
        en: spot.en && !/[\u0900-\u097F]/.test(spot.en) ? spot.en : transliterateHi(spot.name) || spot.name,
        lat: spot.lat,
        lng: spot.lng,
        km: 0,
        pop: 0,
        tier: 3,
        kind: "कस्बा",
        state: located,
      } satisfies Place);
    used.add(key);
    rows.push({ place, at: Math.max(0.6, spot.at) });
  }
  const endAt = path.reduce((sum, point, index) => {
    if (index === 0) return 0;
    const prev = path[index - 1];
    return sum + haversineKm(prev[0], prev[1], point[0], point[1]);
  }, 0);
  if (!used.has(foldName(dest.name))) rows.push({ place: dest, at: Math.max(endAt, rows.at(-1)?.at ?? 0) });
  else rows.push({ place: dest, at: Math.max(endAt, rows.at(-1)?.at ?? 0) });
  rows.sort((a, b) => a.at - b.at);
  const unique: { place: Place; at: number }[] = [];
  const ids = new Set<string>();
  for (const row of rows) {
    if (ids.has(row.place.id)) continue;
    ids.add(row.place.id);
    unique.push(row);
  }
  const destAt = unique.findIndex((row) => row.place.id === dest.id);
  if (destAt >= 0 && destAt !== unique.length - 1) unique.push(unique.splice(destAt, 1)[0]);
  return unique;
}

function pointAlong(path: [number, number][], lat: number, lng: number) {
  let bestOff = Infinity;
  let bestAt = 0;
  let cum = 0;
  const py = lat * 111;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const cos = Math.cos((a[0] * Math.PI) / 180);
    const ax = a[1] * 111 * cos;
    const bx = b[1] * 111 * cos;
    const ay = a[0] * 111;
    const by = b[0] * 111;
    const px = lng * 111 * cos;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / len2;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    const seg = Math.hypot(dx, dy);
    if (off < bestOff) {
      bestOff = off;
      bestAt = cum + t * seg;
    }
    cum += seg;
  }
  return { off: bestOff, at: bestAt };
}

function stopsFromGoogle(
  path: [number, number][],
  marks: RoadMark[],
  catalog: Place[],
  dest: Place,
  origin: Place | null,
) {
  const rows: { place: Place; at: number }[] = [];
  const start = origin ?? catalog.find((place) => place.km === 0) ?? null;
  if (start) rows.push({ place: start, at: 0 });
  const used = new Set<string>(start ? [foldName(start.name), foldName(start.en)] : []);
  const ranked = marks
    .map((mark) => ({ mark, ...pointAlong(path, mark.lat, mark.lng) }))
    .filter((row) => row.off <= 18 && row.at > 6)
    .sort((a, b) => a.at - b.at);
  for (const row of ranked) {
    const key = foldName(row.mark.name);
    if (!key || used.has(key) || key === foldName(dest.name) || key === foldName(dest.en)) continue;
    if (haversineKm(path[0][0], path[0][1], row.mark.lat, row.mark.lng) < 8) continue;
    let match: Place | null = null;
    let matchKm = Infinity;
    for (const place of catalog) {
      if (foldName(place.name) !== key && foldName(place.en) !== key) continue;
      const km = haversineKm(row.mark.lat, row.mark.lng, place.lat, place.lng);
      if (km > 18 || km >= matchKm) continue;
      match = place;
      matchKm = km;
    }
    used.add(key);
    if (!match || !hasHindi(match.name)) continue;
    rows.push({ place: match, at: row.at });
  }
  const endAt = path.reduce((sum, point, index) => {
    if (index === 0) return 0;
    const prev = path[index - 1];
    return sum + haversineKm(prev[0], prev[1], point[0], point[1]);
  }, 0);
  rows.push({ place: dest, at: Math.max(endAt, rows.at(-1)?.at ?? 0) });
  const destAt = rows.findIndex((row) => row.place.id === dest.id);
  if (destAt >= 0 && destAt !== rows.length - 1) rows.push(rows.splice(destAt, 1)[0]);
  return rows;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const p = Math.PI / 180;
  const x = (lat2 - lat1) * p;
  const y = (lng2 - lng1) * p;
  const h =
    Math.sin(x / 2) ** 2 + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(y / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function bearingBetween(fromLat: number, fromLng: number, lat: number, lng: number) {
  const p1 = (fromLat * Math.PI) / 180;
  const p2 = (lat * Math.PI) / 180;
  const dl = ((lng - fromLng) * Math.PI) / 180;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (Math.atan2(y, x) * 180) / Math.PI;
}

function bearing(lat: number, lng: number) {
  return bearingBetween(JAIPUR.lat, JAIPUR.lng, lat, lng);
}

function escapeHtml(value: string) {
  return value
    .split("&")
    .join("&" + "amp;")
    .split("<")
    .join("&" + "lt;")
    .split(">")
    .join("&" + "gt;")
    .split('"')
    .join("&" + "quot;");
}

function formatDrive(seconds: number) {
  const total = Math.max(1, Math.round(seconds / 60));
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  const parts: string[] = [];
  if (days === 1) parts.push("1 दिन");
  else if (days > 1) parts.push(`${days} दिन`);
  if (hours === 1) parts.push("1 घंटा");
  else if (hours > 1) parts.push(`${hours} घंटे`);
  if (mins > 0 && days === 0) parts.push(`${mins} मिनट`);
  return parts.join(" ") || "1 मिनट";
}

function googleMapsHref(
  from: { id: string; name: string; en: string; state: string; lat: number; lng: number } | null,
  to: Place,
) {
  const dest = to.en ? placeQuery(to) : `${to.lat},${to.lng}`;
  if (!from || from.id === to.id) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(dest)}`;
  }
  const origin = from.en ? placeQuery(from) : `${from.lat},${from.lng}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
}

function routeLine(via: string) {
  const parts = [
    ...new Set(
      via
        .split(/\s+and\s+/i)
        .map((part) => part.trim())
        .filter(Boolean),
    ),
  ];
  return `वाया ${parts.join(" · ")}`;
}

type RoadRoute = GoogleRoad;

function matchScore(place: Place, query: string, lower: string) {
  const en = place.en.toLowerCase();
  if (place.name === query || en === lower) return 0;
  if (place.name.startsWith(query) || en.startsWith(lower)) return 1;
  if (place.name.includes(query) || en.includes(lower)) return 2;
  return 9;
}

function withOriginKm(list: Place[], origin: { id: string; lat: number; lng: number }) {
  return list.map((place) => {
    const km =
      place.id === origin.id
        ? 0
        : Math.max(1, Math.round(haversineKm(origin.lat, origin.lng, place.lat, place.lng)));
    return place.km === km ? place : { ...place, km };
  });
}

export function BharatMap() {
  const hostRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const mapApi = useRef<{
    fly: (lat: number, lng: number) => void;
    india: () => void;
    select: (id: string | null, fromId?: string | null) => void;
    showRoute: (path: [number, number][], covered?: boolean) => void;
    pinHere: (point: { lat: number; lng: number } | null) => void;
  } | null>(null);
  const [ready, setReady] = useState(false);
  const [hintOn, setHintOn] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [listRoad, setListRoad] = useState<Record<string, number>>({});
  const [touristIds, setTouristIds] = useState<Set<string>>(new Set());
  const [sacredMode, setSacredMode] = useState(false);
  const [filter, setFilter] = useState<Filter>("सभी");
  const [limit, setLimit] = useState(40);
  const [places, setPlaces] = useState<Place[]>([]);
  const [homeId, setHomeId] = useState(readHomeId);
  const [homeOpen, setHomeOpen] = useState(false);
  const [homeQuery, setHomeQuery] = useState("");
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [hereOn, setHereOn] = useState(false);
  const [hereBusy, setHereBusy] = useState(false);
  const [hereMsg, setHereMsg] = useState("");
  const placesRef = useRef<Place[]>([]);
  const rawRef = useRef<Place[]>([]);
  const homeRef = useRef<{ id: string; lat: number; lng: number; name: string } | null>(null);
  const homeIdRef = useRef(homeId);
  homeIdRef.current = homeId;
  const sacredModeRef = useRef(false);
  sacredModeRef.current = sacredMode;
  const syncRef = useRef<(() => void) | null>(null);
  const districtPaintRef = useRef<(() => void) | null>(null);
  const [road, setRoad] = useState<RoadRoute | "none" | "loading" | "idle">("idle");
  const [routePick, setRoutePick] = useState(0);
  const [statesReady, setStatesReady] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const roadCache = useRef(new Map<string, RoadRoute | "none">());
  const roadPathRef = useRef<[number, number][] | null>(null);
  const chooseRef = useRef<(place: Place) => void>(() => {});

  const selected = places.find((place) => place.id === selectedId) ?? null;
  const home = useMemo(
    () => places.find((place) => place.id === homeId) ?? places.find((place) => place.km === 0) ?? null,
    [places, homeId],
  );
  const herePlace = useMemo<Place | null>(() => {
    if (!hereOn || !here) return null;
    return {
      id: "here",
      name: "यहाँ",
      en: "",
      lat: here.lat,
      lng: here.lng,
      km: 0,
      pop: 0,
      tier: 1,
      kind: "शहर",
      state: "",
      note: "आपकी मौजूदा जगह",
    };
  }, [hereOn, here]);
  const measure = herePlace ?? home;
  const straightKm = selected ? selected.km : 0;
  const aim = selected
    ? bearingBetween(measure?.lat ?? JAIPUR.lat, measure?.lng ?? JAIPUR.lng, selected.lat, selected.lng)
    : 0;
  const active = useMemo(() => {
    if (typeof road !== "object") return road;
    const list = (road.routes?.length
      ? road.routes
      : [{ km: road.km, seconds: road.seconds, via: road.via, path: road.path, along: road.along }]
    )
      .slice()
      .sort((a, b) => a.seconds - b.seconds || a.km - b.km);
    const pick = list[Math.min(routePick, list.length - 1)] ?? list[0];
    return { ...road, km: pick.km, seconds: pick.seconds, via: pick.via, path: pick.path, along: pick.along ?? [], routes: list };
  }, [road, routePick]);

  useEffect(() => {
    const pin = () => {
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    };
    const view = window.visualViewport;
    view?.addEventListener("scroll", pin);
    view?.addEventListener("resize", pin);
    window.addEventListener("scroll", pin, { passive: true });
    return () => {
      view?.removeEventListener("scroll", pin);
      view?.removeEventListener("resize", pin);
      window.removeEventListener("scroll", pin);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void Promise.all([
      import("@/data/places"),
      import("@/data/sacred"),
      import("@/data/tirtha"),
      import("@/data/soi"),
      import("@/data/bus-stands"),
      import("@/data/bazaars"),
      import("@/data/tourist"),
      import("@/data/tourist-names"),
    ]).then(([mod, sacred, tirtha, soi, bus, bazaar, tourist, names]) => {
      if (cancelled) return;
      const all = mod.PLACES.concat(sacred.SACRED, tirtha.TIRTHA, soi.SOI, bus.BUS_STANDS, bazaar.BAZAARS, tourist.TOURIST);
      rawRef.current = all;
      setTouristIds(names.extraTouristIds(all));
      const origin =
        all.find((place) => place.id === homeIdRef.current) ??
        all.find((place) => place.id === DEFAULT_HOME) ??
        null;
      if (origin) {
        homeRef.current = { id: origin.id, lat: origin.lat, lng: origin.lng, name: origin.name };
        if (origin.id !== homeIdRef.current) setHomeId(origin.id);
        const next = withOriginKm(all, origin);
        placesRef.current = next;
        setPlaces(next);
      } else {
        placesRef.current = all;
        setPlaces(all);
      }
      syncRef.current?.();
      districtPaintRef.current?.();
    });
    return () => {
      cancelled = true;
    };
  }, [ready]);

  useEffect(() => {
    syncRef.current?.();
  }, [sacredMode]);

  useEffect(() => {
    const origin = measure;
    if (!selected || !origin || origin.id === selected.id) {
      setRoad("idle");
      return;
    }
    const key = `${origin.id}>${selected.id}`;
    const cached = roadCache.current.get(key);
    if (cached === "none" || (cached && cached.shaped)) {
      setRoad(cached);
      return;
    }
    const controller = { cancelled: false };
    setRoad("loading");
    setRoutePick(0);
    getGoogleRoad({
      data: {
        lat: selected.lat,
        lng: selected.lng,
        fromLat: origin.lat,
        fromLng: origin.lng,
        fromName: origin.en ? placeQuery(origin) : "",
        shape: true,
      },
    })
      .then((road) => {
        if (controller.cancelled) return;
        if (road) roadCache.current.set(key, road);
        setRoad(road ?? "none");
      })
      .catch(() => {
        if (!controller.cancelled) setRoad("none");
      });
    return () => {
      controller.cancelled = true;
    };
  }, [selected, measure]);

  useEffect(() => {
    const trip = Boolean(selected && selected.km !== 0);
    const suggested = typeof active === "object" && active.path.length > 2 ? active.path : null;
    roadPathRef.current = trip && suggested ? suggested : null;
    syncRef.current?.();
  }, [active, selected]);

  useEffect(() => {
    let live = true;
    outlinePromise.then(() => {
      if (live) setStatesReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const stops = useMemo(() => {
    if (!selected || typeof active !== "object" || active.path.length < 2) return [];
    if (selected.km === 0) return [];
    const google = stopsFromGoogle(active.path, active.along ?? [], places, selected, measure);
    const named = stopsAlong(active.path, places, selected, measure, []);
    const seen = new Set(named.map((row) => foldName(row.place.name)));
    const extra = google.filter((row) => {
      if (row.place.id === selected.id || row.place.id === measure?.id) return false;
      const key = foldName(row.place.name);
      return Boolean(key) && !seen.has(key);
    });
    const rows = [...named, ...extra].sort((a, b) => a.at - b.at);
    const destAt = rows.findIndex((row) => row.place.id === selected.id);
    if (destAt >= 0 && destAt !== rows.length - 1) rows.push(rows.splice(destAt, 1)[0]);
    return rows.length >= 2 ? rows : google;
  }, [selected, active, places, measure, statesReady]);

  const results = useMemo(() => {
    const trimmed = query.trim();
    const lower = trimmed.toLowerCase();
    if (!trimmed) return [];
    return places.map((place) => ({ place, score: matchScore(place, trimmed, lower) }))
      .filter((row) => row.score < 9)
      .sort((a, b) => a.score - b.score || a.place.km - b.place.km)
      .slice(0, 12)
      .map((row) => row.place);
  }, [query, places]);

  const listed = useMemo(() => {
    const rows =
      filter === "शहर"
        ? places.filter((place) => place.kind === "शहर")
        : filter === "कस्बे"
          ? places.filter((place) => place.kind === "कस्बा")
          : filter === "राजधानी"
            ? places.filter((place) => place.kind === "राजधानी")
            : filter === "तहसील"
              ? places.filter((place) => place.kind === "तहसील")
              : filter === "गाँव"
                ? places.filter((place) => place.kind === "गाँव")
                : filter === "धार्मिक"
                  ? places.filter((place) => place.kind === "धार्मिक")
                  : filter === "पर्यटन"
                    ? places.filter((place) => place.kind === "पर्यटन" || touristIds.has(place.id))
                    : places.filter((place) => place.kind !== "तहसील" && place.kind !== "गाँव");
    return rows.slice().sort((a, b) => a.km - b.km || a.name.localeCompare(b.name, "hi"));
  }, [filter, places, touristIds]);

  useEffect(() => {
    if (!listOpen || !measure) return;
    const origin = measure;
    const missing = listed
      .slice(0, limit)
      .filter((place) => place.id !== origin.id && listRoad[`${origin.id}>${place.id}`] == null)
      .slice(0, 8);
    if (!missing.length) return;
    let stop = false;
    getRoadKms({
      data: {
        fromLat: origin.lat,
        fromLng: origin.lng,
        fromName: origin.en ? placeQuery(origin) : "",
        points: missing.map((place) => ({ id: place.id, lat: place.lat, lng: place.lng })),
      },
    })
      .then((rows) => {
        if (stop) return;
        setListRoad((prev) => {
          const next = { ...prev };
          const got = new Set(rows.map((row) => row.id));
          for (const row of rows) next[`${origin.id}>${row.id}`] = row.km && row.km > 0 ? row.km : -1;
          for (const place of missing) {
            if (!got.has(place.id)) next[`${origin.id}>${place.id}`] = -1;
          }
          return next;
        });
      })
      .catch(() => {
        if (stop) return;
        setListRoad((prev) => {
          const next = { ...prev };
          for (const place of missing) next[`${origin.id}>${place.id}`] = prev[`${origin.id}>${place.id}`] ?? -1;
          return next;
        });
      });
    return () => {
      stop = true;
    };
  }, [listOpen, measure, listed, limit, listRoad]);

  function searchPlaces(text: string) {
    const trimmed = text.trim();
    const lower = trimmed.toLowerCase();
    if (!trimmed) return [];
    return places
      .map((place) => ({ place, score: matchScore(place, trimmed, lower) }))
      .filter((row) => row.score < 9)
      .sort((a, b) => a.score - b.score || a.place.tier - b.place.tier || a.place.km - b.place.km)
      .slice(0, 8)
      .map((row) => row.place);
  }

  function choose(place: Place) {
    setQuery("");
    setListOpen(false);
    setSelectedId(place.id);
    setSheetOpen(true);
    mapApi.current?.select(place.id, null);
    if (place.km === 0) mapApi.current?.fly(place.lat, place.lng);
  }
  chooseRef.current = choose;

  function setHome(place: Place) {
    const origin = { id: place.id, lat: place.lat, lng: place.lng, name: place.name };
    homeRef.current = origin;
    homeIdRef.current = place.id;
    setHomeId(place.id);
    setHereOn(false);
    setHereMsg("");
    try {
      localStorage.setItem(HOME_KEY, place.id);
    } catch {
      /* private mode */
    }
    const base = rawRef.current.length ? rawRef.current : placesRef.current;
    const next = withOriginKm(base, origin);
    rawRef.current = base;
    placesRef.current = next;
    setPlaces(next);
    setHomeOpen(false);
    setHomeQuery("");
    setSelectedId(place.id);
    setSheetOpen(true);
    setListOpen(false);
    setRoad("idle");
    roadPathRef.current = null;
    mapApi.current?.select(place.id, null);
    mapApi.current?.fly(place.lat, place.lng);
    syncRef.current?.();
  }

  function useJaipur() {
    setSelectedId(null);
    setSheetOpen(false);
    setRoad("idle");
    roadPathRef.current = null;
    mapApi.current?.select(null, null);
  }

  function useHere() {
    if (hereOn) {
      setHereOn(false);
      setHereMsg("");
      return;
    }
    if (!navigator.geolocation) {
      setHereMsg("इस फ़ोन पर जगह नहीं मिल रही");
      return;
    }
    setHereBusy(true);
    setHereMsg("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setHere(point);
        setHereOn(true);
        setHereBusy(false);
        mapApi.current?.fly(point.lat, point.lng);
      },
      () => {
        setHereBusy(false);
        setHereMsg("जगह की अनुमति दें, फिर फिर से दबाएँ");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  }

  useEffect(() => {
    const base = rawRef.current;
    if (!base.length) return;
    const saved =
      base.find((place) => place.id === homeId) ?? base.find((place) => place.id === DEFAULT_HOME) ?? null;
    const origin =
      hereOn && here
        ? { id: "here", lat: here.lat, lng: here.lng, name: "यहाँ" }
        : saved
          ? { id: saved.id, lat: saved.lat, lng: saved.lng, name: saved.name }
          : null;
    if (!origin) return;
    homeRef.current = origin;
    const next = withOriginKm(base, origin);
    placesRef.current = next;
    setPlaces(next);
    mapApi.current?.pinHere(hereOn && here ? here : null);
  }, [hereOn, here, homeId, ready]);

  function closeSheet() {
    setSheetOpen(false);
    const path = roadPathRef.current;
    if (path && path.length > 2) mapApi.current?.showRoute(path, false);
  }

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let map: import("leaflet").Map | null = null;

    void (async () => {
      try {
        if (!leafletPromise) return;
        const [mod, outlineMod] = await Promise.all([leafletPromise, outlinePromise]);
        const leafletNs = mod as typeof import("leaflet") & {
          default?: typeof import("leaflet");
        };
        const L = leafletNs.default?.map ? leafletNs.default : leafletNs;
        if (cancelled || !hostRef.current) return;
        const outline = outlineMod.default;

        const coarse = window.matchMedia("(pointer: coarse)").matches;
        map = L.map(hostRef.current, {
          zoomControl: false,
          zoomSnap: 0,
          zoomDelta: 0.5,
          minZoom: 4,
          maxZoom: 16,
          zoomAnimation: !coarse,
          fadeAnimation: !coarse,
          markerZoomAnimation: false,
          maxBounds: [
            [4, 64],
            [39, 100],
          ],
          maxBoundsViscosity: 0.85,
          attributionControl: true,
          renderer: L.svg({ padding: 1 }),
        });
        map.attributionControl.setPrefix(
          'Developed by - मनोज लालवानी | <a href="https://leafletjs.com" title="A JavaScript library for interactive maps">Leaflet</a>',
        );
        const frameIndia = (animate: boolean) => {
          if (!map) return;
          map.fitBounds(INDIA_BOUNDS, {
            paddingTopLeft: [8, 78],
            paddingBottomRight: [8, 16],
            animate,
          });
          const nudge = () => map?.setZoom(map.getZoom() + 0.45, { animate: false });
          if (animate) map.once("moveend", nudge);
          else nudge();
        };
        frameIndia(false);
        mapRef.current = map;
        const indiaZoom = map.getZoom();
        const routePane = map.createPane("route");
        routePane.style.zIndex = "450";
        routePane.style.pointerEvents = "none";
        const routeRenderer = L.svg({ pane: "route", padding: 0.5 });
        const routeDraw = routeRenderer as unknown as {
          _reset: () => void;
          _onZoom: () => void;
          _onAnimZoom: () => void;
        };
        routeDraw._onZoom = function () {
          this._reset();
        };
        routeDraw._onAnimZoom = function () {
          this._reset();
        };

        const tiles = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}",
          {
            maxZoom: 16,
            attribution: "&copy; Esri · सीमाएँ geoBoundaries",
          },
        ).addTo(map);
        const streetPane = map.createPane("streets");
        streetPane.style.zIndex = "250";
        streetPane.style.pointerEvents = "none";
        const street = L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
          { pane: "streets", maxZoom: 16, maxNativeZoom: 19 },
        );
        let streetsOn = false;
        const tilePane = map.getPane("tilePane");
        if (tilePane) tilePane.style.opacity = "0";

        const shape = L.geoJSON(outline as GeoJSON.FeatureCollection, {
          interactive: false,
          style: (feature) => ({
            color: "#6d5648",
            weight: 1,
            opacity: 0.55,
            lineJoin: "round",
            lineCap: "round",
            fillColor: stateFill(String(feature?.properties?.name ?? "")),
            fillOpacity: 0.78,
          }),
        }).addTo(map);
        const stateLabels = L.layerGroup().addTo(map);
        const statePane = map.createPane("stateNames");
        statePane.style.zIndex = "410";
        statePane.style.pointerEvents = "none";
        const stateAnchors: { hindi: string; at: [number, number] }[] = [];
        for (const feature of (outline as GeoJSON.FeatureCollection).features) {
          const hindi = STATE_HI[String(feature.properties?.name ?? "")];
          const at = featurePoint(feature);
          if (hindi && at) stateAnchors.push({ hindi, at });
        }
        const paintStateNames = () => {
          stateLabels.clearLayers();
          if (!map) return;
          const zoom = map.getZoom();
          const view = map.getBounds();
          const size = zoom >= 8 ? "is-close" : zoom >= 6.2 ? "is-near" : "";
          for (const row of stateAnchors) {
            if (!view.contains(row.at)) continue;
            const icon = L.divIcon({
              className: "place-pin",
              html: `<span class="state-label ${size}">${row.hindi}</span>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            });
            L.marker(row.at, {
              icon,
              interactive: false,
              keyboard: false,
              pane: "stateNames",
            }).addTo(stateLabels);
          }
        };
        paintStateNames();
        map.on("zoomend", paintStateNames);
        map.on("moveend", paintStateNames);
        const stateCoversScreen = () => {
          if (!map) return false;
          const view = map.getBounds();
          const area = (view.getNorth() - view.getSouth()) * (view.getEast() - view.getWest());
          if (area <= 0) return false;
          let best = 0;
          for (const feature of (outline as GeoJSON.FeatureCollection).features) {
            const box = featureBox(feature);
            if (!box) continue;
            const south = Math.max(box[0], view.getSouth());
            const west = Math.max(box[1], view.getWest());
            const north = Math.min(box[2], view.getNorth());
            const east = Math.min(box[3], view.getEast());
            if (south >= north || west >= east) continue;
            const cover = ((north - south) * (east - west)) / area;
            if (cover > best) best = cover;
          }
          return best >= 0.8;
        };
        let detailZoom: number | null = null;
        const namesOpen = () => {
          if (!map) return false;
          const zoom = map.getZoom();
          if (stateCoversScreen()) {
            if (detailZoom == null || zoom < detailZoom) detailZoom = zoom;
            return true;
          }
          if (detailZoom != null && zoom < detailZoom - 0.35) detailZoom = null;
          return detailZoom != null && zoom >= detailZoom - 0.2;
        };
        let districtNamePoints: { name: string; en: string; at: [number, number] }[] = [];
        let districtTownIds = new Set<string>();
        let districtRows: { name: string; at: [number, number]; place: Place | null }[] = [];
        const linkDistricts = () => {
          const byName = new Map<string, Place[]>();
          for (const place of placesRef.current) {
            if (place.id.startsWith("d:")) continue;
            const key = foldHi(place.name);
            const list = byName.get(key);
            if (list) list.push(place);
            else byName.set(key, [place]);
          }
          const nearestState = (lat: number, lng: number) => {
            let state = "";
            let bestD = 4;
            for (const item of placesRef.current) {
              if (item.id.startsWith("d:")) continue;
              const d = Math.hypot(item.lat - lat, item.lng - lng);
              if (d < bestD) {
                state = item.state;
                bestD = d;
              }
            }
            return state;
          };
          const towns = new Set<string>();
          const extras: Place[] = [];
          const have = new Map(placesRef.current.map((place) => [place.id, place]));
          districtRows = districtNamePoints.map((row) => {
            const list = byName.get(foldHi(row.name)) ?? [];
            let place: Place | null = null;
            let bestD = 1.15;
            for (const item of list) {
              const d = Math.hypot(item.lat - row.at[0], item.lng - row.at[1]);
              if (d < bestD) {
                place = item;
                bestD = d;
              }
            }
            if (!place) {
              const id = `d:${foldHi(row.name)}:${row.at[0].toFixed(1)}:${row.at[1].toFixed(1)}`;
              place =
                have.get(id) ??
                ({
                  id,
                  name: row.name,
                  en: row.en,
                  lat: row.at[0],
                  lng: row.at[1],
                  km: Math.max(
                    1,
                    Math.round(
                      haversineKm(
                        homeRef.current?.lat ?? JAIPUR.lat,
                        homeRef.current?.lng ?? JAIPUR.lng,
                        row.at[0],
                        row.at[1],
                      ),
                    ),
                  ),
                  pop: 0,
                  tier: 3,
                  kind: "शहर",
                  state: nearestState(row.at[0], row.at[1]),
                } satisfies Place);
              if (!have.has(id)) {
                extras.push(place);
                have.set(id, place);
              }
            }
            towns.add(place.id);
            return { name: row.name, at: row.at, place };
          });
          districtTownIds = towns;
          if (extras.length) {
            const base = rawRef.current.length ? rawRef.current : placesRef.current;
            rawRef.current = base.concat(extras);
            const origin = homeRef.current;
            const next = origin ? withOriginKm(rawRef.current, origin) : rawRef.current;
            placesRef.current = next;
            setPlaces(next);
          }
        };
        const paintDistricts = (districts: GeoJSON.FeatureCollection) => {
          if (!map || cancelled) return;
          const renderer = L.canvas({ padding: 1 });
          const districtLines = L.layerGroup();
          L.geoJSON(districts, {
            renderer,
            interactive: false,
            style: {
              color: "#f4efe4",
              weight: 4,
              opacity: 1,
              fill: false,
            },
          } as import("leaflet").GeoJSONOptions).addTo(districtLines);
          L.geoJSON(districts, {
            renderer,
            interactive: false,
            style: {
              color: "#146b2e",
              weight: 1.6,
              opacity: 1,
              fill: false,
            },
          } as import("leaflet").GeoJSONOptions).addTo(districtLines);

          const namePane = map.createPane("districtNames");
          namePane.style.zIndex = "640";
          namePane.style.pointerEvents = "none";
          const districtLabels = L.layerGroup().addTo(map);
          const hindi = districtHi as Record<string, string>;
          const districtPoints: { name: string; en: string; at: [number, number] }[] = [];
          const seenNear = new Set<string>();
          for (const feature of districts.features) {
            const english = String(feature.properties?.name ?? "");
            const label = hindi[english];
            const at = featurePoint(feature);
            if (!label || !at) continue;
            const key = `${foldHi(label)}:${at[0].toFixed(0)}:${at[1].toFixed(0)}`;
            if (seenNear.has(key)) continue;
            seenNear.add(key);
            districtPoints.push({ name: label, en: english, at });
          }
          districtNamePoints = districtPoints;
          districtRows = districtPoints.map((row) => ({ name: row.name, at: row.at, place: null }));
          const paintDistrictNames = () => {
            districtLabels.clearLayers();
            if (!map) return;
            const show = namesOpen();
            if (show) {
              if (!map.hasLayer(districtLines)) districtLines.addTo(map);
            } else if (map.hasLayer(districtLines)) {
              map.removeLayer(districtLines);
            }
            if (!show) return;
            const bounds = map.getBounds().pad(0.2);
            const zoom = map.getZoom();
            const size = zoom >= 9.2 ? "is-lg" : zoom >= 7.4 ? "is-md" : "";
            for (const row of districtRows) {
              if (!bounds.contains(row.at) && !(row.place && bounds.contains([row.place.lat, row.place.lng]))) {
                continue;
              }
              const at = row.place ? ([row.place.lat, row.place.lng] as [number, number]) : row.at;
              L.circleMarker(at, {
                radius: 4.5,
                color: "#fffaf3",
                weight: 1.5,
                fillColor: "#146b2e",
                fillOpacity: 1,
                interactive: false,
              }).addTo(districtLabels);
              const hit = row.place;
              const icon = L.divIcon({
                className: hit ? "place-pin district-hit" : "place-pin",
                html: hit
                  ? `<button type="button" class="district-label is-tap ${size}">${escapeHtml(row.name)}</button>`
                  : `<span class="district-label ${size}">${escapeHtml(row.name)}</span>`,
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              });
              const marker = L.marker(at, {
                icon,
                interactive: Boolean(hit),
                keyboard: false,
                pane: "districtNames",
                zIndexOffset: 500,
              });
              marker.addTo(districtLabels);
              if (hit) {
                const open = () => chooseRef.current(hit);
                marker.on("click", open);
                const button = marker.getElement()?.querySelector("button");
                if (button) {
                  L.DomEvent.disableClickPropagation(button);
                  L.DomEvent.on(button, "click", (event: Event) => {
                    L.DomEvent.stop(event);
                    open();
                  });
                }
              }
            }
          };
          districtPaintRef.current = () => {
            linkDistricts();
            paintDistrictNames();
            syncRef.current?.();
          };
          map.on("zoomend", paintDistrictNames);
          map.on("moveend", paintDistrictNames);
          if (placesRef.current.length) linkDistricts();
          paintDistrictNames();
          syncRef.current?.();
        };
        const paintBase = () => {
          if (!map) return;
          const zoom = map.getZoom();
          const show = zoom >= 10;
          if (show && !streetsOn) {
            street.addTo(map);
            streetsOn = true;
          } else if (!show && streetsOn) {
            map.removeLayer(street);
            streetsOn = false;
          }
          const fillOpacity = zoom >= 11 ? 0.04 : zoom >= 10 ? 0.14 : zoom >= 9 ? 0.4 : 0.74;
          shape.eachLayer((layer) => {
            (layer as import("leaflet").Path).setStyle({
              fillOpacity,
              opacity: zoom >= 13 ? 0.28 : 0.55,
            });
          });
        };
        tiles.once("load", () => {
          if (tilePane) tilePane.style.opacity = "1";
          paintBase();
        });
        map.on("zoomend", paintBase);

        const dots = L.layerGroup().addTo(map);
        const lineLayer = L.layerGroup().addTo(map);
        const labels = L.layerGroup().addTo(map);
        const markers = new Map<string, import("leaflet").CircleMarker>();
        const selectedRef = { id: null as string | null };
        const fromRef = { id: null as string | null };
        const marked = (id: string) => id === selectedRef.id || id === fromRef.id;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        const styleFor = (place: Place) => {
          const on = marked(place.id);
          const jaipur = place.km === 0;
          const capital = isCapital(place);
          return {
            radius: on || jaipur ? 8 : capital || place.tier === 1 ? 7 : 6,
            color: on || jaipur ? "#9a3412" : "#fffaf3",
            weight: 1.5,
            fillColor:
              on || jaipur
                ? "#c2410c"
                : place.kind === "धार्मिक"
                  ? "#e07a14"
                  : place.kind === "पर्यटन"
                    ? "#155e75"
                    : place.note?.startsWith("बाज़ार")
                      ? "#9a3412"
                    : capital
                    ? "#1e4b8f"
                    : place.tier === 1
                      ? "#9a3412"
                      : place.tier >= 4
                        ? "#6b5e52"
                        : "#1e1a16",
            fillOpacity: place.tier >= 3 && !on ? 0.72 : 0.95,
          };
        };

        const syncLine = () => {
          lineLayer.clearLayers();
          const path = roadPathRef.current;
          if (!path || path.length < 2) return;
          L.polyline(path, {
            pane: "route",
            renderer: routeRenderer,
            color: "#fffaf3",
            weight: 7,
            opacity: 0.95,
            interactive: false,
          }).addTo(lineLayer);
          L.polyline(path, {
            pane: "route",
            renderer: routeRenderer,
            color: "#c2410c",
            weight: 4,
            opacity: 0.95,
            interactive: false,
          }).addTo(lineLayer);
        };

        const sync = () => {
          if (!map) return;
          const zoom = map.getZoom();
          const close = namesOpen();
          const depth = zoom - indiaZoom;
          const cityTier =
            depth < 0.7 ? 0 : depth < 1.15 ? 1 : depth < 2.05 ? 2 : depth < 3 ? 3 : depth < 4.1 ? 4 : 5;
          const absoluteTier = zoom < 5.7 ? 1 : zoom < 7.3 ? 2 : zoom < 8.8 ? 3 : zoom < 10.2 ? 4 : 5;
          const shownTier = close ? Math.max(cityTier, absoluteTier) : cityTier;
          const showSacred = sacredModeRef.current || close;
          const sacredTier = sacredModeRef.current
            ? zoom < indiaZoom + 1.4
              ? 1
              : 2
            : zoom < 8.8
              ? 1
              : shownTier;
          const mainCity = (place: Place) =>
            isCapital(place) || place.kind === "राजधानी" || (place.kind === "शहर" && place.tier <= 2);
          const bounds = map.getBounds().pad(0.3);
          const labeledIds = new Set<string>();
          const ensureDot = (place: Place) => {
            labeledIds.add(place.id);
            let marker = markers.get(place.id);
            if (!marker) {
              marker = L.circleMarker([place.lat, place.lng], styleFor(place));
              marker.on("click", () => chooseRef.current(place));
              marker.addTo(dots);
              markers.set(place.id, marker);
            } else {
              marker.setStyle(styleFor(place));
            }
          };

          labels.clearLayers();
          const size = map.getSize();
          const ranked = placesRef.current.filter((place) => {
            if (marked(place.id)) return true;
            if (place.km === 0) return true;
            if (!bounds.contains([place.lat, place.lng])) return false;
            if (place.kind === "धार्मिक") {
              return showSacred && place.tier <= sacredTier;
            }
            if (sacredModeRef.current) return mainCity(place);
            if (!close && !isCapital(place) && place.tier > shownTier) return false;
            return place.tier <= shownTier || isCapital(place);
          }).sort((a, b) => {
            const pin = (place: Place) =>
              place.id && marked(place.id) ? 0 : place.km === 0 ? 1 : place.tier === 1 ? 2 : 3;
            return pin(a) - pin(b) || b.pop - a.pop;
          });
          const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
          const blocked = (box: { left: number; right: number; top: number; bottom: number }) =>
            boxes.some(
              (other) =>
                box.left < other.right + 3 &&
                box.right > other.left - 3 &&
                box.top < other.bottom + 3 &&
                box.bottom > other.top - 3,
            );
          const park = (x: number, y: number, text: string, wide: number) => {
            const width = Math.min(190, 14 + [...text].length * wide);
            const height = wide > 10 ? 26 : 28;
            boxes.push({
              left: x - width / 2,
              right: x + width / 2,
              top: y - height / 2,
              bottom: y + height / 2,
            });
          };
          for (const row of stateAnchors) {
            if (!map.getBounds().contains(row.at)) continue;
            const at = map.latLngToContainerPoint(row.at);
            park(at.x, at.y, row.hindi, zoom >= 8 ? 13 : zoom >= 6.2 ? 11 : 9);
          }
          if (close) {
            for (const row of districtNamePoints) {
              if (!bounds.contains(row.at)) continue;
              const at = map.latLngToContainerPoint(row.at);
              park(at.x, at.y, row.name, zoom >= 9.2 ? 11 : 8);
            }
          }
          let shown = 0;
          const named: { key: string; lat: number; lng: number }[] = [];
          const cities = ranked.filter((place) => place.kind !== "धार्मिक");
          const sacred = ranked.filter((place) => place.kind === "धार्मिक");
          const mixed: Place[] = [];
          const count = Math.max(cities.length, sacred.length);
          for (let index = 0; index < count; index += 1) {
            if (cities[index]) mixed.push(cities[index]);
            if (sacred[index]) mixed.push(sacred[index]);
          }
          for (const place of mixed) {
            const point = map.latLngToContainerPoint([place.lat, place.lng]);
            if (point.x < -20 || point.y < -20 || point.x > size.x + 20 || point.y > size.y + 20) {
              continue;
            }
            if (!marked(place.id) && close && districtTownIds.has(place.id)) continue;
            const capital = isCapital(place);
            const forced = marked(place.id) || (place.km === 0) || capital;
            const nameKey = foldHi(place.name);
            if (
              !marked(place.id) &&
              named.some(
                (item) =>
                  item.key === nameKey &&
                  Math.abs(item.lat - place.lat) < 1.1 &&
                  Math.abs(item.lng - place.lng) < 1.1,
              )
            ) {
              continue;
            }
            named.push({ key: nameKey, lat: place.lat, lng: place.lng });
            const width = Math.min(180, 16 + [...place.name].length * 8.6);
            const height = 28;
            const sacredLabel = sacredModeRef.current && place.kind === "धार्मिक";
            const above = { cls: "", top: point.y - height - 8 };
            const below = { cls: "is-below", top: point.y + 12 };
            const lower = { cls: "is-below is-lower", top: point.y + height + 18 };
            const slots = sacredLabel ? [below, above, lower] : [above, below, lower];
            let slot = slots.find((item) => {
              const box = {
                left: point.x - width / 2,
                right: point.x + width / 2,
                top: item.top,
                bottom: item.top + height,
              };
              return (
                box.top > 8 &&
                box.bottom < size.y - 8 &&
                box.left > -40 &&
                box.right < size.x + 40 &&
                !blocked(box)
              );
            });
            if (!slot && !forced && !sacredLabel) continue;
            slot = slot ?? (blocked({
              left: point.x - width / 2,
              right: point.x + width / 2,
              top: point.y - height - 8,
              bottom: point.y - 8,
            })
              ? slots[1]
              : slots[0]);
            boxes.push({
              left: point.x - width / 2,
              right: point.x + width / 2,
              top: slot.top,
              bottom: slot.top + height,
            });
            shown += 1;
            const labelCap = close ? 36 + Math.round(Math.max(0, zoom - 7) * 8) : 24;
            if (!forced && !(sacredModeRef.current && place.kind === "धार्मिक") && shown > labelCap) continue;
            ensureDot(place);
            const cls = [
              "place-label",
              place.kind === "धार्मिक"
                ? "is-sacred"
                : place.kind === "पर्यटन"
                  ? "is-tourist"
                  : place.note?.startsWith("बाज़ार")
                    ? "is-bazaar"
                  : capital
                  ? "is-capital"
                  : place.kind === "शहर" || place.kind === "राजधानी"
                    ? "is-shehar"
                    : "",
              marked(place.id) ? "is-on" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const icon = L.divIcon({
              className: "place-pin",
              html: `<button type="button" class="${cls}${slot.cls ? ` ${slot.cls}` : ""}">${escapeHtml(place.name)}</button>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0],
            });
            const label = L.marker([place.lat, place.lng], {
              icon,
              keyboard: false,
              zIndexOffset: marked(place.id) ? 800 : place.tier === 1 ? 400 : 100,
            });
            label.on("click", () => chooseRef.current(place));
            label.addTo(labels);
          }
          for (const [id, marker] of markers) {
            if (!labeledIds.has(id)) {
              dots.removeLayer(marker);
              markers.delete(id);
            }
          }
          syncLine();
        };

        map.on("moveend", sync);
        map.on("zoomend", sync);
        map.on("zoomend", () => {
          if (!map) return;
          setHintOn(Math.abs(map.getZoom() - indiaZoom) < 0.35);
        });
        syncRef.current = sync;
        if (!cancelled) setReady(true);
        sync();
        void import("@/data/district-outline.json").then((districtMod) => {
          paintDistricts(districtMod.default as GeoJSON.FeatureCollection);
        });

        const hereLayer = L.layerGroup().addTo(map);
        mapApi.current = {
          fly(lat, lng) {
            if (!map) return;
            const zoom = Math.max(map.getZoom(), 8);
            if (reduce) map.setView([lat, lng], zoom);
            else map.flyTo([lat, lng], zoom, { duration: 0.45 });
          },
          india() {
            frameIndia(!reduce);
          },
          select(id, from) {
            selectedRef.id = id;
            fromRef.id = from ?? null;
            sync();
          },
          pinHere(point) {
            hereLayer.clearLayers();
            if (!point) return;
            L.circleMarker([point.lat, point.lng], {
              radius: 8,
              color: "#ffffff",
              weight: 3,
              fillColor: "#1d4ed8",
              fillOpacity: 1,
            }).addTo(hereLayer);
            L.circleMarker([point.lat, point.lng], {
              radius: 16,
              color: "#1d4ed8",
              weight: 1,
              fillColor: "#1d4ed8",
              fillOpacity: 0.18,
              interactive: false,
            }).addTo(hereLayer);
          },
          showRoute() {},
        };
      } catch (error) {
        console.error(error);
        if (!cancelled) setFailed(true);
      }
    })();

    return () => {
      cancelled = true;
      mapApi.current = null;
      syncRef.current = null;
      districtPaintRef.current = null;
      map?.remove();
      map = null;
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!hintOn || !ready) return;
    const place = () => {
      const map = mapRef.current;
      const el = hintRef.current;
      if (!map || !el) return;
      const header = document.querySelector("header");
      const headerBottom = header?.getBoundingClientRect().bottom ?? 0;
      const north = map.latLngToContainerPoint([INDIA_BOUNDS[1][0], 82.7]);
      const landTop = Math.max(north.y, 56);
      const mid = (headerBottom + landTop) / 2;
      el.style.top = `${Math.round(mid - el.offsetHeight / 2)}px`;
    };
    place();
    const map = mapRef.current;
    if (!map) return;
    map.on("moveend", place);
    map.on("zoomend", place);
    window.addEventListener("resize", place);
    return () => {
      map.off("moveend", place);
      map.off("zoomend", place);
      window.removeEventListener("resize", place);
    };
  }, [hintOn, ready]);

  return (
    <>
      <div ref={hostRef} className="absolute inset-0 z-0" />
      {!ready && !failed ? (
        <div className="pointer-events-none absolute inset-0 z-0 bg-paper">
          <svg
            viewBox={INDIA_SKETCH_BOX}
            className="h-full w-full"
            role="img"
            aria-label="भारत का नक्शा"
          >
            <path d={INDIA_SKETCH} fill="#f3eee4" stroke="#7a1230" strokeWidth="3.2" />
          </svg>
        </div>
      ) : null}
      {hintOn && !failed ? (
        <p ref={hintRef} className="zoom-hint">
          <span>दूरी, लगने वाला समय और रास्ते में आने वाली जगहों का नाम जानें।</span>
          <span>नक्शे पर ज़ूम करते जाएं और जगह के नाम पर टैप करें</span>
        </p>
      ) : null}

      <header className="fixed inset-x-0 top-0 z-30 px-2.5 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="mx-auto max-w-lg rounded-[1.35rem] border border-white/80 bg-white/94 p-1.5 shadow-[0_10px_28px_rgb(30_26_22/0.12)] backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          <div className="w-[4.15rem] shrink-0 pl-0.5">
            <p className="inline-block rounded-lg bg-[#146b2e] px-2 py-1 font-display text-[17px] font-bold leading-none text-white">
              मंज़िल
            </p>
            <p className="mt-1 text-center text-[9px] font-semibold leading-tight tracking-wide text-[#5e564e]">दूरी और रास्ता</p>
          </div>
          <button
            type="button"
            onClick={useJaipur}
            className="inline-flex h-10 w-[4.5rem] shrink-0 flex-col items-center justify-center rounded-2xl bg-[#c2410c] px-1.5 leading-none text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]"
          >
            <span className="max-w-full truncate text-[13px] font-semibold">{hereOn ? "यहाँ" : home?.name ?? "जयपुर"}</span>
            <span className="mt-0.5 text-[10px] font-medium text-white/90">से दूरी</span>
          </button>
          <div className="relative min-w-0 flex-1">
            <label className="relative block">
              <span className="sr-only">शहर या कस्बा खोजें</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setListOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && results[0]) choose(results[0]);
                  if (event.key === "Escape") setQuery("");
                }}
                placeholder="शहर, कस्बा या मंदिर खोजें"
                autoComplete="off"
                enterKeyHint="search"
                className={
                  "h-10 w-full rounded-2xl border border-transparent bg-[#f4efe6] pl-8 text-base text-ink outline-none placeholder:text-[13px] placeholder:text-muted focus-visible:border-[#c2410c] " +
                  (query ? "pr-9" : "pr-2")
                }
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted"
                  aria-label="खोज मिटाएँ"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </label>
            {results.length > 0 ? (
              <ul className="absolute inset-x-0 top-12 z-40 max-h-[50dvh] overflow-auto rounded-2xl border border-[#eadfce] bg-white py-1 shadow-lg">
                {results.map((place) => (
                  <li key={place.id}>
                    <button
                      type="button"
                      onClick={() => choose(place)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-paper"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{place.name}</span>
                        <span className="block truncate text-xs text-muted">
                          {place.state} · {place.kind}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-jaipur">
                        {formatKm(place.km)} किमी
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : query.trim() && places.length === 0 ? (
              <p className="absolute inset-x-0 top-12 z-40 rounded-2xl border border-[#eadfce] bg-white px-3 py-3 text-sm text-muted shadow-lg">
                शहर खुल रहे हैं
              </p>
            ) : query.trim() ? (
              <p className="absolute inset-x-0 top-12 z-40 rounded-2xl border border-[#eadfce] bg-white px-3 py-3 text-sm text-muted shadow-lg">
                यह नाम नहीं मिला। हिंदी या अंग्रेज़ी में फिर खोजें।
              </p>
            ) : null}
          </div>
        </div>
        <div className="mt-1.5 flex items-stretch gap-1 overflow-x-auto px-0.5 pb-0.5">
          <button
            type="button"
            onClick={() => {
              setHomeOpen((open) => !open);
              setHomeQuery("");
              setListOpen(false);
              setSheetOpen(false);
            }}
            className={
              "inline-flex h-9 max-w-[9.5rem] shrink-0 items-center truncate rounded-full px-3 text-[13px] font-semibold " +
              (homeOpen ? "bg-[#146b2e] text-white" : "bg-[#f4efe6] text-ink")
            }
          >
            डिफ़ॉल्ट: {home?.name ?? "जयपुर"}
          </button>
          <button
            type="button"
            onClick={useHere}
            className={
              "inline-flex h-9 shrink-0 items-center rounded-full px-3 text-[13px] font-semibold " +
              (hereOn ? "bg-[#1d4ed8] text-white" : "bg-[#f4efe6] text-ink")
            }
          >
            {hereBusy ? "ढूँढ रहे…" : hereOn ? "यहाँ से चालू" : "मेरी जगह"}
          </button>
          <button
            type="button"
            onClick={() => {
              setListOpen((open) => !open);
              setSheetOpen(false);
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#f4efe6] px-3 text-[13px] font-semibold text-ink"
          >
            <List className="size-3.5" aria-hidden="true" />
            सूची
          </button>
          <button
            type="button"
            onClick={() => mapApi.current?.india()}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#f4efe6] px-3 text-[13px] font-semibold text-ink"
          >
            <MapIcon className="size-3.5" aria-hidden="true" />
            भारत
          </button>
          <button
            type="button"
            aria-pressed={sacredMode}
            onClick={() => {
              setSacredMode((on) => !on);
              setListOpen(false);
              setSheetOpen(false);
            }}
            className={
              "inline-flex h-9 shrink-0 flex-col items-center justify-center rounded-full px-3 text-[12px] font-semibold leading-none " +
              (sacredMode ? "bg-[#e07a14] text-[#1a1008]" : "bg-[#f4efe6] text-ink")
            }
          >
            <span>धार्मिक</span>
            <span className="mt-0.5">स्थल</span>
          </button>
        </div>
        {hereMsg ? <p className="px-2 pt-1 text-xs font-medium text-[#9a3412]">{hereMsg}</p> : null}
        </div>
        {homeOpen ? (
          <div className="relative mx-auto mt-2 max-w-lg">
            <input
              value={homeQuery}
              onChange={(event) => setHomeQuery(event.target.value)}
              onKeyDown={(event) => {
                const hits = searchPlaces(homeQuery);
                if (event.key === "Enter" && hits[0]) setHome(hits[0]);
                if (event.key === "Escape") setHomeOpen(false);
              }}
              placeholder="डिफ़ॉल्ट जगह लिखें"
              autoComplete="off"
              enterKeyHint="search"
              className="h-11 w-full rounded-full border border-line bg-white px-4 text-base text-ink shadow-sm outline-none placeholder:text-muted focus-visible:border-[#146b2e]"
            />
            {homeQuery.trim() ? (
              <ul className="absolute inset-x-0 top-12 z-40 max-h-64 overflow-auto rounded-2xl border border-line bg-white py-1 shadow-lg">
                {searchPlaces(homeQuery).length > 0 ? (
                  searchPlaces(homeQuery).map((place) => (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => setHome(place)}
                        className="flex min-h-11 w-full flex-col justify-center px-3 py-1.5 text-left hover:bg-paper"
                      >
                        <span className="truncate font-medium">{place.name}</span>
                        <span className="truncate text-xs text-muted">
                          {place.state} · {place.kind}
                        </span>
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-sm text-muted">यह नाम नहीं मिला</li>
                )}
              </ul>
            ) : (
              <p className="mt-1 px-2 text-xs text-muted">
                जो जगह चुनेंगे, हर टैप की दूरी उसी से नापी जाएगी। अभी {home?.name ?? "जयपुर"} है।
              </p>
            )}
          </div>
        ) : null}
      </header>

      {failed ? (
        <p className="absolute top-1/2 left-1/2 z-10 w-64 -translate-x-1/2 -translate-y-1/2 text-center text-sm text-ink">
          नक्शा नहीं खुल पाया। सूची से शहर चुनें।
        </p>
      ) : null}

      {sheetOpen && selected && !listOpen ? (
        <section className="sheet-in absolute inset-x-0 bottom-0 z-30 flex max-h-[78dvh] flex-col overflow-hidden px-2.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
          <div className="mx-auto flex max-h-full min-h-0 w-full max-w-md flex-col overflow-hidden rounded-[1.6rem] border border-[#eadfce] bg-[#fffaf6] shadow-[0_-16px_40px_rgb(30_26_22/0.16)]">
            <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-[#e6d9c6]" />
            <div className="shrink-0 px-4 pt-2">
              <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-[1.85rem] leading-none tracking-tight text-ink">{selected.name}</h2>
                <p className="mt-1.5 text-sm text-muted">
                  {measure && selected.id !== measure.id ? `${measure.name} से · ` : ""}
                  {selected.state} · {selected.kind}
                  <span> · {selected.en}</span>
                </p>
                {selected.note ? <p className="mt-1 text-sm font-medium text-jaipur">{selected.note}</p> : null}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {selected.km !== 0 ? (
                    <button
                      type="button"
                      onClick={() => setHome(selected)}
                      className="text-sm font-semibold text-[#146b2e]"
                    >
                      इसे डिफ़ॉल्ट जगह बनाएँ
                    </button>
                  ) : null}
                  <a
                    href={googleMapsHref(measure, selected)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-[#1d4ed8]"
                  >
                    गूगल मैप में खोलें
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={closeSheet}
                className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line text-ink"
                aria-label="बंद करें"
              >
                <X className="size-5" />
              </button>
              </div>
            </div>

            {selected.km === 0 ? (
              <p className="mt-4 px-4 font-display text-2xl leading-snug text-ink">
                यह {selected.name} है। यहीं से हर जगह की दूरी नापी जा रही है।
              </p>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="shrink-0 px-4">
                {typeof active === "object" && active.routes.length > 1 ? (
                  <div className="mt-3 flex gap-1.5">
                    {active.routes.map((item, index) => (
                      <button
                        key={`${item.via}-${index}`}
                        type="button"
                        onClick={() => setRoutePick(index)}
                        className={
                          "min-w-0 flex-1 rounded-xl border px-2 py-1.5 text-left " +
                          (routePick === index
                            ? "border-jaipur bg-jaipur text-paper"
                            : "border-line bg-paper text-ink")
                        }
                      >
                        <span className="block text-sm font-semibold leading-tight">
                          {index === 0 ? "सुझाव" : `मार्ग ${index + 1}`}
                        </span>
                        <span
                          className={
                            "block truncate text-[11px] leading-tight " +
                            (routePick === index ? "text-paper" : "text-muted")
                          }
                        >
                          {formatKm(item.km)} किमी · {item.via.split(/\s+and\s+/i)[0]}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="min-w-0">
                    {active === "loading" || active === "idle" ? (
                      <p className="pt-1 text-sm leading-snug text-ink">नाप रहे हैं…</p>
                    ) : active === "none" ? (
                      <p className="pt-1 text-sm leading-snug text-ink">सड़क नहीं मिली</p>
                    ) : (
                      <>
                        <p className="font-display text-4xl font-bold leading-none text-jaipur">{formatKm(active.km)}</p>
                        <p className="mt-1 text-xs font-semibold leading-tight text-jaipur">
                          {active.gapKm ? "किमी · नज़दीकी सड़क" : "किमी · सड़क से"}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="min-w-0">
                    {typeof active === "object" ? (
                      <>
                        <p className="flex items-start gap-1 text-lg font-medium leading-none text-ink">
                          <Clock className="mt-0.5 size-4 shrink-0 text-jaipur" aria-hidden="true" />
                          <span>{formatDrive(active.seconds)}</span>
                        </p>
                        <p className="mt-1 text-[11px] leading-tight text-muted">अनुमानित समय</p>
                      </>
                    ) : (
                      <p className="pt-1 text-xs text-muted">समय आ रहा है</p>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-lg leading-none text-muted">{formatKm(straightKm)}</p>
                    <p className="mt-1 text-[11px] leading-tight text-muted">किमी · सीधी दूरी</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted">
                      <ArrowUp
                        className="size-3.5 text-jaipur"
                        aria-hidden="true"
                        style={{ transform: `rotate(${aim}deg)` }}
                      />
                      {DIRS[Math.round(((aim + 360) % 360) / 45) % 8]}
                    </p>
                  </div>
                </div>
                {typeof active === "object" && active.via ? (
                  <p className="mt-3 text-sm font-semibold leading-snug text-ink">{routeLine(active.via)}</p>
                ) : null}
                {typeof active === "object" && active.gapKm ? (
                  <p className="mt-3 text-sm leading-snug text-ink">
                    {active.near ? `${active.near} के पास सड़क खत्म। ` : "सड़क यहीं खत्म। "}
                    वहाँ से और {formatKm(active.gapKm)} किमी।
                  </p>
                ) : null}
                </div>
                {stops.length >= 2 ? (
                  <ol className="mt-3 min-h-0 flex-1 space-y-0 overflow-y-auto overscroll-contain px-4 pb-1">
                    {stops.map((row, index) => {
                      const place = row.place;
                      const endAt = stops[stops.length - 1]?.at || 1;
                      const share = typeof active === "object" ? row.at / endAt : null;
                      const alongKm =
                        share != null && typeof active === "object" ? Math.round(share * active.km) : null;
                      const alongSeconds =
                        share != null && typeof active === "object"
                          ? Math.round(share * active.seconds)
                          : null;
                      const km = index === 0 ? 0 : alongKm;
                      const seconds = index === 0 ? 0 : alongSeconds;
                      const next = stops[index + 1];
                      let hopKm: number | null = null;
                      let hopSeconds: number | null = null;
                      if (next && typeof active === "object") {
                        const nextShare = next.at / endAt;
                        const nextAlongKm = Math.round(nextShare * active.km);
                        const nextAlongSeconds = Math.round(nextShare * active.seconds);
                        const nextKm = index + 1 === stops.length - 1 ? active.km : nextAlongKm;
                        const nextSeconds = index + 1 === stops.length - 1 ? active.seconds : nextAlongSeconds;
                        if (km != null && nextKm != null) {
                          const delta = nextKm - km;
                          const alongHop = Math.max(0, nextAlongKm - (alongKm ?? 0));
                          const hop = delta >= 1 ? delta : alongHop;
                          hopKm = hop >= 1 ? hop : null;
                        }
                        if (seconds != null && nextSeconds != null) {
                          const delta = nextSeconds - seconds;
                          hopSeconds =
                            delta >= 30 ? delta : Math.max(0, nextAlongSeconds - (alongSeconds ?? 0));
                        }
                      }
                      const english = englishName(place);
                      const nextEnglish = next ? englishName(next.place) : "";
                      return (
                        <li key={place.id} className="flex gap-3">
                          <div className="flex w-4 shrink-0 flex-col items-center">
                            <span
                              className={
                                "mt-1.5 size-2.5 rounded-full " +
                                (index === 0 || index === stops.length - 1 ? "bg-jaipur" : "bg-ink")
                              }
                            />
                            {index < stops.length - 1 ? <span className="w-px flex-1 bg-line" /> : null}
                          </div>
                          <div className={index < stops.length - 1 ? "min-w-0 pb-3" : "min-w-0"}>
                            <p className="text-base font-semibold leading-tight text-ink">
                              {place.name}
                              {english && english.toLowerCase() !== place.name.toLowerCase() ? (
                                <span className="ml-1 font-medium text-[#6b645c]">{english}</span>
                              ) : null}
                              {km != null ? (
                                <>
                                  <span className="font-medium text-jaipur"> ({formatKm(km)} किमी)</span>
                                  {seconds != null && index > 0 ? (
                                    <span className="font-medium text-[#737373]"> {formatDrive(seconds)}</span>
                                  ) : null}
                                </>
                              ) : (
                                <span className="font-medium text-muted"> (…)</span>
                              )}
                            </p>
                            <p className="text-xs text-muted">
                              {index === 0 ? "शुरुआत" : index === stops.length - 1 ? "मंज़िल" : place.id.startsWith("gmark-") ? "रास्ते में" : place.kind}
                              {place.state ? ` · ${place.state}` : ""}
                            </p>
                            {next && hopKm != null ? (
                              <p className="mt-0.5 text-[13px] leading-snug text-[#737373]">
                                {hopKm != null
                                  ? `अगले स्थान ${next.place.name}${nextEnglish ? ` ${nextEnglish}` : ""} से दूरी ${formatKm(hopKm)} किमी${hopSeconds != null ? ` · लगभग ${formatDrive(hopSeconds)}` : ""}`
                                  : `अगले स्थान ${next.place.name} से दूरी …`}
                              </p>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : null}
              </div>
            )}
            <p className="mt-3 shrink-0 px-4 pb-4 text-xs leading-relaxed text-muted">
              {typeof active === "object"
                ? active.fallback
                  ? "सड़क की दूरी और समय रास्ते के नक्शे से हैं।"
                  : active.gapKm
                    ? "नज़दीकी सड़क तक की दूरी गूगल मैप से है। आखिरी हिस्सा सड़क नहीं है।"
                    : "सड़क की दूरी गूगल मैप से है। कोष्ठक में शुरुआत से दूरी है, अगली पंक्ति में अगले पड़ाव तक।"
                : "सीधी दूरी हवा के रास्ते की है। सड़क की दूरी अभी आ रही है।"}
            </p>
          </div>
        </section>
      ) : null}

      {listOpen ? (
        <section className="sheet-in absolute inset-x-0 bottom-0 z-30 flex max-h-[70%] flex-col rounded-t-[1.6rem] border border-[#eadfce] bg-[#fffaf6] shadow-[0_-16px_40px_rgb(30_26_22/0.16)]">
          <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2">
            <div>
              <h2 className="font-display text-2xl leading-none">नज़दीकी जगहें</h2>
              <p className="mt-1 text-xs text-muted">
                {filter === "पर्यटन" ? `${listed.length} स्थान · ` : ""}
                किलोमीटर सड़क मार्ग के हैं
              </p>
            </div>
            <button
              type="button"
              onClick={() => setListOpen(false)}
              className="flex size-11 items-center justify-center rounded-full border border-line"
              aria-label="सूची बंद करें"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pt-1 pb-3">
            {(["सभी", "धार्मिक", "पर्यटन", "राजधानी", "शहर", "कस्बे", "तहसील", "गाँव"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setFilter(item);
                  setLimit(40);
                  listRef.current?.scrollTo({ top: 0 });
                }}
                className={
                  "h-10 shrink-0 rounded-full px-3.5 text-sm font-semibold " +
                  (filter === item ? "bg-jaipur text-paper" : "bg-paper text-ink")
                }
              >
                {item === "कस्बे" ? "कस्बे" : item === "राजधानी" ? "राजधानियाँ" : item}
              </button>
            ))}
          </div>
          <div
            ref={listRef}
            className="min-h-0 flex-1 overflow-y-auto px-2 pb-4"
            onScroll={(event) => {
              const node = event.currentTarget;
              if (node.scrollTop + node.clientHeight > node.scrollHeight - 80) {
                setLimit((value) => Math.min(value + 40, listed.length));
              }
            }}
          >
            <ul>
              {listed.slice(0, limit).map((place) => (
                <li key={place.id}>
                  <button
                    type="button"
                    onClick={() => choose(place)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-paper"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{place.name}</span>
                      <span className="block truncate text-xs text-muted">
                        {place.state} · {place.kind}
                      </span>
                    </span>
                    <span
                      className={
                        "shrink-0 text-right text-sm font-semibold " +
                        (place.km === 0 || (measure != null && (listRoad[`${measure.id}>${place.id}`] ?? 0) > 0)
                          ? "text-jaipur"
                          : "text-muted")
                      }
                    >
                      {place.km === 0
                        ? "यहीं"
                        : (() => {
                            const road = measure ? listRoad[`${measure.id}>${place.id}`] : undefined;
                            if (road && road > 0) return `${formatKm(road)} किमी`;
                            if (road === -1) return `${formatKm(place.km)} सीधी`;
                            return "…";
                          })()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
