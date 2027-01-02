import { createServerFn } from "@tanstack/react-start";

export type RoadMark = { name: string; lat: number; lng: number };

export type GoogleRoad = {
  km: number;
  seconds: number;
  via: string;
  gapKm: number | null;
  near: string | null;
  path: [number, number][];
  along?: RoadMark[];
  routes: { km: number; seconds: number; via: string; path: [number, number][]; along?: RoadMark[] }[];
  shaped?: boolean;
  fallback?: boolean;
};

type Input = { lat: number; lng: number; fromLat?: number; fromLng?: number; fromName?: string; shape?: boolean };
type Drive = { km: number; seconds: number; via: string; path: [number, number][]; along: RoadMark[] };
type Snap = { lat: number; lng: number; gapKm: number };

const JAIPUR = { lat: 26.9124, lng: 75.7873 };
const cache = new Map<string, GoogleRoad | null>();
const kmCache = new Map<string, number>();

function kmKey(fromLat: number, fromLng: number, lat: number, lng: number) {
  return `${fromLat.toFixed(3)},${fromLng.toFixed(3)}>${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function locationMessage(query: string, lat?: number, lng?: number) {
  const tokens = [`1s${query}`];
  if (lat !== undefined && lng !== undefined) {
    tokens.push("3m2", `3d${lat}`, `4d${lng}`);
  }
  tokens.push("6e0");
  return `1m${tokens.length}!${tokens.join("!")}`;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const p = Math.PI / 180;
  const x = (lat2 - lat1) * p;
  const y = (lng2 - lng1) * p;
  const h =
    Math.sin(x / 2) ** 2 +
    Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.sin(y / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

function routePath(
  text: string,
  fromLat: number,
  fromLng: number,
  lat: number,
  lng: number,
): [number, number][] {
  const pts: [number, number][] = [[fromLat, fromLng]];
  const mark = /maneuver\\u003d'[A-Z_]+'/g;
  let match: RegExpExecArray | null;
  while ((match = mark.exec(text))) {
    const window = text.slice(match.index, match.index + 4000);
    const coords = [...window.matchAll(/\[null,null,(-?\d{1,2}\.\d+),(-?\d{2,3}\.\d+)\]/g)];
    for (const hit of coords) {
      const point: [number, number] = [Number(hit[1]), Number(hit[2])];
      if (point[0] < 6 || point[0] > 38 || point[1] < 68 || point[1] > 98) continue;
      const prev = pts[pts.length - 1];
      if (Math.hypot(prev[0] - point[0], prev[1] - point[1]) < 0.004) continue;
      if (haversineKm(prev[0], prev[1], point[0], point[1]) > 140) continue;
      const prevOut = haversineKm(fromLat, fromLng, prev[0], prev[1]);
      const nextOut = haversineKm(fromLat, fromLng, point[0], point[1]);
      if (pts.length > 3 && nextOut + 25 < prevOut) continue;
      pts.push([Number(point[0].toFixed(4)), Number(point[1].toFixed(4))]);
    }
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(last[0] - lat, last[1] - lng) > 0.02) {
    pts.push([Number(lat.toFixed(4)), Number(lng.toFixed(4))]);
  }
  if (pts.length > 240) {
    const step = Math.ceil(pts.length / 200);
    const slim = pts.filter((_, index) => index % step === 0);
    slim.push(pts[pts.length - 1]);
    return slim;
  }
  return pts.length > 2 ? pts : [];
}

function routeMarks(text: string): RoadMark[] {
  const re = /\[2,\[" in "\]\],\[2,\["([^"\\]{2,90})"\]\]/g;
  const out: RoadMark[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const raw = match[1];
    const name = raw
      .split(",")[0]
      .replace(/\(.*?\)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (name.length < 3) continue;
    if (/nagar nigam|colony|gpra|kartavya|\b(rd|road|hwy|highway|expy|expressway|marg|path|cir|circle|pulia)\b/i.test(raw)) {
      continue;
    }
    if (/^(NH|NE|SH|Haryana|Rajasthan|Punjab|Delhi|Uttar Pradesh|Gujarat|Maharashtra|Bihar|Madhya Pradesh)$/i.test(name)) {
      continue;
    }
    const back = text.slice(Math.max(0, match.index - 1200), match.index);
    const coords = [...back.matchAll(/(-?\d+\.\d+),(-?\d{2}\.\d+),(-?\d{2}\.\d+)/g)];
    let lat = 0;
    let lng = 0;
    let placed = false;
    for (let i = coords.length - 1; i >= 0; i--) {
      const mid = Number(coords[i][2]);
      const last = Number(coords[i][3]);
      if (last >= 6 && last <= 38 && mid >= 68 && mid <= 98) {
        lat = last;
        lng = mid;
        placed = true;
        break;
      }
    }
    if (!placed) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
  }
  return out;
}

function parseRoutes(raw: string, fromLat: number, fromLng: number, lat: number, lng: number): Drive[] {
  const text = raw.startsWith(")]}'") ? raw.slice(4) : raw;
  const re = /"([^"\\]{1,80})",\[(\d{4,8}),"([0-9,.]+) km"[^\]]*\],\[(\d+),/g;
  const found: { index: number; via: string; labelKm: number; seconds: number }[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const labelKm = Number(match[3].replace(/,/g, ""));
    const seconds = Number(match[4]);
    if (!Number.isFinite(labelKm) || labelKm < 1 || labelKm > 6000) continue;
    if (!Number.isFinite(seconds) || seconds < 60) continue;
    const via = match[1].slice(0, 80);
    const twin = found.some((row) => row.via === via && Math.abs(row.labelKm - labelKm) < 2);
    if (twin) continue;
    found.push({ index: match.index, via, labelKm, seconds });
    if (found.length >= 3) break;
  }
  return found.map((row, index) => {
    const end = found[index + 1]?.index ?? Math.min(text.length, row.index + 180_000);
    const slice = text.slice(row.index, end);
    const live = slice.match(/\[\[(\d{3,7}),"\d+ hr/);
    const seconds = live ? Number(live[1]) : row.seconds;
    const km = row.labelKm >= 10 ? Math.round(row.labelKm) : Math.round(row.labelKm * 10) / 10;
    return { km, seconds, via: row.via, path: routePath(slice, fromLat, fromLng, lat, lng), along: routeMarks(slice) };
  }).filter((row) => row.km > 0 && row.seconds > 0).sort((a, b) => a.seconds - b.seconds || a.km - b.km);
}

async function readRoutes(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, 800_000);
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  const mark = /"([^"\\]{1,80})",\[(\d{4,8}),"[0-9,.]+ km"/g;
  while (bytes < 800_000) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
    mark.lastIndex = 0;
    if ([...text.matchAll(mark)].length >= 3 && bytes > 160_000) {
      let extra = 0;
      while (extra < 140_000) {
        const next = await reader.read();
        if (next.done || !next.value) break;
        extra += next.value.byteLength;
        text += decoder.decode(next.value, { stream: true });
      }
      break;
    }
  }
  await reader.cancel().catch(() => undefined);
  return text;
}

async function googleDrive(
  fromLat: number,
  fromLng: number,
  lat: number,
  lng: number,
  fromName?: string,
  via?: { name: string; lat: number; lng: number },
): Promise<Drive[] | null> {
  const named =
    fromName?.trim() ||
    (haversineKm(fromLat, fromLng, JAIPUR.lat, JAIPUR.lng) < 1 ? "Jaipur, Rajasthan, India" : "");
  const fromMsg = named
    ? locationMessage(named)
    : locationMessage(`${fromLat},${fromLng}`, fromLat, fromLng);
  const viaMsg = via ? `${locationMessage(via.name, via.lat, via.lng)}!` : "";
  const pb =
    `!${fromMsg}!` +
    viaMsg +
    `${locationMessage(`${lat},${lng}`, lat, lng)}` +
    "!6m11!2m4!5m1!6e2!20e3!39b1!20m5!1e0!2e3!5e2!6b1!8b1";
  const url =
    "https://www.google.com/maps/preview/directions?" +
    new URLSearchParams({ authuser: "0", hl: "en", gl: "in", pb }).toString();
  const response = await fetch(url, {
    headers: {
      Accept: "*/*",
      "Accept-Language": "en-IN,en;q=0.9",
      Referer: "https://www.google.com/maps/",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return null;
  const routes = parseRoutes(await readRoutes(response), fromLat, fromLng, lat, lng);
  return routes.length ? routes : null;
}

async function googleFirstKm(
  fromLat: number,
  fromLng: number,
  lat: number,
  lng: number,
  fromName?: string,
): Promise<number | null> {
  const named =
    fromName?.trim() ||
    (haversineKm(fromLat, fromLng, JAIPUR.lat, JAIPUR.lng) < 1 ? "Jaipur, Rajasthan, India" : "");
  const fromMsg = named
    ? locationMessage(named)
    : locationMessage(`${fromLat},${fromLng}`, fromLat, fromLng);
  const pb =
    `!${fromMsg}!` +
    `${locationMessage(`${lat},${lng}`, lat, lng)}` +
    "!6m11!2m4!5m1!6e2!20e3!39b1!20m5!1e0!2e3!5e2!6b1!8b1";
  const url =
    "https://www.google.com/maps/preview/directions?" +
    new URLSearchParams({ authuser: "0", hl: "en", gl: "in", pb }).toString();
  const response = await fetch(url, {
    headers: {
      Accept: "*/*",
      "Accept-Language": "en-IN,en;q=0.9",
      Referer: "https://www.google.com/maps/",
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!response.ok) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  const re = /\[(\d{4,8}),"([0-9,.]+) km"/;
  while (bytes < 240_000) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    text += decoder.decode(value, { stream: true });
    const hit = re.exec(text);
    if (!hit) continue;
    const seconds = Number(hit[1]);
    const labelKm = Number(hit[2].replace(/,/g, ""));
    await reader.cancel().catch(() => undefined);
    if (!Number.isFinite(labelKm) || labelKm < 1 || labelKm > 6000) return null;
    if (!Number.isFinite(seconds) || seconds < 60) return null;
    return labelKm >= 10 ? Math.round(labelKm) : Math.round(labelKm * 10) / 10;
  }
  await reader.cancel().catch(() => undefined);
  return null;
}

async function osrmSnap(fromLat: number, fromLng: number, lat: number, lng: number): Promise<Snap | null> {
  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${fromLng},${fromLat};${lng},${lat}?overview=false`;
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    code?: string;
    waypoints?: { location?: [number, number]; distance?: number }[];
  };
  if (data.code !== "Ok" || !data.waypoints?.[1]?.location) return null;
  const [snapLng, snapLat] = data.waypoints[1].location;
  const gapKm = (data.waypoints[1].distance ?? 0) / 1000;
  if (!Number.isFinite(snapLat) || !Number.isFinite(snapLng)) return null;
  return { lat: snapLat, lng: snapLng, gapKm };
}

async function nearestReachableTown(fromLat: number, fromLng: number, lat: number, lng: number, gapKm: number) {
  const { PLACES } = await import("@/data/places");
  const ranked = PLACES.map((place) => ({
    place,
    km: haversineKm(lat, lng, place.lat, place.lng),
  }))
    .filter((row) => row.km > gapKm * 0.75)
    .sort((a, b) => a.km - b.km)
    .slice(0, 6);
  for (const row of ranked) {
    const snap = await osrmSnap(fromLat, fromLng, row.place.lat, row.place.lng);
    if (snap && snap.gapKm < 8) {
      return { lat: row.place.lat, lng: row.place.lng, name: row.place.name, gapKm: row.km };
    }
  }
  return null;
}

async function roadShape(
  fromLat: number,
  fromLng: number,
  lat: number,
  lng: number,
): Promise<[number, number][] | null> {
  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${fromLng},${fromLat};${lng},${lat}?overview=full&geometries=geojson`;
  const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    code?: string;
    routes?: { geometry?: { coordinates?: [number, number][] } }[];
  };
  const coords = data.code === "Ok" ? data.routes?.[0]?.geometry?.coordinates : undefined;
  if (!coords || coords.length < 2) return null;
  const pts = coords
    .map(([pointLng, pointLat]) => [Number(pointLat.toFixed(5)), Number(pointLng.toFixed(5))] as [number, number])
    .filter((point) => point[0] >= 6 && point[0] <= 38 && point[1] >= 68 && point[1] <= 98);
  if (pts.length < 2) return null;
  const max = 480;
  const slim =
    pts.length <= max
      ? pts
      : Array.from({ length: max }, (_, index) => pts[Math.round((index * (pts.length - 1)) / (max - 1))]);
  slim[0] = [Number(fromLat.toFixed(5)), Number(fromLng.toFixed(5))];
  slim[slim.length - 1] = [Number(lat.toFixed(5)), Number(lng.toFixed(5))];
  return slim;
}

async function followGooglePath(points: [number, number][]): Promise<[number, number][] | null> {
  if (points.length < 2) return null;
  const maxVia = 28;
  const slim =
    points.length <= maxVia
      ? points.slice()
      : Array.from({ length: maxVia }, (_, index) => points[Math.round((index * (points.length - 1)) / (maxVia - 1))]);
  slim[0] = points[0];
  slim[slim.length - 1] = points[points.length - 1];
  const coord = slim.map(([pointLat, pointLng]) => `${pointLng.toFixed(5)},${pointLat.toFixed(5)}`).join(";");
  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${coord}?overview=full&geometries=geojson`;
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    code?: string;
    routes?: { geometry?: { coordinates?: [number, number][] } }[];
  };
  const coords = data.code === "Ok" ? data.routes?.[0]?.geometry?.coordinates : undefined;
  if (!coords || coords.length < 2) return null;
  const pts = coords
    .map(([pointLng, pointLat]) => [Number(pointLat.toFixed(5)), Number(pointLng.toFixed(5))] as [number, number])
    .filter((point) => point[0] >= 6 && point[0] <= 38 && point[1] >= 68 && point[1] <= 98);
  if (pts.length < 2) return null;
  const max = 480;
  const path =
    pts.length <= max
      ? pts
      : Array.from({ length: max }, (_, index) => pts[Math.round((index * (pts.length - 1)) / (max - 1))]);
  path[0] = [Number(slim[0][0].toFixed(5)), Number(slim[0][1].toFixed(5))];
  const end = slim[slim.length - 1];
  path[path.length - 1] = [Number(end[0].toFixed(5)), Number(end[1].toFixed(5))];
  return path;
}

async function shapeRoad(
  road: GoogleRoad,
  fromLat: number,
  fromLng: number,
  roadLat: number,
  roadLng: number,
  endLat: number,
  endLng: number,
) {
  const routes = await Promise.all(
    road.routes.map(async (route) => {
      const base = route.path.length > 2 ? route.path : road.path;
      const shape = await followGooglePath(base);
      return shape ? { ...route, path: shape } : route;
    }),
  );
  const shaped = routes[0]?.path ?? road.path;
  const end: [number, number] = [Number(endLat.toFixed(5)), Number(endLng.toFixed(5))];
  if (shaped.length > 1) {
    const last = shaped[shaped.length - 1];
    if (Math.hypot(last[0] - end[0], last[1] - end[1]) > 0.004) shaped.push(end);
    else shaped[shaped.length - 1] = end;
    if (Math.hypot(shaped[0][0] - fromLat, shaped[0][1] - fromLng) > 0.004) {
      shaped[0] = [Number(fromLat.toFixed(5)), Number(fromLng.toFixed(5))];
    }
  }
  void roadLat;
  void roadLng;
  return { ...road, path: shaped, routes, shaped: shaped.length > 2 };
}

async function osrmDrive(fromLat: number, fromLng: number, lat: number, lng: number): Promise<Drive | null> {
  const url =
    "https://router.project-osrm.org/route/v1/driving/" +
    `${fromLng},${fromLat};${lng},${lat}?overview=full&geometries=geojson`;
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) return null;
  const data = (await response.json()) as {
    code?: string;
    routes?: { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }[];
  };
  const route = data.code === "Ok" ? data.routes?.[0] : undefined;
  if (!route?.distance || !route.duration) return null;
  const coords = route.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const pts = coords
    .map(([pointLng, pointLat]) => [Number(pointLat.toFixed(5)), Number(pointLng.toFixed(5))] as [number, number])
    .filter((point) => point[0] >= 6 && point[0] <= 38 && point[1] >= 68 && point[1] <= 98);
  if (pts.length < 2) return null;
  const max = 480;
  const path =
    pts.length <= max
      ? pts
      : Array.from({ length: max }, (_, index) => pts[Math.round((index * (pts.length - 1)) / (max - 1))]);
  path[0] = [Number(fromLat.toFixed(5)), Number(fromLng.toFixed(5))];
  path[path.length - 1] = [Number(lat.toFixed(5)), Number(lng.toFixed(5))];
  return {
    km: Math.max(1, Math.round(route.distance / 1000)),
    seconds: Math.max(60, Math.round(route.duration)),
    via: "",
    path,
    along: [],
  };
}

async function ensureMainRoad(
  routes: Drive[],
  fromLat: number,
  fromLng: number,
  lat: number,
  lng: number,
  fromName?: string,
): Promise<Drive[]> {
  if (!routes.length) return routes;
  const span = haversineKm(fromLat, fromLng, lat, lng);
  if (span < 80) return routes;
  if (routes.some((route) => route.via && !isExpressway(route.via))) return routes;
  const { PLACES } = await import("@/data/places");
  const missed: { en: string; lat: number; lng: number; offRoute: number; pop: number }[] = [];
  for (const place of PLACES) {
    if (place.kind !== "कस्बा" && place.kind !== "शहर" && place.kind !== "राजधानी") continue;
    if (place.tier > 3) continue;
    if (place.kind === "कस्बा" && place.pop < 15000) continue;
    const line = projectOnPath(
      [
        [fromLat, fromLng],
        [lat, lng],
      ],
      place.lat,
      place.lng,
    );
    if (line.at < span * 0.18 || line.at > span * 0.82 || line.off > 40) continue;
    const offRoute = Math.min(
      ...routes.map((route) =>
        projectOnPath(route.path.length > 2 ? route.path : [[fromLat, fromLng], [lat, lng]], place.lat, place.lng).off,
      ),
    );
    if (offRoute < 25) continue;
    missed.push({ en: place.en, lat: place.lat, lng: place.lng, offRoute, pop: place.pop });
  }
  missed.sort((a, b) => b.offRoute - a.offRoute || b.pop - a.pop);
  const shortest = Math.min(...routes.map((route) => route.km));
  for (const via of missed.slice(0, 1)) {
    const extra = await googleDrive(fromLat, fromLng, lat, lng, fromName, {
      name: `${via.en}, India`,
      lat: via.lat,
      lng: via.lng,
    });
    const road = extra?.find((route) => !isExpressway(route.via) && route.path.length >= 3);
    if (!road || road.km > shortest * 1.4) continue;
    if (projectOnPath(road.path, via.lat, via.lng).off > 15) continue;
    if (routes.some((route) => route.via === road.via && Math.abs(route.km - road.km) < 12)) continue;
    return [road, ...routes.slice(0, 2)];
  }
  return routes;
}

async function nearestTownName(lat: number, lng: number) {
  const { PLACES } = await import("@/data/places");
  let best: { name: string; km: number } | null = null;
  for (const place of PLACES) {
    const km = haversineKm(lat, lng, place.lat, place.lng);
    if (km < 20 && (best === null || km < best.km)) best = { name: place.name, km };
  }
  return best?.name ?? null;
}

export const getGoogleRoad = createServerFn({ method: "POST" })
  .validator((input: Input) => {
    const ok = (lat: number, lng: number) => lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;
    if (!input || typeof input.lat !== "number" || typeof input.lng !== "number" || !ok(input.lat, input.lng)) {
      throw new Error("स्थान मान्य नहीं है");
    }
    if (
      (input.fromLat !== undefined || input.fromLng !== undefined) &&
      (typeof input.fromLat !== "number" || typeof input.fromLng !== "number" || !ok(input.fromLat, input.fromLng))
    ) {
      throw new Error("स्थान मान्य नहीं है");
    }
    return {
      lat: input.lat,
      lng: input.lng,
      fromLat: input.fromLat,
      fromLng: input.fromLng,
      fromName: typeof input.fromName === "string" ? input.fromName.slice(0, 140) : undefined,
      shape: input.shape === true,
    };
  })
  .handler(async ({ data }): Promise<GoogleRoad | null> => {
    const fromLat = data.fromLat ?? JAIPUR.lat;
    const fromLng = data.fromLng ?? JAIPUR.lng;
    const key = `${data.fromName ?? ""}|${fromLat.toFixed(4)},${fromLng.toFixed(4)}>${data.lat.toFixed(4)},${data.lng.toFixed(4)}${data.shape ? ":s" : ""}`;
    const saved = cache.get(key);
    if (saved) return saved;

    const lat = Number(data.lat.toFixed(5));
    const lng = Number(data.lng.toFixed(5));
    const listed = await googleDrive(fromLat, fromLng, lat, lng, data.fromName);
    const found = listed ? await ensureMainRoad(listed, fromLat, fromLng, lat, lng, data.fromName) : null;
    const routes = found ? [...found].sort((a, b) => a.seconds - b.seconds || a.km - b.km) : null;
    if (routes) {
      const plain = { ...routes[0], gapKm: null, near: null, routes };
      const road = data.shape ? await shapeRoad(plain, fromLat, fromLng, lat, lng, lat, lng) : plain;
      cache.set(key, road);
      kmCache.set(kmKey(fromLat, fromLng, lat, lng), road.km);
      return road;
    }

    const backup = await osrmDrive(fromLat, fromLng, lat, lng);
    if (backup) {
      const road = { ...backup, gapKm: null, near: null, routes: [backup], shaped: backup.path.length > 2, fallback: true };
      cache.set(key, road);
      return road;
    }

    const snap = await osrmSnap(fromLat, fromLng, lat, lng);
    if (!snap || snap.gapKm < 3) return null;

    let destLat = Number(snap.lat.toFixed(5));
    let destLng = Number(snap.lng.toFixed(5));
    let gapKm = Math.max(1, Math.round(snap.gapKm));
    let near: string | null = null;

    if (snap.gapKm >= 480) {
      const town = await nearestReachableTown(fromLat, fromLng, lat, lng, snap.gapKm);
      if (!town) return null;
      destLat = Number(town.lat.toFixed(5));
      destLng = Number(town.lng.toFixed(5));
      gapKm = Math.max(1, Math.round(town.gapKm));
      near = town.name;
    } else {
      near = await nearestTownName(snap.lat, snap.lng);
    }

    const fallback = await googleDrive(fromLat, fromLng, destLat, destLng, data.fromName);
    if (!fallback) return null;
    const ordered = [...fallback].sort((a, b) => a.seconds - b.seconds || a.km - b.km);
    const plain = { ...ordered[0], gapKm, near, routes: ordered };
    const road = data.shape
      ? await shapeRoad(plain, fromLat, fromLng, destLat, destLng, lat, lng)
      : plain;
    cache.set(key, road);
    kmCache.set(kmKey(fromLat, fromLng, lat, lng), road.km);
    return road;
  });

export const getRoadKms = createServerFn({ method: "POST" })
  .validator((input: { fromLat: number; fromLng: number; fromName?: string; points: { id: string; lat: number; lng: number }[] }) => {
    const ok = (lat: number, lng: number) => lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;
    if (!input || typeof input.fromLat !== "number" || typeof input.fromLng !== "number" || !ok(input.fromLat, input.fromLng)) {
      throw new Error("स्थान मान्य नहीं है");
    }
    if (!Array.isArray(input.points)) throw new Error("स्थान मान्य नहीं है");
    const points = input.points
      .filter((point) => point && typeof point.id === "string" && ok(point.lat, point.lng))
      .slice(0, 8)
      .map((point) => ({ id: point.id.slice(0, 80), lat: point.lat, lng: point.lng }));
    return {
      fromLat: input.fromLat,
      fromLng: input.fromLng,
      fromName: typeof input.fromName === "string" ? input.fromName.slice(0, 140) : undefined,
      points,
    };
  })
  .handler(async ({ data }) => {
    const rows = await Promise.all(
      data.points.map(async (point) => {
        const key = kmKey(data.fromLat, data.fromLng, point.lat, point.lng);
        const saved = kmCache.get(key);
        if (saved) return { id: point.id, km: saved };
        const km = await googleFirstKm(data.fromLat, data.fromLng, point.lat, point.lng, data.fromName);
        if (km) kmCache.set(key, km);
        return { id: point.id, km: km ?? null };
      }),
    );
    return rows;
  });

export type RoadSpot = { name: string; en: string; lat: number; lng: number; at: number };

export type RoadLabels = { expressway: string | null; spots: RoadSpot[] };

const labelCache = new Map<string, RoadLabels>();

function isExpressway(via: string) {
  return /expy|expressway|एक्सप्रेस|\bNE\s?\d/i.test(via);
}

function expresswayTitle(via: string) {
  const part = via.split(/\s+and\s+/i)[0]?.split("/")[0]?.trim() ?? "";
  if (!part || !isExpressway(via)) return null;
  return part.length > 48 ? `${part.slice(0, 48)}…` : part;
}

function skipSpotName(name: string) {
  return /ढाणी|धणी|dhani|चक|नगर निगम|nagar nigam|tehsil|तहसील|का बास|की ढाणी|city block|ward\b/i.test(name);
}

function samplePath(path: [number, number][], stepKm: number, max: number) {
  const out: [number, number][] = [path[0]];
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    acc += haversineKm(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
    if (acc >= stepKm) {
      out.push(path[i]);
      acc = 0;
    }
  }
  const end = path[path.length - 1];
  const last = out[out.length - 1];
  if (haversineKm(last[0], last[1], end[0], end[1]) > 1) out.push(end);
  if (out.length <= max) return out;
  return Array.from({ length: max }, (_, index) => out[Math.round((index * (out.length - 1)) / (max - 1))]);
}

function projectOnPath(path: [number, number][], lat: number, lng: number) {
  let bestOff = Infinity;
  let bestAt = 0;
  let cum = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const cos = Math.cos((a[0] * Math.PI) / 180);
    const ax = a[1] * 111 * cos;
    const ay = a[0] * 111;
    const bx = b[1] * 111 * cos;
    const by = b[0] * 111;
    const px = lng * 111 * cos;
    const py = lat * 111;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len2;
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

async function overpassPlaces(samples: [number, number][]) {
  const clauses = samples
    .map(([lat, lng]) => {
      const pad = 0.05;
      return `node["place"~"city|town|village"](${(lat - pad).toFixed(3)},${(lng - pad).toFixed(3)},${(lat + pad).toFixed(3)},${(lng + pad).toFixed(3)});`;
    })
    .join("");
  const query = `[out:json][timeout:25];(${clauses});out body;`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch("https://overpass.openstreetmap.fr/api/interpreter", {
      method: "POST",
      body: query,
      headers: {
        "Content-Type": "text/plain;charset=UTF-8",
        "User-Agent": "manzil-map/1.0",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (response.status === 429 && attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1600));
      continue;
    }
    if (!response.ok) return [];
    const data = (await response.json()) as {
      elements?: { lat?: number; lon?: number; tags?: Record<string, string> }[];
    };
    return data.elements ?? [];
  }
  return [];
}

export const placesAlongRoad = createServerFn({ method: "POST" })
  .validator((input: { path?: [number, number][]; via?: string }) => {
    const path = Array.isArray(input?.path) ? input.path : [];
    const clean = path
      .filter((point) => Array.isArray(point) && point.length >= 2)
      .map((point) => [Number(point[0]), Number(point[1])] as [number, number])
      .filter((point) => point[0] >= 6 && point[0] <= 38 && point[1] >= 68 && point[1] <= 98);
    if (clean.length > 160) {
      const slim = Array.from({ length: 160 }, (_, index) => clean[Math.round((index * (clean.length - 1)) / 159)]);
      return { path: slim, via: typeof input?.via === "string" ? input.via.slice(0, 120) : "" };
    }
    return { path: clean, via: typeof input?.via === "string" ? input.via.slice(0, 120) : "" };
  })
  .handler(async ({ data }): Promise<RoadLabels> => {
    const empty = { expressway: expresswayTitle(data.via), spots: [] as RoadSpot[] };
    if (data.path.length < 2) return empty;
    const key = `${data.via}|${data.path[0].join(",")}|${data.path[data.path.length - 1].join(",")}|${data.path.length}`;
    const saved = labelCache.get(key);
    if (saved) return saved;
    const expressway = isExpressway(data.via);
    const samples = samplePath(data.path, expressway ? 16 : 12, 24);
    let elements: { lat?: number; lon?: number; tags?: Record<string, string> }[] = [];
    try {
      elements = await overpassPlaces(samples);
    } catch {
      labelCache.set(key, empty);
      return empty;
    }
    const townLimit = expressway ? 8 : 3.5;
    const villageLimit = expressway ? 1.4 : 0.9;
    const hits: { name: string; en: string; lat: number; lng: number; at: number; off: number; rank: number }[] = [];
    const seen = new Set<string>();
    for (const el of elements) {
      if (typeof el.lat !== "number" || typeof el.lon !== "number") continue;
      const tags = el.tags ?? {};
      const kind = tags.place ?? "";
      const name = (tags["name:hi"] || tags.name || "").trim();
      const latin = (tags["name:en"] || "").trim();
      const en = latin && !/[\u0900-\u097F]/.test(latin) ? latin : "";
      if (!name || skipSpotName(name)) continue;
      const id = name.toLowerCase();
      if (seen.has(id)) continue;
      const spot = projectOnPath(data.path, el.lat, el.lon);
      const rank = kind === "city" ? 0 : kind === "town" ? 1 : 2;
      const limit = rank <= 1 ? townLimit : villageLimit;
      if (spot.off > limit) continue;
      seen.add(id);
      hits.push({ name, en, lat: el.lat, lng: el.lon, at: spot.at, off: spot.off, rank });
    }
    hits.sort((a, b) => a.at - b.at || a.rank - b.rank || a.off - b.off);
    const kept: typeof hits = [];
    for (const hit of hits) {
      const prev = kept[kept.length - 1];
      if (!prev) {
        kept.push(hit);
        continue;
      }
      const gap = hit.at - prev.at;
      if (hit.rank <= 1) {
        if (gap < 4 && prev.rank <= 1) {
          if (hit.off < prev.off) kept[kept.length - 1] = hit;
          continue;
        }
        kept.push(hit);
        continue;
      }
      if (gap < 8) continue;
      kept.push(hit);
    }
    const result = {
      expressway: expresswayTitle(data.via),
      spots: kept.map((hit) => ({ name: hit.name, en: hit.en, lat: hit.lat, lng: hit.lng, at: hit.at })),
    };
    labelCache.set(key, result);
    return result;
  });
