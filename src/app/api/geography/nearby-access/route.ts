import { NextRequest, NextResponse } from "next/server";
import { RWANDA_PROJECT_RECORDS } from "@/data/project-directory";

export const runtime = "nodejs";
export const revalidate = 60;

type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  geometry?: Array<{ lat: number; lon: number }>;
  tags?: Record<string, string | undefined>;
};
type OsmResponse = { elements?: OsmElement[]; remark?: string };
type NearbyCategory = "Road access" | "School" | "University / college" | "Clinic / hospital" | "Fuel station" | "Major development" | "Construction site" | "Bus station / stop" | "Mall" | "Town centre" | "Airport";
type NearbyAmenityCategory = Exclude<NearbyCategory, "Road access">;
type Candidate = { id: string; name: string; category: NearbyAmenityCategory; lat: number; lon: number; straightKm: number };
type RouteResult = { id: string; category: NearbyCategory; name: string; distanceKm: number | null; timeMinutes: number | null; routeStatus: "routed" | "straight-line" | "unavailable" };
type ValhallaResponse = {
  trip?: { status?: number; status_message?: string; summary?: { length?: number; time?: number }; legs?: Array<{ summary?: { length?: number; time?: number } }> };
  error?: string;
  error_code?: number;
};
type ValhallaLocateResponse = Array<{
  edges?: Array<{
    distance?: number;
    edge_info?: { way_id?: number; names?: string[] };
    edge?: { classification?: { classification?: string } };
  }>;
}>;
type ArcGisPointResponse = {
  features?: Array<{ attributes?: Record<string, unknown>; geometry?: { x?: number; y?: number } }>;
  error?: { message?: string };
};
type ArcGisRoadResponse = {
  features?: Array<{ attributes?: Record<string, unknown>; geometry?: { paths?: Array<Array<[number, number]>> } }>;
  error?: { message?: string };
};

const RWANDA = { west: 28.7, east: 31.05, south: -2.95, north: -1.0 };
const OVERPASS_ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const NEARBY_ARCGIS = {
  roads: "https://services2.arcgis.com/y20RuA5nmE8htWdM/ArcGIS/rest/services/Major_Roads/FeatureServer/0",
  pois: "https://services2.arcgis.com/y20RuA5nmE8htWdM/ArcGIS/rest/services/POIs/FeatureServer/0",
  fuel: "https://services2.arcgis.com/y20RuA5nmE8htWdM/ArcGIS/rest/services/Petrol_Stations/FeatureServer/0",
  bus: "https://services2.arcgis.com/y20RuA5nmE8htWdM/ArcGIS/rest/services/Bus_Stations__Stops/FeatureServer/0",
  health: "https://services2.arcgis.com/y20RuA5nmE8htWdM/ArcGIS/rest/services/Health_Facilities_VlgJoin/FeatureServer/3"
};
const VALHALLA_BASE_RAW = process.env.VALHALLA_ROUTING_URL?.trim() || "https://valhalla1.openstreetmap.de";
const VALHALLA_BASE = VALHALLA_BASE_RAW.endsWith("/") ? VALHALLA_BASE_RAW.slice(0, -1) : VALHALLA_BASE_RAW;
const CACHE_MS = 5 * 60 * 1000;
const responseCache = new Map<string, { expiresAt: number; value: { items: RouteResult[]; note: string } }>();
const inFlight = new Map<string, Promise<{ items: RouteResult[]; note: string }>>();

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (degrees: number) => degrees * Math.PI / 180;
  const latDelta = toRad(bLat - aLat);
  const lonDelta = toRad(bLon - aLon);
  const term = Math.sin(latDelta / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(lonDelta / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, term)));
}

function classify(tags: Record<string, string | undefined>): NearbyAmenityCategory | null {
  const amenity = (tags.amenity ?? "").toLowerCase();
  const healthcare = (tags.healthcare ?? "").toLowerCase();
  const place = (tags.place ?? "").toLowerCase();
  const aeroway = (tags.aeroway ?? "").toLowerCase();
  const shop = (tags.shop ?? "").toLowerCase();

  if (tags.landuse === "construction" || tags.building === "construction" || tags.construction) return "Construction site";
  if (amenity === "fuel") return "Fuel station";
  if (["school", "kindergarten"].includes(amenity)) return "School";
  if (["university", "college"].includes(amenity)) return "University / college";
  if (["hospital", "clinic", "doctors", "pharmacy"].includes(amenity) ||
      ["hospital", "clinic", "doctor", "pharmacy"].includes(healthcare)) return "Clinic / hospital";
  if (tags.highway === "bus_stop" || ["bus_stop", "bus_station"].includes(amenity)) return "Bus station / stop";
  if (shop === "mall") return "Mall";
  if (["city", "town"].includes(place)) return "Town centre";
  if (["aerodrome", "airport"].includes(aeroway)) return "Airport";
  return null;
}

function categoryName(category: NearbyAmenityCategory): string {
  switch (category) {
    case "School": return "Unnamed school";
    case "University / college": return "Unnamed university or college";
    case "Clinic / hospital": return "Unnamed medical facility";
    case "Fuel station": return "Unnamed fuel station";
    case "Major development": return "Major development";
    case "Construction site": return "Construction site";
    case "Bus station / stop": return "Unnamed bus station or stop";
    case "Mall": return "Unnamed shopping mall";
    case "Town centre": return "Unnamed town centre";
    case "Airport": return "Unnamed airport";
  }
}

function buildContextQuery(south: number, west: number, north: number, east: number): string {
  const box = [south, west, north, east].map((value) => value.toFixed(6)).join(",");
  return [
    "[out:json][timeout:8];", "(",
    'nwr["place"~"^(city|town)$"](' + box + ");",
    'nwr["aeroway"~"^(aerodrome|airport)$"](' + box + ");",
    'nwr["shop"="mall"](' + box + ");",
    ");", "out center tags;"
  ].join("\n");
}

async function getOsmElements(query: string): Promise<OsmElement[]> {
  let lastError: unknown;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json",
          "User-Agent": "Rwanda Land Intelligence nearby-access"
        },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(2500)
      });
      if (!response.ok) throw new Error("Overpass returned HTTP " + response.status);
      const payload = await response.json() as OsmResponse;
      if (payload.remark) throw new Error(payload.remark);
      return payload.elements ?? [];
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("OpenStreetMap amenity query failed");
}

async function getRoadRoute(origin: { lat: number; lon: number }, destination: Candidate): Promise<RouteResult> {
  try {
    const response = await fetch(VALHALLA_BASE + "/route", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        locations: [{ lat: origin.lat, lon: origin.lon }, { lat: destination.lat, lon: destination.lon }],
        costing: "auto",
        units: "kilometers",
        language: "en",
        directions_type: "none"
      }),
      signal: AbortSignal.timeout(7500)
    });
    if (!response.ok) throw new Error("Valhalla returned HTTP " + response.status);
    const payload = await response.json() as ValhallaResponse;
    if (!payload.trip || payload.trip.status !== 0) throw new Error(payload.trip?.status_message ?? payload.error ?? "No road route found");
    const summary = payload.trip.summary ?? payload.trip.legs?.[0]?.summary;
    const distanceKm = Number(summary?.length);
    const timeSeconds = Number(summary?.time);
    if (!Number.isFinite(distanceKm) || distanceKm < 0 || !Number.isFinite(timeSeconds) || timeSeconds < 0) {
      throw new Error("Valhalla returned no route summary");
    }
    return {
      id: destination.id, category: destination.category, name: destination.name,
      distanceKm: Math.round(distanceKm * 100) / 100,
      timeMinutes: Math.max(0, Math.round(timeSeconds / 60)),
      routeStatus: "routed"
    };
  } catch {
    // Label straight-line distance clearly when a road route is unavailable.
    return {
      id: destination.id,
      category: destination.category,
      name: destination.name,
      distanceKm: Math.round(destination.straightKm * 100) / 100,
      timeMinutes: null,
      routeStatus: "straight-line"
    };
  }
}

async function getArcGisPointCandidates(
  serviceUrl: string,
  source: string,
  lat: number,
  lon: number,
  radiusDegrees: number,
  where: string,
  outFields: string,
  categoryFor: (attributes: Record<string, unknown>) => NearbyAmenityCategory | null,
  nameFor: (attributes: Record<string, unknown>) => string
): Promise<Candidate[]> {
  const south = Math.max(RWANDA.south, lat - radiusDegrees);
  const west = Math.max(RWANDA.west, lon - radiusDegrees);
  const north = Math.min(RWANDA.north, lat + radiusDegrees);
  const east = Math.min(RWANDA.east, lon + radiusDegrees);
  const params = new URLSearchParams({
    where, geometry: [west, south, east, north].join(","),
    geometryType: "esriGeometryEnvelope", inSR: "4326",
    spatialRel: "esriSpatialRelIntersects", outFields,
    returnGeometry: "true", outSR: "4326", resultRecordCount: "2000", f: "json"
  });
  const response = await fetch(serviceUrl + "/query?" + params.toString(), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(9000)
  });
  if (!response.ok) throw new Error(source + " returned HTTP " + response.status);
  const payload = await response.json() as ArcGisPointResponse;
  if (payload.error) throw new Error(payload.error.message ?? source + " query failed");
  return (payload.features ?? []).flatMap((feature, index) => {
    const attributes = feature.attributes ?? {};
    const pointLat = feature.geometry?.y, pointLon = feature.geometry?.x;
    if (typeof pointLat !== "number" || !Number.isFinite(pointLat) ||
        typeof pointLon !== "number" || !Number.isFinite(pointLon)) return [];
    const category = categoryFor(attributes);
    if (!category) return [];
    const straightKm = haversineKm(lat, lon, pointLat, pointLon);
    if (straightKm > 15) return [];
    const name = nameFor(attributes).trim() || categoryName(category);
    const objectId = attributes.OBJECTID ?? attributes.objectid ?? attributes.FID ?? index;
    return [{ id: source + "-" + String(objectId), name, category, lat: pointLat, lon: pointLon, straightKm }];
  });
}

function classifyRwandaPoi(attributes: Record<string, unknown>): NearbyAmenityCategory | null {
  const featureClass = String(attributes.fclass ?? "").toLowerCase();
  if (["hospital", "clinic"].includes(featureClass)) return "Clinic / hospital";
  if (featureClass === "school") return "School";
  if (["university", "college"].includes(featureClass)) return "University / college";
  if (["mall", "marketplace"].includes(featureClass)) return "Mall";
  if (featureClass === "airport") return "Airport";
  return null;
}

function distanceToRoadPolylineKm(lat: number, lon: number, paths: Array<Array<[number, number]>> | undefined): number {
  if (!paths?.length) return Number.POSITIVE_INFINITY;
  const xScale = 111.32 * Math.cos(lat * Math.PI / 180), yScale = 111.32;
  let nearest = Number.POSITIVE_INFINITY;
  for (const path of paths) for (let index = 1; index < path.length; index += 1) {
    const [aLon, aLat] = path[index - 1], [bLon, bLat] = path[index];
    const ax = (aLon - lon) * xScale, ay = (aLat - lat) * yScale;
    const bx = (bLon - lon) * xScale, by = (bLat - lat) * yScale;
    const dx = bx - ax, dy = by - ay, denominator = dx * dx + dy * dy;
    const t = denominator > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / denominator)) : 0;
    nearest = Math.min(nearest, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return nearest;
}

async function getNearestArcGisMainRoad(lat: number, lon: number): Promise<RouteResult | null> {
  try {
    const params = new URLSearchParams({
      where: "fclass IN ('trunk','primary','secondary','tertiary')",
      geometry: lon + "," + lat, geometryType: "esriGeometryPoint", inSR: "4326",
      distance: "5000", units: "esriSRUnit_Meter", spatialRel: "esriSpatialRelIntersects",
      outFields: "OBJECTID,name,ref,fclass,Type", returnGeometry: "true",
      outSR: "4326", resultRecordCount: "200", f: "json"
    });
    const response = await fetch(NEARBY_ARCGIS.roads + "/query?" + params.toString(), {
      headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) throw new Error("Rwanda GIS major roads returned HTTP " + response.status);
    const payload = await response.json() as ArcGisRoadResponse;
    if (payload.error) throw new Error(payload.error.message ?? "Major roads query failed");
    const nearest = (payload.features ?? []).map((feature) => {
      const attributes = feature.attributes ?? {};
      const distanceKm = distanceToRoadPolylineKm(lat, lon, feature.geometry?.paths);
      const name = String(attributes.name ?? "").trim() || String(attributes.ref ?? "").trim() ||
        String(attributes.Type ?? attributes.fclass ?? "Main").trim() + " road";
      return { attributes, distanceKm, name };
    }).filter((road) => Number.isFinite(road.distanceKm) && road.distanceKm <= 5)
      .sort((a, b) => a.distanceKm - b.distanceKm)[0];
    if (!nearest) return null;
    return {
      id: "rwanda-gis-road-" + String(nearest.attributes.OBJECTID ?? nearest.name),
      category: "Road access", name: nearest.name,
      distanceKm: Math.round(nearest.distanceKm * 1000) / 1000,
      timeMinutes: null, routeStatus: "straight-line"
    };
  } catch (error) {
    console.warn("Rwanda GIS main-road lookup unavailable.", error);
    return null;
  }
}

async function getNearestMainRoad(lat: number, lon: number): Promise<RouteResult | null> {
  try {
    const response = await fetch(VALHALLA_BASE + "/locate", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ locations: [{ lat, lon }], verbose: true }),
      signal: AbortSignal.timeout(6500)
    });
    if (!response.ok) throw new Error("Valhalla locate returned HTTP " + response.status);
    const payload = await response.json() as ValhallaLocateResponse;
    const mainRoadClasses = new Set(["trunk", "primary", "secondary", "tertiary"]);
    const nearest = (payload[0]?.edges ?? [])
      .filter((edge) =>
        typeof edge.distance === "number" &&
        Number.isFinite(edge.distance) &&
        mainRoadClasses.has(edge.edge?.classification?.classification ?? "")
      )
      .sort((a, b) => (a.distance ?? Number.POSITIVE_INFINITY) - (b.distance ?? Number.POSITIVE_INFINITY))[0];
    if (!nearest || typeof nearest.distance !== "number") return null;
    const roadClass = nearest.edge?.classification?.classification ?? "main";
    const roadName = nearest.edge_info?.names?.filter(Boolean).join(" / ");
    return {
      id: "valhalla-road-" + String(nearest.edge_info?.way_id ?? roadName ?? roadClass),
      category: "Road access",
      name: roadName || roadClass.charAt(0).toUpperCase() + roadClass.slice(1) + " road",
      distanceKm: Math.round(nearest.distance) / 1000,
      timeMinutes: null,
      routeStatus: "straight-line"
    };
  } catch (error) {
    console.warn("Nearest main road lookup unavailable.", error);
    return null;
  }
}

async function calculateNearbyRoutes(lat: number, lon: number): Promise<{ items: RouteResult[]; note: string }> {
  const contextRadius = 0.25;
  const contextQuery = buildContextQuery(
    Math.max(RWANDA.south, lat - contextRadius),
    Math.max(RWANDA.west, lon - contextRadius),
    Math.min(RWANDA.north, lat + contextRadius),
    Math.min(RWANDA.east, lon + contextRadius)
  );
  const nearbyRadius = 0.12;
  const [contextElements, valhallaRoad, arcGisRoad, poiCandidates, fuelCandidates, busCandidates, healthCandidates] = await Promise.all([
    getOsmElements(contextQuery).catch((error) => {
      console.warn("Town and airport context unavailable for nearby-access lookup.", error);
      return [] as OsmElement[];
    }),
    getNearestMainRoad(lat, lon),
    getNearestArcGisMainRoad(lat, lon),
    getArcGisPointCandidates(
      NEARBY_ARCGIS.pois, "rwanda-poi", lat, lon, nearbyRadius,
      "fclass IN ('mall','marketplace','school','university','college','hospital','clinic','airport')",
      "OBJECTID,name,fclass", classifyRwandaPoi,
      (attributes) => String(attributes.name ?? "")
    ).catch((error) => { console.warn("Rwanda GIS POI lookup unavailable.", error); return [] as Candidate[]; }),
    getArcGisPointCandidates(
      NEARBY_ARCGIS.fuel, "rwanda-fuel", lat, lon, nearbyRadius,
      "fclass = 'fuel'", "OBJECTID,name,fclass",
      () => "Fuel station", (attributes) => String(attributes.name ?? "")
    ).catch((error) => { console.warn("Rwanda GIS fuel lookup unavailable.", error); return [] as Candidate[]; }),
    getArcGisPointCandidates(
      NEARBY_ARCGIS.bus, "rwanda-bus", lat, lon, nearbyRadius,
      "fclass IN ('bus_station','bus_stop')", "OBJECTID,name,fclass",
      () => "Bus station / stop", (attributes) => String(attributes.name ?? "")
    ).catch((error) => { console.warn("Rwanda GIS bus lookup unavailable.", error); return [] as Candidate[]; }),
    getArcGisPointCandidates(
      NEARBY_ARCGIS.health, "rwanda-health", lat, lon, nearbyRadius,
      "1=1", "OBJECTID,Facility_Name,Type,District_name,sector,cell",
      () => "Clinic / hospital",
      (attributes) => {
        const facility = String(attributes.Facility_Name ?? "").trim();
        const type = String(attributes.Type ?? "").trim();
        return facility && type ? facility + " · " + type : facility;
      }
    ).catch((error) => { console.warn("Rwanda GIS health lookup unavailable.", error); return [] as Candidate[]; })
  ]);
  const arcGisCandidates = [...poiCandidates, ...fuelCandidates, ...busCandidates, ...healthCandidates];
  const nearestRoad = [valhallaRoad, arcGisRoad]
    .filter((road): road is RouteResult => Boolean(road))
    .sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY))[0] ?? null;

  const unique = new Map<string, Candidate>();
  for (const project of RWANDA_PROJECT_RECORDS) {
    if (
      !["parcel-upi", "address-coordinate"].includes(project.locationPrecision) ||
      typeof project.latitude !== "number" ||
      typeof project.longitude !== "number" ||
      !Number.isFinite(project.latitude) ||
      !Number.isFinite(project.longitude)
    ) continue;
    const straightKm = haversineKm(lat, lon, project.latitude, project.longitude);
    if (straightKm > 20) continue;
    unique.set("project-" + project.id, {
      id: "project-" + project.id,
      name: project.name,
      category: "Major development",
      lat: project.latitude,
      lon: project.longitude,
      straightKm
    });
  }

  for (const element of contextElements) {
    const tags = element.tags ?? {};
    const category = classify(tags);
    if (!category) continue;
    const pointLat = element.type === "node" ? element.lat : element.center?.lat;
    const pointLon = element.type === "node" ? element.lon : element.center?.lon;
    if (typeof pointLat !== "number" || typeof pointLon !== "number" || !Number.isFinite(pointLat) || !Number.isFinite(pointLon)) continue;
    const straightKm = haversineKm(lat, lon, pointLat, pointLon);
    const maximumDistanceKm = category === "Airport" ? 30 : category === "Town centre" ? 25 : category === "Mall" ? 15 : 6;
    if (straightKm > maximumDistanceKm) continue;
    const id = "osm-" + element.type + "-" + element.id;
    if (!unique.has(id)) unique.set(id, {
      id, name: tags.name?.trim() || tags["name:en"]?.trim() || categoryName(category),
      category, lat: pointLat, lon: pointLon, straightKm
    });
  }

  for (const candidate of arcGisCandidates) {
    const duplicate = Array.from(unique.values()).some((existing) =>
      existing.category === candidate.category &&
      existing.name.trim().toLowerCase() === candidate.name.trim().toLowerCase() &&
      haversineKm(existing.lat, existing.lon, candidate.lat, candidate.lon) < 0.08
    );
    if (!duplicate) unique.set(candidate.id, candidate);
  }

  // Fetch road-route estimates for the nearest mapped facility in each category.
  // Calls are limited to one candidate per category and cached by parcel center.
  const categories: NearbyAmenityCategory[] = [
    "Clinic / hospital", "Fuel station", "Major development", "Construction site", "Town centre",
    "School", "University / college", "Bus station / stop", "Mall", "Airport"
  ];
  const nearestByRoad = await Promise.all(categories.map(async (category) => {
    const candidates = Array.from(unique.values())
      .filter((candidate) => candidate.category === category)
      .sort((a, b) => a.straightKm - b.straightKm)
      .slice(0, 2);
    if (!candidates.length) return null;
    const routes = await Promise.all(candidates.map(async (candidate) => ({
      candidate,
      route: await getRoadRoute({ lat, lon }, candidate)
    })));
    const routed = routes
      .filter((item) => item.route.routeStatus === "routed" && item.route.distanceKm !== null)
      .sort((a, b) => (a.route.distanceKm ?? Number.POSITIVE_INFINITY) - (b.route.distanceKm ?? Number.POSITIVE_INFINITY));
    return routed[0]?.route ?? routes[0]?.route ?? null;
  }));
  const routedCandidates = nearestByRoad.filter((item): item is RouteResult => Boolean(item));
  const essentialCategories: NearbyCategory[] = ["Clinic / hospital", "Fuel station", "Major development"];
  const essentialItems = essentialCategories
    .map((category) => routedCandidates.find((item) => item.category === category))
    .filter((item): item is RouteResult => Boolean(item));
  const remainingItems = routedCandidates
    .filter((item) => !essentialCategories.includes(item.category))
    .sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY));
  const routedItems = [...essentialItems, ...remainingItems]
    .slice(0, 6)
    .sort((a, b) => (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY));
  const items: RouteResult[] = [
    ...(nearestRoad ? [nearestRoad] : []),
    ...routedItems
  ];
  const noteParts = [
    "Shows the nearest mapped main road and up to six nearby destinations. Distances use road routes where available; otherwise they are straight-line. No live traffic.",
    "Road access is the straight-line distance from the parcel centre to the nearest mapped main road. It does not prove a driveway, public right-of-way or legal access.",
    "Fuel stations and nearby developments are included only where mapped or where the project register has precise coordinates. OpenStreetMap coverage may be incomplete or outdated."
  ];
  if (!nearestRoad) noteParts.push("The road graph did not return a nearby main-road match for this parcel centre.");
  return { items, note: noteParts.join(" ") };
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const lat = Number(params.get("lat"));
  const lon = Number(params.get("lon"));
  const district = (params.get("district") ?? "").trim().toLowerCase();
  if (!Number.isFinite(lat) || !Number.isFinite(lon) ||
      lat < RWANDA.south || lat > RWANDA.north || lon < RWANDA.west || lon > RWANDA.east) {
    return NextResponse.json({ status: "error", items: [], message: "A valid Rwanda parcel center is required." }, { status: 400 });
  }

  const cacheKey = [lat.toFixed(4), lon.toFixed(4), district].join("|");
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ status: "ready", items: cached.value.items, source: "Valhalla road graph · OpenStreetMap · precise project register", note: cached.value.note },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  }
  if (cached) responseCache.delete(cacheKey);

  let pending = inFlight.get(cacheKey);
  if (!pending) {
    pending = calculateNearbyRoutes(lat, lon)
      .then((value) => {
        responseCache.set(cacheKey, { expiresAt: Date.now() + CACHE_MS, value });
        while (responseCache.size > 100) {
          const firstKey = responseCache.keys().next().value;
          if (!firstKey) break;
          responseCache.delete(firstKey);
        }
        return value;
      })
      .finally(() => inFlight.delete(cacheKey));
    inFlight.set(cacheKey, pending);
  }

  try {
    const value = await pending;
    return NextResponse.json({ status: "ready", items: value.items, source: "Valhalla · OpenStreetMap road graph", note: value.note },
      { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch {
    return NextResponse.json({
      status: "error", items: [], source: "Valhalla · OpenStreetMap road graph",
      note: "Estimated road routes; not live traffic.",
      message: "Nearby road access could not be loaded for this parcel."
    }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
