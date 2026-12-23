import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readProjectFile = (path) => readFile(join(root, path), "utf8");

test("the administrative API restricts requests to the four pilot districts", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  assert.match(route, /Gasabo/i);
  assert.match(route, /Kicukiro/i);
  assert.match(route, /Nyarugenge/i);
  assert.match(route, /Bugesera/i);
  assert.match(route, /Masterplan2020_22Apr2026\/MapServer/);
  assert.match(route, /Overlays\/Bugesera_Masterplan\/MapServer/);
  assert.match(route, /Kigali_Parcels_1June2026_for_search\/FeatureServer\/0/);
  assert.match(route, /Bugesera_Parcels\/FeatureServer\/0/);
  assert.match(route, /cellule_1/);
  assert.match(route, /code_cell_/);
  assert.match(route, /district, sector, cell, village, or parcel/);
  assert.match(route, /district: 4, sector: 5, cell: 6, village: 7/);
  assert.match(route, /district: 2, sector: 4, cell: 3, village: 5/);
  assert.match(route, /geometryType/);
  assert.match(route, /arcGisPolygonToGeoJson/);
  assert.match(route, /f: "json"/);
});

test("administrative detail uses the vertical screen-space footprint and prefetches children", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(mapView, /const ADMIN_FOOTPRINT_ENTER_RATIO = 1\.10/);
  assert.match(mapView, /const ADMIN_FOOTPRINT_EXIT_RATIO = 1\.0/);
  assert.match(mapView, /const ADMIN_FOOTPRINT_PREFETCH_RATIO = 0\.85/);
  assert.match(mapView, /function geometryContainsPoint\(/);
  assert.match(mapView, /function polygonRingsContainingPoint\(/);
  assert.match(mapView, /function featureViewportVerticalRatio\(/);
  assert.match(mapView, /const mapHeight = container\.clientHeight/);
  assert.match(mapView, /const projected = map\.project\(position\)/);
  assert.match(mapView, /projected\.y/);
  assert.match(mapView, /const featureHeight = Math\.max\(0, maxY - minY\)/);
  assert.match(mapView, /return featureHeight \/ mapHeight/);
  assert.doesNotMatch(mapView, /const mapWidth = container\.clientWidth/);
  assert.doesNotMatch(mapView, /projected\.x/);
  assert.doesNotMatch(mapView, /featureViewportFootprintRatio|useWidth|featureWidth/);
  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.district\)/);
  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.sector\)/);
  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.cell\)/);
  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.village\)/);
  assert.match(mapView, /transitionThreshold\("parcel"\)/);
  assert.match(mapView, /featureViewportVerticalRatio\(\s*map,\s*areaDataRef\.current\[activeLevel\]/);
  assert.match(mapView, /activeIndex <= AREA_LEVELS\.indexOf\("village"\)/);
  assert.match(mapView, /settledIndex <= AREA_LEVELS\.indexOf\("village"\)/);
  assert.doesNotMatch(mapView, /if \(activeLevel === "village"\) requestedLevels\.push\("parcel"\)/);
  assert.match(mapView, /function activeAreaLevelForMap\(/);
  assert.match(mapView, /const fallbackLevel = zoom >= VILLAGE_ZOOM \? "village" : activeAreaLevel\(zoom\)/);
  assert.match(mapView, /if \(districtRatio === null\) return fallbackLevel/);
  assert.match(mapView, /if \(sectorRatio === null\) return fallbackLevel/);
  assert.match(mapView, /if \(cellRatio === null\) return fallbackLevel/);
  assert.match(mapView, /const resolveActiveAreaLevel = \(\) =>/);
  assert.match(mapView, /const updateLayerVisibility = \(\) => \{\s*resolveActiveAreaLevel\(\);/);
  assert.match(mapView, /transitionThreshold\("sector"\)/);
  assert.match(mapView, /transitionThreshold\("cell"\)/);
  assert.match(mapView, /transitionThreshold\("village"\)/);
  assert.doesNotMatch(mapView, /if \(zoom >= VILLAGE_ZOOM\) return "village"/);
  assert.match(mapView, /activeFootprintRatio >= ADMIN_FOOTPRINT_PREFETCH_RATIO/);
  assert.match(mapView, /settledFootprintRatio >= ADMIN_FOOTPRINT_PREFETCH_RATIO/);
  assert.match(mapView, /!requestedLevels\.includes\(settledNextLevel\)/);
  assert.match(mapView, /requestedLevels\.push\(nextLevel\)/);
});

test("administrative boundaries render per GIS source and reuse cached viewport geometry", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(route, /source must be kigali or bugesera/);
  assert.match(route, /sourceFilter\?\: "kigali" \| "bugesera"/);
  assert.match(route, /revalidateSeconds = 300/);
  assert.match(route, /s-maxage=3600, stale-while-revalidate=86400/);
  assert.match(mapView, /AREA_QUERY_GRIDS/);
  assert.match(mapView, /const areaCache = new Map/);
  assert.match(mapView, /source=\$\{adminSource\}/);
  assert.match(mapView, /publishLevel\(level\)/);
  assert.match(mapView, /reportActiveReady\(\)/);
});

test("the map view progressively switches administrative levels and increases boundary opacity", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  assert.match(mapView, /SECTOR_ZOOM/);
  assert.match(mapView, /ADMIN_FOOTPRINT_ENTER_RATIO = 1\.10/);
  assert.match(mapView, /CELL_ZOOM/);
  assert.match(mapView, /VILLAGE_ZOOM/);
  assert.match(mapView, /PARCEL_ZOOM/);
  assert.match(mapView, /cellNameByCode/);
  assert.match(mapView, /source: "land-parcels"/);
  assert.match(mapView, /district-fill/);
  assert.match(mapView, /sector-fill/);
  assert.match(mapView, /cell-fill/);
  assert.match(mapView, /village-fill/);
  assert.match(mapView, /fitBounds/);
  assert.match(mapView, /setFeatureState/);
  assert.match(mapView, /0\.2/);
  assert.match(mapView, /0\.18/);
  assert.match(mapView, /0\.16/);
  assert.match(mapView, /0\.10/);
  assert.match(mapView, /0\.5/);
  assert.match(mapView, /if \(zoom >= PARCEL_ZOOM\) return "parcel"/);
});

test("cadastral outlines and parcel geometry are active from village zoom", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.village\)/);
  assert.match(mapView, /villageRatio < transitionThreshold\("parcel"\)/);
  assert.match(mapView, /const showParcelBoundaries = activeIndex >= villageIndex/);
  assert.match(mapView, /const showParcelBoundaries = activeIndex >= villageIndex/);
  assert.match(mapView, /level === "parcel" && showParcelBoundaries/);
  assert.match(mapView, /requestedLevelSet = new Set\(requestedLevels\)/);
  assert.match(mapView, /sourceListsMultipleCodes/);
});

test("initial map idle recovery is preserved while camera movement requests an explicit area search", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const scheduledRefresh = mapView.slice(mapView.indexOf("const scheduleRefresh = () =>"), mapView.indexOf("const setHover = (", mapView.indexOf("const scheduleRefresh = () =>")));
  const idleFallback = mapView.slice(mapView.indexOf('map.once("idle", () =>'), mapView.indexOf('if (!viewportListenersAttached)', mapView.indexOf('map.once("idle", () =>')));

  assert.match(scheduledRefresh, /markViewportSearchPending\(\)/);
  assert.doesNotMatch(scheduledRefresh, /refreshTimer = setTimeout/);
  assert.doesNotMatch(scheduledRefresh, /void refreshAreas\(\)/);
  assert.match(mapView, /Search this area/);
  assert.match(mapView, /Searching…/);
  assert.match(idleFallback, /if \(needsRefresh\) \{[\s\S]*?clearTimeout\(refreshTimer\);[\s\S]*?refreshTimer = null;[\s\S]*?void refreshAreas\(\);/);
  assert.match(idleFallback, /else if \(isFirstIdleFrame\) \{[\s\S]*?void refreshAreas\(\);/);
  assert.match(idleFallback, /void refreshShowOverlays\(\);/);
  assert.match(mapView, /const refreshKey = \[/);
  assert.match(mapView, /activeRefreshKey === refreshKey/);
  assert.match(mapView, /area-refresh-skipped-duplicate/);
  assert.match(mapView, /if \(activeController === controller\) \{[\s\S]*?activeController = null;[\s\S]*?activeRefreshKey = null;/);
});

test("parcel zoning retains source data but presents a concise numeric parcel panel", async () => {
  const route = await readProjectFile("src/app/api/geography/parcel-zoning/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(route, /splitSimpleZoneCodes/);
  assert.match(route, /sourceListsMultipleCodes: true/);
  assert.match(experience, /parcel-zoning-summary/);
  assert.match(experience, /KIGALI_ZONE_PLOT_RULES/);
  assert.match(experience, /parcel-zone-numeric-rule/);
  assert.match(experience, /Maximum plot 100 m² \(single-family\) \/ 150 m² \(rowhousing\)/);
  assert.doesNotMatch(experience, /Planning & restrictions/);
  assert.doesNotMatch(experience, /zone\.condition|zone\.prohibited|zone\.buffer/);
  assert.doesNotMatch(experience, /Multiple mapped designations are recorded together in the source/);
  assert.doesNotMatch(experience, /Wetland overlay|A zoning map is not a building permit/);
  assert.doesNotMatch(experience, /National Land Authority: land-use changes and rezoning/);
  assert.doesNotMatch(experience, /Detailed conditions, prohibited uses and buffers were not supplied/);
});

test("parcel boundary requests preserve source vertices and use a precise viewport envelope", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(route, /Number\(west\.toFixed\(6\)\)/);
  assert.match(route, /Number\(south\.toFixed\(6\)\)/);
  assert.match(route, /do not set maxAllowableOffset/i);
  assert.match(route, /returnGeometry: "true"/);
  assert.match(mapView, /toFixed\(6\)\)\.join\(","\)/);
  assert.match(mapView, /"line-width": \[\s*"case"[\s\S]*?\["boolean", \["feature-state", "selected"\], false\], level === "parcel" \? 3\.0 : 3\.5,[\s\S]*?\["boolean", \["feature-state", "hover"\], false\], level === "parcel" \? 4\.0 : 3\.0,[\s\S]*?level === "parcel" \? 1\.2 : 1\.05/);
  assert.match(mapView, /feature-state.*selected/s);
});

test("area transaction references can support a clearly labelled parcel estimate", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const benchmarks = await readProjectFile("src/data/land-price-benchmarks.ts");

  assert.match(route, /DISTRICT_AVERAGE_TRANSACTION_PRICE_RWF_PER_M2/);
  assert.match(route, /land-price-transaction\.tsv/);
  assert.match(benchmarks, /averageTransactionPricePerM2: 36103/);
  assert.match(benchmarks, /averageTransactionPricePerM2: 61499/);
  assert.match(benchmarks, /averageTransactionPricePerM2: 50865/);
  assert.match(benchmarks, /averageTransactionPricePerM2: 4038/);
  assert.match(benchmarks, /averageReferencePricePerM2: 19976/);
  assert.match(benchmarks, /averageReferencePricePerM2: 27914/);
  assert.match(benchmarks, /averageReferencePricePerM2: 28077/);
  assert.match(benchmarks, /averageReferencePricePerM2: 1145/);
  assert.match(mapView, /showLandPriceHeatmap/);
  assert.match(mapView, /average_land_price_per_m2/);
  assert.match(mapView, /LAND_PRICE_RAMP/);
  assert.match(experience, /Estimated land value/);
  assert.match(experience, /estimatedParcelValue/);
  assert.match(experience, /getUnitPriceEstimate\(landPriceRows, selectedArea, true\)/);
  assert.doesNotMatch(experience, /estimatedReferenceBenchmark|calculateParcelAskingPrice/);
  assert.match(mapView, /This map metric is an area-level RWF\/m² reference/);
});

test("the map cannot zoom out past the Rwanda extent and constrains panning", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  assert.match(mapView, /RWANDA_CAMERA_BOUNDS/);
  assert.match(mapView, /maxBounds: RWANDA_CAMERA_BOUNDS/);
  assert.match(mapView, /cameraForBounds\(RWANDA_CAMERA_BOUNDS/);
  assert.match(mapView, /map\.setMinZoom/);
  assert.match(mapView, /updateRwandaZoomFloor\(\)/);
});

test("the map supports a satellite basemap without removing administrative overlays", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(mapView, /SATELLITE_STYLE/);
  assert.match(mapView, /World_Imagery/);
  assert.match(mapView, /Imagery © Esri/);
  assert.match(mapView, /map\.setStyle\(basemapMode === "map"/);
  assert.match(experience, /aria-label="Basemap view"/);
  assert.match(experience, /setBasemapMode\("satellite"\)/);
  assert.match(experience, /setBasemapMode\("map"\)/);
  assert.match(css, /\.basemap-switcher/);
  assert.match(mapView, /openmaptiles: \{/);
  assert.match(mapView, /context-vector-roads/);
  assert.match(mapView, /const requestedLevels: AreaLevel\[\] = AREA_LEVELS\.slice/);
  assert.match(mapView, /map-idle-area-check/);
  assert.match(mapView, /basemap-readiness/);
  assert.match(mapView, /sourceId === "world-imagery"/);
  assert.match(mapView, /map\.isSourceLoaded\("world-imagery"\)/);
  const satelliteStyle = mapView.slice(
    mapView.indexOf("const SATELLITE_STYLE"),
    mapView.indexOf("const HYBRID_STYLE")
  );
  assert.match(satelliteStyle, /World_Imagery/);
  assert.match(satelliteStyle, /https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/\{z\}\/\{y\}\/\{x\}/);
  assert.match(satelliteStyle, /maxzoom: 18/);
  const hybridStyle = mapView.slice(
    mapView.indexOf("const HYBRID_STYLE"),
    mapView.indexOf("// Administrative detail advances")
  );
  assert.match(hybridStyle, /"world-imagery": \{[\s\S]*?maxzoom: 18/);
  assert.match(hybridStyle, /"world-transportation": \{[\s\S]*?maxzoom: 18/);
  assert.doesNotMatch(satelliteStyle, /World_Transportation/);
});

test("the investment workspace exposes six metrics, property scope, and period filters", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  for (const metric of [
    "averageLandPricePerM2",
    "transactionVolume",
    "capitalAppreciation",
    "rentalYield",
    "marketSupply",
    "upcomingSupply"
  ]) {
    assert.match(experience, new RegExp(metric));
  }

  assert.match(experience, /aria-label="Market metric"/);
  assert.match(experience, /aria-label="Property type"/);
  assert.match(experience, /aria-label="Analysis period"/);
  assert.match(experience, /time series is not connected and validated here/i);
  assert.match(experience, /Project register/);
  assert.match(experience, /Project and developer profiles share one directory/);
});

test("area comparison supports an unrestricted mixed set without fabricating unavailable metrics", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(experience, /setComparedAreas/);
  assert.doesNotMatch(experience, /comparedAreas\.length >= 4/);
  assert.match(experience, /Add to comparison/);
  assert.match(experience, /No verified project data/);
  assert.match(experience, /Clear shortlist/);
  assert.match(css, /\.comparison-panel/);
});

test("the source register separates connected boundaries from pending market feeds", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  assert.match(experience, /Market data sources/);
  assert.match(experience, /Administrative boundaries/);
  assert.match(experience, /Land transaction summaries/);
  assert.match(experience, /Average district land prices/);
  assert.match(experience, /Rental yields and house-sale prices/);
  assert.match(experience, /Projects and upcoming supply/);
  assert.match(experience, /https:\/\/data\.gov\.rw\/datasets/);
});

test("the basemap has a documented fallback style", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  assert.match(mapView, /styles\/liberty/);
  assert.match(mapView, /map\.setStyle\(FALLBACK_STYLE_URL\)/);
});

test("Bugesera parcel attributes and administrative fields remain independently readable", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(route, /BUGESERA_PARCEL_FEATURE_LAYER/);
  assert.match(route, /upi,province,district,sector,cell,village,parcel_number,size,area_in_wetland,last_updated_on/);
  assert.match(route, /bugeseraLocationIdsFromUpi/);
  assert.match(route, /parcel_size_m2: numberValue/);
  assert.match(route, /sector_id: locationIds\.sectorId/);
  assert.match(route, /cell_id: locationIds\.cellId/);
  assert.match(route, /reuse permission pending/i);
  assert.match(mapView, /villageIdByCellAndName/);
  assert.match(mapView, /ambiguousVillageKeys/);
  for (const level of ["district", "sector", "cell", "village"]) {
    assert.match(experience, new RegExp("selectedArea\\." + level + "Id"));
  }
  for (const label of ["District", "Sector", "Cell", "Village"]) {
    assert.ok(experience.includes("<span>" + label + "</span>"));
  }
  assert.doesNotMatch(experience, /District \/ ID|Sector \/ ID|Cell \/ ID|Village \/ ID/);
});

test("the UI identifies Kigali parcels without presenting them as proof of ownership", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  assert.match(experience, /Unique parcel identifier \(UPI\)/);
  assert.match(experience, /Verify legal title before a transaction/);
  assert.match(experience, /Bugesera.*parcel polygons are connected/i);
  assert.match(route, /KIGALI_PARCEL_FEATURE_LAYER/);
  assert.match(route, /upi IS NOT NULL/);
  assert.match(route, /parcel_size_m2/);
  assert.match(route, /wetland_area_m2/);
});

test("hydration warning suppression is scoped to the body element", async () => {
  const layout = await readProjectFile("src/app/layout.tsx");
  assert.match(layout, /<body suppressHydrationWarning>/);
});

test("redundant map focus panels are removed while reduced-motion support remains", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");
  assert.doesNotMatch(experience, /map-focus-panel|EXPLORE AREA|PARCEL BOUNDARIES/);
  assert.doesNotMatch(css, /map-focus-panel|focus-button|focus-options/);
  assert.match(experience, /prefers-reduced-motion/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test("MapLibre and GSAP are declared dependencies", async () => {
  const packageJson = JSON.parse(await readProjectFile("package.json"));
  assert.ok(packageJson.dependencies["maplibre-gl"]);
  assert.ok(packageJson.dependencies.gsap);
});


test("MapLibre worker and shared modules are copied to a versioned public path", async () => {
  const packageJson = JSON.parse(await readProjectFile("package.json"));
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const copyScript = await readProjectFile("scripts/copy-maplibre-worker.mjs");

  assert.match(packageJson.scripts.postinstall, /node scripts\/copy-maplibre-worker\.mjs/);
  assert.match(packageJson.scripts.predev, /node scripts\/copy-maplibre-worker\.mjs/);
  assert.match(packageJson.scripts.prebuild, /node scripts\/copy-maplibre-worker\.mjs/);
  assert.match(mapView, /setWorkerUrl/);
  assert.match(mapView, /vendor\/maplibre-gl/);
  assert.match(copyScript, /maplibre-gl-worker\.mjs/);
  assert.match(copyScript, /maplibre-gl-shared\.mjs/);
});


test("the standalone data source register exposes provenance, limitations, and source links", async () => {
  const page = await readProjectFile("src/app/data-sources/page.tsx");
  const css = await readProjectFile("src/app/data-sources/data-sources.module.css");
  const docs = await readProjectFile("docs/DATA_SOURCE_REGISTER.md");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const healthRoute = await readProjectFile("src/app/api/data-sources/health/route.ts");

  assert.match(page, /Kigali administrative boundaries/);
  assert.match(page, /Bugesera cadastral parcels/);
  assert.match(page, /Rwanda Data Sharing Platform/);
  assert.match(page, /Population and housing statistics/);
  assert.match(page, /reuse permission/i);
  assert.match(page, /not proof of ownership/i);
  assert.match(page, /data-status/);
  assert.match(page, /Check live connections/);
  assert.match(page, /Reachable/);
  assert.match(healthRoute, /KIGALI_MASTERPLAN|kigali-administrative/);
  assert.match(healthRoute, /bugesera-cadastral/);
  assert.match(healthRoute, /No licence statement declared in service metadata/);
  assert.match(healthRoute, /X-Data-Check/);
  assert.match(healthRoute, /does not validate coverage/);
  assert.match(css, /\.healthGrid/);
  assert.match(css, /@media \(max-width: 760px\)/);
  assert.match(docs, /DATA_SOURCE_REGISTER|Data source register/);
  assert.match(docs, /approved sharing/);
  assert.match(experience, /href="\/data-sources"/);
});


test("the reference screen audit and map comparison patterns are implemented without invented metrics", async () => {
  const audit = await readProjectFile("docs/REFERENCE_SCREEN_AUDIT.md");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(audit, /Audit of all 18 reference screenshots/);
  assert.ok(audit.includes("Screenshot 2026-10-19 234441.jpg"));
  assert.ok(audit.includes("Screenshot 2026-10-19 235932.jpg"));
  assert.match(audit, /without permission|Do not redistribute/i);
  assert.match(experience, /comparisonSearchResults/);
  assert.match(experience, /comparison-area-search/);
  assert.match(experience, /comparison-selected-chips/);
  assert.match(experience, /Clear all/);
  assert.match(experience, /lowestComparisonPrice/);
  assert.match(experience, /Lowest comparable price per square metre/);
  assert.match(experience, /aria-modal="true"/);
  assert.match(experience, /area-market-grid/);
  assert.match(experience, /Projects in selected area/);
  assert.match(experience, /Not connected/);
  assert.match(experience, /metric-info-panel/);
  assert.match(experience, /activeMetric\.dataStatus/);
  assert.match(experience, /Expected unit/);
  assert.match(css, /comparison-modal-backdrop/);
  assert.match(css, /area-market-card/);
  assert.match(css, /\.metric-info-panel/);
});


test("the market metrics dropdown presents land-first scope, periods and supply definitions", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(experience, /aria-label="Market metrics menu"/);
  assert.match(experience, /aria-label="Property type"/);
  assert.match(experience, /aria-label="Analysis period"/);
  assert.match(experience, /"apartment"/);
  assert.match(experience, /"villa"/);
  assert.match(experience, /Market supply means plots currently available for sale and ready to transact/);
  assert.match(experience, /Upcoming supply covers a future pipeline that is not yet ready/);
  assert.match(experience, /Apartment and villa metrics will become available/);
  assert.match(css, /\.metrics-menu/);
});

test("the original cell-price audit file is preserved while valuation reads the transaction-price snapshot", async () => {
  const source = await readProjectFile("public/land-price-reference.tsv");
  const transactionSource = await readProjectFile("public/land-price-transaction.tsv");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const rows = source.trim().split(/\r?\n/);
  const transactionRows = transactionSource.trim().split(/\r?\n/);

  assert.equal(rows.length, 245);
  assert.equal(rows[0], "PROVINCE\tDISTRICT\tSECTOR\tCELL\tWEIGHTED AVERAGE (RWF/M²)");
  assert.equal(transactionRows.length, 245);
  assert.equal(transactionRows[0], "PROVINCE\tDISTRICT\tSECTOR\tCELL\tWEIGHTED AVERAGE TRANSACTION PRICE (RWF/M²)");
  assert.match(source, /Eastern\tBugesera\tMayange\tKibenga\t6,566/);
  assert.match(transactionSource, /Kigali City\tGasabo\tRemera\tNyarutarama\t218,375/);
  assert.match(experience, /parseLandPriceTransactionPrices/);
  assert.match(experience, /fetch\("\/land-price-transaction\.tsv"\)/);
  assert.match(experience, /conflictingLocations/);
  assert.match(experience, /Conflicting values on source rows/);
  assert.match(experience, /No district average is substituted/);
});

test("developer popup separates developer candidates, agencies and public agent sources", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const developerData = await readProjectFile("src/data/developer-directory.ts");
  const agencyData = await readProjectFile("src/data/real-estate-directory.ts");

  assert.match(experience, /aria-label="Developer and agent directory"/);
  assert.match(experience, /Developers &amp; agents/);
  assert.match(experience, /RWANDA_REAL_ESTATE_AGENCIES/);
  assert.match(experience, /RWANDA_PUBLIC_AGENT_CANDIDATES/);
  assert.match(experience, /UNIFIED_DEVELOPER_DIRECTORY/);
  assert.doesNotMatch(experience, /directory-evidence-note/);
  assert.match(developerData, /https:\/\/delta-rwanda\.com/);
  assert.match(agencyData, /https:\/\/homeland\.rw/);
});


test("developer drawer renders only sourced logo assets and expands public agent candidates without ranking", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const developerData = await readProjectFile("src/data/developer-directory.ts");
  const directoryData = await readProjectFile("src/data/real-estate-directory.ts");

  assert.match(experience, /BrandImage/);
  assert.match(experience, /candidate\.logoUrl/);
  assert.match(experience, /websiteFaviconUrl/);
  assert.match(experience, /loading="lazy"/);
  assert.match(developerData, /https:\/\/delta-rwanda\.com\/assets\/delta-developers/);
  assert.match(developerData, /pbs\.twimg\.com\/profile_images/);
  assert.match(directoryData, /Arstide Yves Horimbere/);
  assert.match(directoryData, /Grace Uwacu/);
  assert.match(directoryData, /Yassin Musabyimana/);
  assert.match(directoryData, /Gustave Niyonkuru/);
  assert.match(directoryData, /IZERE IRAKIZA Aime Johnson/);
  assert.match(experience, /UNIFIED_DEVELOPER_DIRECTORY/);
  assert.doesNotMatch(experience, /directory-evidence-note/);
});


test("official dashboard price snapshots are provisional and separated from reference prices", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const districtSnapshot = await readProjectFile("public/land-price-district-snapshot.tsv");
  const reconciliation = await readProjectFile("public/land-price-reconciliation.tsv");
  const sourceRegister = await readProjectFile("docs/DATA_SOURCE_REGISTER.md");
  const sourceAudit = await readProjectFile("docs/LAND_PRICE_SOURCE_RECONCILIATION.md");

  assert.match(route, /Avg Transaction Price \(m²\)/);
  assert.match(experience, /Snapshot only/);
  assert.match(experience, /Nyarugenge 50,865/);
  assert.match(experience, /Open National Land Dashboard average transaction\/reference prices/);
  assert.match(experience, /Open National Land Dashboard transaction analysis/);
  assert.match(experience, /Open National Land Dashboard ownership/);
  assert.match(experience, /Open National Land Dashboard land use/);

  const districtRows = districtSnapshot.trim().split(/\r?\n/);
  assert.equal(districtRows.length, 5);
  assert.match(districtSnapshot, /Gasabo\t36103/);
  assert.match(districtSnapshot, /Kicukiro\t61499/);
  assert.match(districtSnapshot, /Nyarugenge\t50771/);
  assert.match(districtSnapshot, /Bugesera\t4038/);
  assert.match(districtSnapshot, /Not disclosed in visible source page/);

  const auditRows = reconciliation.trim().split(/\r?\n/);
  assert.equal(auditRows.length, 13);
  assert.match(reconciliation, /Bugesera\tMayange\tKibenga\t6566;10980/);
  assert.match(reconciliation, /Kicukiro\tGahanga\tKagasa\t22236;92377/);
  assert.match(reconciliation, /MALFORMED\t61/);
  assert.match(reconciliation, /MALFORMED\t74/);
  assert.match(reconciliation, /do not average or pick one/);

  for (const url of [
    "https://rwandalanddashboard.lands.rw/",
    "https://rwandalanddashboard.lands.rw/prices",
    "https://rwandalanddashboard.lands.rw/reference",
    "https://rwandalanddashboard.lands.rw/transactions",
    "https://rwandalanddashboard.lands.rw/ownership",
    "https://rwandalanddashboard.lands.rw/land-use"
  ]) {
    assert.ok(sourceRegister.includes(url), `Missing dashboard source link: ${url}`);
  }
  assert.match(sourceAudit, /Nyarugenge figure differs by \*\*94 RWF\/m²\*\*/);
  assert.match(sourceAudit, /observation date of these values is \*\*not confirmed\*\*/);
  assert.match(sourceAudit, /Do not choose the higher value, lower value, mean/);
});


test("Show menu exposes sourced overlays and scopes queries to the active pilot area", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const places = await readProjectFile("src/app/api/geography/places/route.ts");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(experience, /aria-label="Show map overlays"/);
  assert.match(experience, /title: "Landmarks"/);
  assert.match(experience, /title: "Medical & schools"/);
  assert.match(experience, /title: "Transportation"/);
  assert.match(experience, /title: "Nature"/);
  assert.match(experience, /showScope="pilot"/);
  assert.match(experience, /show-toggle-track/);
  assert.match(experience, /title: "Zoning"|showZoning/);
  assert.match(mapView, /show-road-lines/);
  assert.match(mapView, /buildVectorTileOverlayFallback/);
  assert.match(mapView, /show-overlay-vector-fallback/);
  assert.match(mapView, /x-overlay-stage/);
  assert.match(mapView, /upstreamProviderExhausted/);
  assert.match(mapView, /source_type: "openmaptiles-vector-fallback"/);
  assert.match(mapView, /show-poi-circles/);
  assert.match(mapView, /showLayersRef/);
  assert.match(places, /OVERPASS_ENDPOINTS/);
  assert.match(places, /KIGALI_EXTENT/);
  assert.match(places, /BUGESERA_EXTENT/);
  assert.match(places, /getPilotDistrictFeatures/);
  assert.match(places, /clipFeatureToDistricts/);
  assert.match(places, /official pilot district polygons/);
  assert.match(places, /© OpenStreetMap contributors, ODbL/);
  assert.match(css, /\.show-menu/);
});

test("cell selection offers UPI parcel inventory and zoom-to-parcel navigation", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const parcelRoute = await readProjectFile("src/app/api/geography/cell-parcels/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(experience, /Land parcels in/);
  assert.match(experience, /cell-parcels/);
  assert.match(experience, /mapInstance\.fitBounds/);
  assert.match(experience, /parcel\.upi/);
  assert.match(parcelRoute, /returnIdsOnly: "true"/);
  assert.match(parcelRoute, /upi IS NOT NULL/);
  assert.match(parcelRoute, /DEFAULT_PAGE_SIZE/);
  assert.match(parcelRoute, /MAX_PAGE_SIZE/);
  assert.match(parcelRoute, /nextPage/);
  assert.match(parcelRoute, /hasMore/);
  assert.doesNotMatch(parcelRoute, /for \(let offset = 0; offset < selectedIds.length/);
  assert.match(experience, /loadMoreCellParcels/);
  assert.match(experience, /cell-parcel-load-more/);
  assert.match(experience, /cell-parcel-skeleton-list/);
  assert.match(parcelRoute, /returnGeometry: "true"/);
  assert.match(mapView, /const showOutline = index === activeIndex/);
  assert.match(css, /\.cell-parcel-row/);
});

test("transaction volume explains sourced baselines, model caveats, and current Bugesera discrepancy", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(experience, /Bugesera, Kicukiro, Gasabo and Nyarugenge/);
  assert.match(experience, /Transaction types to track/);
  assert.match(experience, /Voluntary sale, succession, expropriation/);
  assert.match(experience, /not proof of price appreciation/);
  assert.match(experience, /TRANSACTION_DASHBOARD_SOURCE/);
  assert.match(experience, /annual district transaction totals for 2023/);
  assert.match(experience, /User-reported Bugesera month-to-date dashboard reading/);
  assert.match(experience, /4,031/);
  assert.match(experience, /reported-current-month-unverified/);
});


test("parcel market estimates remain clearly labelled and never become asking prices", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(experience, /getUnitPriceEstimate\(landPriceRows, selectedArea, true\)/);
  assert.match(experience, /Estimated land value/);
  assert.match(experience, /estimatedParcelValue/);
  assert.doesNotMatch(experience, /calculateParcelAskingPrice/);
  assert.doesNotMatch(mapView, /calculateParcelAskingPrice/);
  assert.match(experience, /Not enough local data/);
  assert.match(experience, /Estimated land value/);
  assert.match(mapView, /No parcel-level transaction series is connected/);
  assert.match(mapView, /Price filters include only source-confirmed asking prices on parcels marked available/);
});

test("Show uses minimal on-off switches for all four place categories and zoning across the pilot", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const zoning = await readProjectFile("src/app/api/geography/zoning/route.ts");

  for (const label of ["Landmarks", "Medical & schools", "Transportation", "Nature", "Zoning"]) {
    assert.match(experience, new RegExp(label.replace(/[.*+?^{}()|[\]\\]/g, "\\$&")));
  }
  assert.match(experience, /showScope="pilot"/);
  assert.match(experience, /show-toggle-track/);
  assert.match(mapView, /showZoning/);
  assert.match(mapView, /\/api\/geography\/zoning\?bbox=/);
  assert.match(mapView, /openmaptiles: \{/);
  assert.match(mapView, /context-vector-schools-health/);
  assert.match(mapView, /context-vector-landmarks/);
  assert.match(mapView, /"government_office"/);
  assert.match(mapView, /"sector_office"/);
  assert.match(mapView, /"courthouse"/);
  assert.match(mapView, /"convention_centre"/);
  assert.match(mapView, /context-vector-transit/);
  assert.match(mapView, /context-vector-parks-fill/);
  assert.match(mapView, /context-vector-water-fill/);
  assert.match(mapView, /applyVectorContextVisibility/);
  assert.match(mapView, /showOverlayScheduleTimer = setTimeout\(\(\) => \{[\s\S]*?void refreshShowOverlays\(\)/);
  assert.match(mapView, /showOverlayScheduleTimer !== null/);
  assert.match(mapView, /applyVectorContextVisibility\(map, showLayersRef\.current\)/);
  assert.match(mapView, /addContextVectorLayers\(\)/);
  assert.match(experience, /useState<MapOverlayCategory\[]>\(\["landmarks"\]\)/);
  assert.match(zoning, /Proposed_Zoning_Plan|MapServer\/117/);
  assert.match(zoning, /Bugesera_DLUP/);
});

test("comparison searches every pilot administrative level and accepts any mixed comparison set", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const search = await readProjectFile("src/app/api/geography/areas/search/route.ts");

  assert.match(search, /layers: \{ district: 4, sector: 5, cell: 6, village: 7 \}/);
  assert.match(search, /layers: \{ district: 2, sector: 4, cell: 3, village: 5 \}/);
  assert.match(search, /returnGeometry: "true"/);
  assert.match(search, /boundsFromGeometry/);
  assert.match(search, /centerFromBounds/);
  assert.match(experience, /setComparedAreas\(\(areas\) => \[\.\.\.areas, item\]\)/);
  assert.doesNotMatch(experience, /comparedAreas\.length >= 4/);
  assert.match(experience, /comparisonKind: "project"/);
  assert.match(experience, /No verified project data/);
  assert.match(experience, /placeholder="District, sector, cell, village, parcel number or UPI"/);
  assert.match(experience, /visibleComparisonSearchResults/);
  assert.match(experience, /Search across all levels\. Add any mix of districts, sectors, cells, villages and parcels to one comparison\./);
});

test("parcel location access prioritizes roads and useful nearby destinations", async () => {
  const route = await readProjectFile("src/app/api/geography/nearby-access/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(route, /type NearbyCategory = "Road access"/);
  assert.match(route, /"Fuel station"/);
  assert.match(route, /"Major development"/);
  assert.match(route, /"Construction site"/);
  assert.match(route, /project\.locationPrecision/);
  assert.match(route, /parcel-upi.*address-coordinate/);
  assert.match(route, /mainRoadClasses = new Set\(\["trunk", "primary", "secondary", "tertiary"\]\)/);
  assert.match(route, /slice\(0, 6\)/);
  assert.match(route, /type NearbyAmenityCategory = Exclude<NearbyCategory, "Road access">/);
  assert.match(route, /function buildContextQuery/);
  assert.match(route, /place.*city.*town/);
  assert.match(route, /aeroway/);
  assert.match(route, /shop.*mall/);
  assert.match(route, /VALHALLA_BASE \+ "\/locate"/);
  assert.doesNotMatch(route, /unclassified\|residential\|living_street\|service/);
  assert.match(route, /routeStatus: "straight-line"/);
  assert.match(route, /Road access is the straight-line distance/);
  assert.match(route, /slice\(0, 2\)/);
  assert.match(route, /nearest mapped main road and up to six nearby destinations/);
  assert.match(experience, /fuel stations, schools, major developments/);
  assert.match(experience, /straight-line/);
  assert.match(experience, /Distance unavailable/);
  assert.match(experience, /Could not retrieve nearby access information/);
  assert.doesNotMatch(experience, /straight-line · driving route unavailable/);
  assert.match(css, /\.parcel-access-panel/);
});

test("transaction indicators distinguish NISR 2023 baselines from the unverified Bugesera month-to-date observation", async () => {
  const data = await readProjectFile("src/data/transaction-benchmarks.ts");
  const route = await readProjectFile("src/app/api/geography/transaction-estimate/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  for (const sourceValue of [
    "annualTransactions2023: 50698",
    "annualTransactions2023: 73377",
    "annualTransactions2023: 40102",
    "annualTransactions2023: 23527",
    "count: 4350",
    "user-reported-unverified"
  ]) assert.ok(data.includes(sourceValue), "missing benchmark datum: " + sourceValue);
  assert.match(route, /returnCountOnly: "true"/);
  assert.match(route, /districtBaseline/);
  assert.match(route, /estimatedShare: share/);
  assert.match(route, /Modelled estimate only, not an official monthly transaction count/);
  assert.match(experience, /Historical baseline: official 2023 annual district transactions ÷ 12/);
  assert.match(experience, /An indexed overview separately showed 4,031/);
});

test("selected-area KPIs have more width and responsive two-column spacing", async () => {
  const css = await readProjectFile("src/app/globals.css");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  assert.match(css, /width: min\(400px, calc\(100% - 36px\)\)/);
  assert.match(css, /\.area-market-grid\s*\{[^}]*align-items: stretch/s);
  assert.match(css, /\.parcel-estimate-card\s*\{/);
  assert.match(experience, /Transaction volume · monthly indicator/);
});


test("map hover and metric bubbles follow the selected indicator at each administrative level", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const metrics = await readProjectFile("src/app/api/geography/metric-bubbles/route.ts");

  assert.match(mapView, /feature-state.*hover/s);
  assert.match(mapView, /#63BECE/);
  assert.match(mapView, /#149DB0/);
  assert.match(mapView, /VILLAGE_ZOOM = 16\.2/);
  assert.match(mapView, /metric-bubbles-circle/);
  assert.match(mapView, /selectedMetricRef/);
  assert.match(experience, /selectedMetric=\{effectiveSelectedMetric\}/);
  assert.match(metrics, /groupByFieldsForStatistics/);
  assert.match(metrics, /parcel-share-model/);
  assert.match(metrics, /not an official sector\/cell\/village transaction count/i);
});

test("comparison search includes cadastral UPI and parcel number", async () => {
  const search = await readProjectFile("src/app/api/geography/areas/search/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(search, /KIGALI_PARCELS/);
  assert.match(search, /BUGESERA_PARCELS/);
  assert.match(search, /async function searchParcels/);
  assert.match(search, /const upiField = chooseField\(fields, \["upi", "unique_parcel_identifier", "uniqueparcelidentifier"\]\)/);
  assert.match(search, /const parcelNumberField = chooseField\(fields, \["parcel_number", "parcelnumber", "parcel_no", "parcelno"\]\)/);
  assert.match(search, /outFields: Array.from\(new Set\(fieldsToReturn\)\)\.join\(","\) \|\| "\*"/);
  assert.match(experience, /Find an area, parcel or UPI/);
  assert.match(experience, /parcel number or UPI/);
  assert.match(experience, /area\.upi/);
  assert.match(experience, /normalizeAreaName\(area\.parcelNumber\)/);
});

test("unavailable appreciation and supply metrics are not fabricated", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(mapView, /A dated historical and current comparable transaction-price series is not connected/);
  assert.match(mapView, /Registered parcel counts are not for-sale supply/);
  assert.match(experience, /Capital appreciation is calculated only when historical and current prices/);
});

test("map price tags use one compact uppercase formatter, preserve zoom hierarchy, and collapse collisions to dots", async () => {
  const formatter = await readProjectFile("src/lib/format-compact-value.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const metricRoute = await readProjectFile("src/app/api/geography/metric-bubbles/route.ts");

  assert.match(formatter, /notation:\s*"compact"/);
  assert.match(formatter, /compactDisplay:\s*"short"/);
  assert.match(formatter, /suffix\.toUpperCase\(\)/);
  assert.match(formatter, /return "—"/);

  assert.match(mapView, /formatCompactValue\(sortValue\)/);
  assert.match(mapView, /ensureMetricPillImage/);
  assert.match(mapView, /"icon-image": \["get", "icon_image"\]/);
  assert.match(mapView, /"icon-allow-overlap": true/);
  assert.match(mapView, /"icon-ignore-placement": true/);
  assert.match(mapView, /findCrowdedMetricLabelIndexes\(collisionBoxes\)/);
  assert.match(mapView, /minimumCrowdedGroupSize = 3/);
  assert.match(mapView, /if \(component\.length >= minimumCrowdedGroupSize\)/);
  assert.match(mapView, /\["get", "show_dot"\], true/);
  assert.match(mapView, /\["!=", \["get", "show_dot"\], true\]/);
  assert.match(mapView, /const fillColor = isSelected/);
  assert.match(mapView, /id: "metric-bubbles-circle"/);
  assert.match(mapView, /"circle-radius": \[\s*"case",\s*\["==", \["get", "show_dot"\], true\],\s*2\.35,\s*3\.2\s*\]/);
  assert.doesNotMatch(mapView, /"circle-radius": \[\s*"case"[\s\S]{0,200}\["interpolate", \["linear"\], \["zoom"\]/);
  assert.match(mapView, /"fill-opacity": level === "parcel"\s*\?\s*0\.006/);
  assert.match(mapView, /level === "parcel"\s*\?\s*"#58AEBB"/);
  assert.match(mapView, /"line-width": \[\s*"case"[\s\S]*?\["boolean", \["feature-state", "selected"\], false\], level === "parcel" \? 3\.0 : 3\.5,[\s\S]*?\["boolean", \["feature-state", "hover"\], false\], level === "parcel" \? 4\.0 : 3\.0,[\s\S]*?level === "parcel" \? 1\.2 : 1\.05/);
  assert.match(mapView, /"line-opacity": \[\s*"case"[\s\S]*?level === "parcel" \? 0\.95 : 0\.92/);
  assert.match(mapView, /"icon-size": \["interpolate", \["linear"\], \["zoom"\], PARCEL_ZOOM, 1, 19, 1, 21, 1\.02\]/);
  assert.match(mapView, /map\.on\("click", "metric-bubbles-parcel-label", selectParcelFromMarker\)/);
  assert.match(mapView, /const requestedLevels: AreaLevel\[\] = AREA_LEVELS\.slice\(0, activeIndex \+ 1\)/);
  assert.match(mapView, /featureViewportVerticalRatio\(map, collections\.village\)/);
  assert.match(mapView, /activeIndex <= AREA_LEVELS\.indexOf\("village"\)/);
  assert.match(mapView, /activeFootprintRatio >= ADMIN_FOOTPRINT_PREFETCH_RATIO/);
  assert.match(mapView, /requestedLevels\.push\(nextLevel\)/);
  assert.match(mapView, /This map metric is an area-level RWF\/m² reference/);
  assert.match(mapView, /No parcel-level transaction series is connected, so no parcel price bubble is shown/);
  assert.doesNotMatch(mapView, /status = "calculated-asking-price"/);
  assert.match(mapView, /properties\.parcel_size_m2/);
  assert.match(mapView, /selectedMetricRef\.current === "averageLandPricePerM2"/);
  assert.match(metricRoute, /formatCompactValue\(value\)/);
});

test("parcel price labels preserve source type, date and evidence limitations", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const areaRoute = await readProjectFile("src/app/api/geography/areas/route.ts");

  for (const kind of [
    "calculated-asking-price",
    "indicative-estimate",
    "confirmed-asking-price",
    "recorded-sale-price",
    "formal-valuation"
  ]) {
    assert.ok(mapView.includes(kind), "missing parcel price type: " + kind);
  }

  assert.match(mapView, /parcel_price_type\?: ParcelPriceType \| null/);
  assert.match(mapView, /parcel_price_value\?: number \| null/);
  assert.match(mapView, /parcel_price_source\?: string \| null/);
  assert.match(mapView, /properties\.parcel_price_source\.trim\(\)\.length > 0/);
  assert.match(mapView, /const parcelMapPrice =/);
  assert.match(experience, /displayedParcelPriceTypeLabel/);
  assert.match(experience, /selectedArea\.parcelPriceDate/);
  assert.match(experience, /selectedArea\.parcelPriceNote/);
  assert.match(experience, /No parcel-specific price evidence/);
  assert.doesNotMatch(experience, /Asking price is calculated as parcel area/);
  assert.doesNotMatch(mapView, /calculateParcelAskingPrice/);
  assert.match(areaRoute, /upi,province,district,sector,cell,village,parcel_number,size,area_in_wetland,last_updated_on/);
  assert.doesNotMatch(areaRoute, /asking_price|recorded_sale_price|formal_valuation/i);
});

test("area price snapshots stay at area level and are not extrapolated to parcels", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(mapView, /function geometryAreaM2\(geometry: Geometry\)/);
  assert.match(mapView, /geometryAreaM2\(feature\.geometry as Geometry\)/);
  assert.match(mapView, /parcelSizeSource/);
  assert.doesNotMatch(mapView, /priceByCell|priceBySector|priceByDistrict/);
  assert.match(experience, /getUnitPriceEstimate\(landPriceRows, selectedArea, true\)/);
  assert.match(experience, /Approx\. area from mapped boundary/);
  assert.match(experience, /Estimated land value/);
  assert.doesNotMatch(experience, /calculateParcelAskingPrice/);
});

test("parcel price markers use district red baseline, brown public assets, charcoal high values and blue selected state", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(mapView, /type PriceMarkerStyle = "market-default" \| "public-asset" \| "high-value"/);
  assert.match(mapView, /promoteId: level === "parcel" \? "upi" : "map_feature_id"/);
  assert.match(mapView, /function withStableAreaFeatureIds\(/);
  assert.match(mapView, /id: stableId/);
  assert.match(mapView, /map_feature_id: stableId/);
  assert.match(mapView, /level \+ "\\|" \+ hierarchy/);
  assert.match(mapView, /withStableAreaFeatureIds\(level, merged\)/);
  assert.match(mapView, /withStableAreaFeatureIds\(result\.level, result\.data\)/);
  assert.match(mapView, /match\?\.properties\?\.map_feature_id/);
  assert.match(mapView, /const id = area\.level === "parcel"\s*\?\s*match\?\.properties\?\.upi/);
  assert.match(mapView, /const featureSelectionId = level === "parcel" \? parcelSelectionId : feature\.id/);
  assert.match(mapView, /const fillColor = isSelected\s*\?\s*\["#2563EB", "#1D4ED8"\]/);
  assert.match(mapView, /markerStyle === "public-asset"\s*\?\s*\["#98612F", "#75451F"\]/);
  assert.match(mapView, /markerStyle === "high-value"\s*\?\s*\["#454B52", "#30363D"\]/);
  assert.match(mapView, /const fillColor = isSelected/);
  assert.match(mapView, /\["==", \["get", "level"\], "parcel"\], "#D41A3A"/);
  assert.ok(mapView.includes('["#D41A3A", "#B8142E"]'));
  assert.doesNotMatch(mapView, /#800000|#660000/);
  assert.match(mapView, /"#9D2932"/);
  assert.match(mapView, /"line-width": \[\s*"case"[\s\S]*?\["boolean", \["feature-state", "selected"\], false\], level === "parcel" \? 3\.0 : 3\.5,[\s\S]*?\["boolean", \["feature-state", "hover"\], false\], level === "parcel" \? 4\.0 : 3\.0,[\s\S]*?level === "parcel" \? 1\.2 : 1\.05/);
  assert.match(mapView, /"#149DB0"/);
  assert.match(mapView, /"feature-state", "hover"/);
  assert.doesNotMatch(mapView, /-glow|line-blur|PARCEL_OUTLINE_CASING_LAYER|parcel-outline-casing/);
  assert.match(mapView, /sortValue >= 1_000_000_000/);
  assert.match(mapView, /isPublicAssetAt\(markerCenter\)/);
  assert.match(mapView, /cachedCollection\.features\.length > 0/);
  assert.match(mapView, /map\.querySourceFeatures\(AREA_LAYERS\[level\]\.source\)/);
  assert.match(mapView, /\["==", \["get", "marker_style"\], "public-asset"\], "#8B5A2B"/);
  assert.match(mapView, /\["==", \["get", "marker_style"\], "high-value"\], "#343A40"/);
  assert.match(mapView, /\["==", \["get", "is_selected"\], true\], "#2563EB"/);
  assert.doesNotMatch(mapView, /clearParcelGlow|handleDocumentPointerMove|handleWindowBlur/);
  assert.match(mapView, /Parcel hover never fills or selects the polygon/);
  assert.match(mapView, /Parcel selection is a click state and remains active/);
  assert.match(mapView, /export function findCrowdedMetricLabelIndexes/);
  assert.match(mapView, /minimumCrowdedGroupSize = 3/);
  assert.match(mapView, /component\.length >= minimumCrowdedGroupSize/);
  assert.match(mapView, /const pillScale = metricPillScaleAtZoom\(map\.getZoom\(\)\)/);
  assert.match(mapView, /const screenPoint = map\.project\(coordinates\)/);
  assert.match(mapView, /show_dot: crowdedLabelIndexes\.has\(featureIndex\)/);
  assert.match(mapView, /map\.on\("zoomend", scheduleRefresh\)/);
  assert.match(mapView, /map\.on\("moveend", scheduleRefresh\)/);
});

test("parcel price markers match the compact reference and combine NEW with price", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.ok(mapView.includes('type PropertyMarketStatus = "available" | "off-market"'));
  assert.ok(mapView.includes("listing_created_at?: string | number | null"));
  assert.ok(mapView.includes("const RECENT_LISTING_WINDOW_MS = 14 * 24 * 60 * 60 * 1000"));
  assert.ok(mapView.includes("function isRecentlyListed(value: unknown"));
  assert.ok(mapView.includes("isNewListing = false"));
  assert.ok(mapView.includes("const bodyHeight = isParcel ? (isNewListing ? 27 : 20) : 22;"));
  assert.ok(mapView.includes("const tailHeight = isParcel ? 5 : 0;"));
  assert.ok(mapView.includes("const width = isParcel ? 39 : Math.max(34, measuredWidth);"));
  assert.ok(mapView.includes('context.fillText("New", width / 2, 7.5, width - 4);'));
  assert.ok(mapView.includes("context.fillText(label, width / 2, 19, width - 4);"));
  assert.ok(mapView.includes('id: "metric-bubbles-parcel-label"'));
  assert.doesNotMatch(mapView, /metric-bubbles-new-badge|metric-new-listing-badge|icon-offset/);
  assert.ok(mapView.includes("is_new_listing: isNewListing"));
  assert.match(mapView, /const isNewListing = hasVerifiedListingDate && sourceMarketStatus === "available"/);
  assert.doesNotMatch(mapView, /demoParcelIsNewListing|demoParcelMarketStatus|isNewListingDemo/);
  assert.ok(mapView.includes('map.on("click", "metric-bubbles-parcel-label", selectParcelFromMarker)'));
  assert.match(mapView, /selectedFeatureHighlightActive = nextFeature !== null/);
  assert.doesNotMatch(mapView, /clearParcelGlow|handleDocumentPointerMove|handleWindowBlur/);
  assert.ok(experience.includes("Sale status not confirmed"));
  assert.ok(mapView.includes("refreshMetricBubblesRef.current?.()"));
  assert.ok(mapView.includes("selectFeatureState(null)"));
  assert.ok(mapView.includes("onAreaSelected(null)"));
});

test("parcel availability is never invented when no verified listing source is connected", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.doesNotMatch(mapView, /demoParcelMarketStatus|demoParcelIsNewListing|isNewListingDemo|parcelIsNewListingDemo|is_new_listing_demo/);
  assert.match(mapView, /const marketStatus = level === "parcel" \? sourceMarketStatus : null/);
  assert.match(mapView, /const parcelMarketStatus = level === "parcel" \? suppliedMarketStatus : null/);
  assert.match(mapView, /const marketStatusSource = sourceMarketStatus \? "source" as const : null/);
  assert.match(mapView, /Verified current listings available to transact are not connected/);
  assert.match(experience, /Sale status not confirmed/);
  assert.match(experience, /Sale status not confirmed; this parcel is not a verified listing/);
  assert.match(css, /\.parcel-market-status-inline-unverified/);
  assert.match(css, /\.parcel-market-status-inline-off-market/);
});

test("parcel outlines use strong active borders without glow or casing above road and zoning overlays", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.doesNotMatch(mapView, /PARCEL_OUTLINE_CASING_LAYER|parcel-outline-casing|-glow|line-blur/);
  assert.match(mapView, /"line-width": \[\s*"case"[\s\S]*?\["boolean", \["feature-state", "selected"\], false\], level === "parcel" \? 3\.0 : 3\.5,[\s\S]*?\["boolean", \["feature-state", "hover"\], false\], level === "parcel" \? 4\.0 : 3\.0,[\s\S]*?level === "parcel" \? 1\.2 : 1\.05/);
  assert.match(mapView, /"#149DB0"/);
  assert.match(mapView, /"fill-opacity": level === "parcel"\s*\?\s*0\.006/);
  assert.match(mapView, /const keepParcelBoundariesAndMarkersAboveContext = \(\) =>/);
  assert.match(mapView, /map\.moveLayer\(layerId\)/);
  assert.match(mapView, /keepParcelBoundariesAndMarkersAboveContext\(\);/);
});

test("parcel detail zoning uses exact cadastral geometry and presents numeric rules without long conditions", async () => {
  const route = await readProjectFile("src/app/api/geography/parcel-zoning/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(route, /Kigali_Parcels_1June2026_for_search\/FeatureServer\/0/);
  assert.match(route, /Masterplan2020_22Apr2026\/MapServer\/117/);
  assert.match(route, /Bugesera_Parcels\/FeatureServer\/0/);
  assert.match(route, /Bugesera_DLUP\/FeatureServer\/0/);
  assert.match(route, /geometry: JSON\.stringify\(parcelGeometry\)/);
  assert.match(route, /geometryType: "esriGeometryPolygon"/);
  assert.match(route, /spatialRel: "esriSpatialRelIntersects"/);
  assert.match(route, /status: zones\.length > 0 \? "found" : "not-covered"/);
  assert.match(mapView, /zoningStatus\?: ParcelZoningStatus/);
  assert.match(experience, /parcel-zoning-summary/);
  assert.match(experience, /<strong>Zoning<\/strong>/);
  assert.match(experience, /parcel-zone-numeric-rule/);
  assert.match(experience, /No zoning designation is mapped for this parcel/);
  assert.doesNotMatch(experience, /ZONING \/ PLANNING DESIGNATION|Planning & restrictions/);
  assert.doesNotMatch(experience, /zone\.condition|zone\.prohibited|zone\.buffer/);
  assert.doesNotMatch(experience, /A zoning map is not a building permit/);
  assert.match(experience, /parcel-zoning\?/);
});

test("parcel API fails fast on upstream gateway outages and bounds the browser probe", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const e2e = await readProjectFile("scripts/e2e-map-parcels.mjs");

  assert.ok(route.includes("isTransientUpstreamFailure"));
  assert.ok(route.includes("ArcGIS layer request failed \\((?:502|503|504)\\)"));
  assert.match(route, /if \(depth >= 2 \|\| area <= 0\.00002\)/);
  assert.match(route, /if \(isTransientUpstreamFailure\)/);
  assert.match(route, /Retrying cadastral parcel GIS tile with smaller bounds/);
  assert.ok(route.includes("Promise.race([fetchPromise, timeoutPromise])"));
  assert.match(route, /ArcGIS layer request timed out after/);
  assert.ok(route.includes("Promise.race([fallbackPromise, timeoutPromise])"));
  assert.ok(route.includes("15_000"));
  assert.match(route, /same viewport is a stable GIS/);
  assert.doesNotMatch(route, /headers: \{ Accept: "application\/json" \},\s*cache: "no-store"/);
  assert.match(route, /vercel-empty-feature-collection/);
  assert.match(route, /const fastFallbackPromise = allowVercelFallback/);
  assert.ok(route.indexOf("const fastFallbackPromise = allowVercelFallback") < route.indexOf("const parcelBudget ="));
  assert.match(route, /const fallback = await fastFallbackPromise/);
  assert.match(route, /const splitBeforeQuery = area > 0\.0003 && depth < 1/);
  assert.match(route, /"X-Parcel-Provider-Warning"/);
  assert.ok(route.includes("15_000"));
  assert.match(route, /requestHost\.endsWith\("\.workers\.dev"\)/);
  assert.match(route, /process\.env\.DEPLOYMENT_PLATFORM === "cloudflare-workers"/);
  assert.ok(route.includes("https://rwanda-land-intelligence.vercel.app"));
  assert.match(route, /if \(fallback\.response\) return fallback\.response/);
  assert.match(route, /"X-Parcel-Fallback-Source"/);
  assert.match(route, /"X-Parcel-Fallback-Status"/);
  assert.match(route, /"X-Parcel-Fallback-Reason"/);
  assert.match(route, /fallbackStatus: fallback\.status/);
  assert.match(route, /source_type !== "cadastral-parcel"/);
  assert.ok(e2e.includes("AbortSignal.timeout(25_000)"));
  assert.ok(e2e.includes('querySourceFeatures("land-parcels")'));
  assert.ok(e2e.includes("avoiding a duplicate GIS request"));
  assert.ok(e2e.includes("fallbackReason: body?.fallbackReason"));
  assert.ok(e2e.includes('responseHeaders["x-parcel-fallback-status"]'));
  assert.ok(e2e.includes('getByRole("button", { name: "Satellite" })'));
  assert.ok(e2e.includes("basemapTileResponses"));
  assert.ok(e2e.includes("imagerySourceLoaded"));
  assert.ok(e2e.includes("status-dot-ready"));
  assert.ok(e2e.includes('level: "cell", startZoom: 15.1, maxZoom: 16.0, waitTimeoutMs: 8_000'));
  assert.ok(e2e.includes("const closeZoomBasemapChecks = []"));
  assert.ok(e2e.includes('testCloseZoomBasemap("satellite", "Satellite"'));
  assert.ok(e2e.includes('testCloseZoomBasemap("hybrid", "Hybrid"'));
  assert.ok(e2e.includes('name: "Map", exact: true'));
  assert.ok(e2e.includes('!map.getSource("world-imagery")'));
  assert.ok(e2e.includes('!map.getSource("world-transportation")'));
  assert.ok(e2e.includes('map.isSourceLoaded("world-imagery")'));
  assert.ok(e2e.includes('statusDot?.classList.contains("status-dot-ready")'));
  assert.ok(e2e.includes("/tile/18/132734/153014"));
  assert.ok(e2e.includes("!sourceState.transportationSourceLoaded"));
  assert.ok(e2e.includes("!transportResponses.some((item) => item.status === 200)"));
  assert.ok(e2e.includes("artifacts/bugesera-satellite-close-zoom.png"));
  assert.ok(e2e.includes("artifacts/bugesera-hybrid-close-zoom.png"));
});

test("the geography API uses build-time transaction rows, not request-time filesystem reads", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const generated = await readProjectFile("src/data/land-price-transaction.generated.ts");
  const generator = await readProjectFile("scripts/generate-land-price-index.mjs");

  assert.doesNotMatch(route, /node:fs\/promises/);
  assert.doesNotMatch(route, /readFile\(join\(process\.cwd\(\), "public"/);
  assert.match(route, /LAND_PRICE_TRANSACTION_ROWS/);
  assert.match(generated, /LAND_PRICE_TRANSACTION_ROWS/);
  assert.match(generator, /public.*land-price-transaction\.tsv/);
  assert.match(generator, /Generated/);
});

test("parcel boundary styling uses a single active-state stroke and does not create a casing layer", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  assert.match(mapView, /"line-width": \[\s*"case"[\s\S]*?\["boolean", \["feature-state", "selected"\], false\], level === "parcel" \? 3\.0 : 3\.5,[\s\S]*?\["boolean", \["feature-state", "hover"\], false\], level === "parcel" \? 4\.0 : 3\.0,[\s\S]*?level === "parcel" \? 1\.2 : 1\.05/);
  assert.doesNotMatch(mapView, /PARCEL_OUTLINE_CASING_LAYER|parcel-outline-casing|-glow|line-blur/);
});

test("global search returns navigable areas, resolves addresses on submit and highlights selected parcels cyan", async () => {
  const search = await readProjectFile("src/app/api/geography/areas/search/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.ok(search.includes("addressOnly"));
  assert.ok(search.includes("OpenStreetMap Nominatim geocoding"));
  assert.ok(search.includes("hierarchyPathWhere"));
  assert.ok(search.includes("orderedParentMappings"));
  assert.ok(search.includes("hierarchySearchTokens"));
  assert.ok(search.includes("administrativeNameQuery"));
  assert.ok(search.includes("searchVillageHierarchy"));
  assert.ok(search.includes("parentCellIds"));
  assert.ok(search.includes("identifierListWhere"));
  assert.ok(search.includes("village_boundary/FeatureServer"));
  assert.ok(search.includes("NISR · Rwanda village boundary polygons (source capture 2012)"));
  assert.ok(search.includes("BUGESERA_NISR_VILLAGE_LAYER"));
  assert.ok(search.includes("GIS layer metadata unavailable"));
  assert.ok(search.includes("const transient = [429, 500, 502, 503, 504].includes(response.status)"));
  assert.ok(search.includes("setTimeout(resolve, 350)"));
  assert.ok(search.includes("RwandaLandIntelligenceMap/administrative-search"));
  assert.ok(search.includes('"User-Agent"'));
  assert.ok(search.includes('cache: "no-store"'));
  assert.ok(search.includes("exactOnly"));
  assert.ok(search.includes("queryLayer(withHierarchy(exactWhere))"));
  assert.ok(search.includes("PILOT_DISTRICTS.has(normalizeDistrictKey(district))"));
  assert.ok(experience.includes("const administrativeResult ="));
  assert.ok(experience.includes("!isFullUpi && !administrativeResult"));
  assert.ok(search.includes("boundsFromGeometry"));
  assert.ok(search.includes("centerFromBounds"));
  assert.ok(search.includes('returnGeometry: "true"'));
  assert.ok(experience.includes("global-area-search-input"));
  assert.ok(experience.includes("/api/geography/areas/search?q="));
  assert.ok(experience.includes("/api/geography/areas/search?addressOnly=1"));
  assert.ok(experience.includes("mapInstance.fitBounds"));
  assert.ok(experience.includes("mapInstance.flyTo"));
  assert.ok(experience.includes("selectedArea={selectedArea}"));
  assert.ok(!experience.includes('href="/contact"'));
  assert.ok(mapView.includes('"#149DB0"'));
  assert.ok(mapView.includes('"#40B5C9"'));
  assert.ok(mapView.includes("selectionSyncRef.current?.(selectedAreaRef.current)"));
  assert.ok(css.includes(".global-area-search-field"));
  assert.ok(css.includes(".global-area-search-results"));
});


test("village zoom defaults to satellite but manual basemap choice remains in control", async () => {
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  assert.match(mapView, /const VILLAGE_ZOOM = 16\.2/);
  assert.match(experience, /mapInstance\.getZoom\(\) >= 16\.2 \? "satellite" : "map"/);
  assert.match(experience, /manualBasemapChoiceRef\.current !== null/);
  assert.match(experience, /manualBasemapChoiceRef\.current = "map"/);
  assert.match(experience, /manualBasemapChoiceRef\.current = "satellite"/);
  assert.match(experience, /manualBasemapChoiceRef\.current = "hybrid"/);
});

test("projects and developers share one linked in-map directory and parcel identity uses an exact UPI", async () => {
  const directory = await readProjectFile("src/data/project-directory.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(directory, /RWANDA_PROJECT_RECORDS/);
  assert.match(directory, /RWANDA_PROJECT_DEVELOPERS/);
  assert.match(directory, /"name": "Inzovu Mall"/);
  assert.match(directory, /"name": "Brilliant Tower"/);
  assert.match(directory, /"name": "Brilliant Tower",[\s\S]*?"district": "Gasabo",[\s\S]*?"sector": "Kimihurura"/);
  assert.match(directory, /"parcelUpi": "1\/02\/08\/03\/681"/);
  assert.match(experience, /projects=\{RWANDA_PROJECT_RECORDS\}/);
  assert.match(experience, /showProjects=\{workspaceMode === "projects" \|\| projectsOpen\}/);
  assert.match(experience, /UNIFIED_DEVELOPER_DIRECTORY/);
  assert.match(experience, /developerIdentityKey\(project\.developer\)/);
  assert.match(experience, /developer\.projectIds\.length/);
  assert.match(experience, /setSelectedProjectDeveloperId\(developer\.id\)/);
  assert.doesNotMatch(experience, /project-directory-footnote|directory-evidence-note|developments · .* developers/);
  assert.match(experience, /projectParcelUpis|selectedParcelProject/);
  assert.match(experience, /selectedParcelProject\.parcelUpi|selectedParcelProject/);
  assert.match(experience, /project-identity-inline/);
  assert.match(experience, /projectDirectoryTab/);
  assert.match(experience, /focusProjectOnMap/);
  assert.doesNotMatch(experience, /Verified project feed not connected/);
  assert.doesNotMatch(experience, /Open projects workspace/);
  assert.doesNotMatch(experience, /Open full developer directory/);
  assert.match(mapView, /project-markers/);
  assert.match(mapView, /project-clusters/);
  assert.match(mapView, /project-marker-circles/);
  assert.match(mapView, /onProjectSelectedRef\.current/);
  assert.match(css, /\.project-record-list/);
  assert.match(css, /\.project-directory-detail/);
  assert.match(css, /\.project-identity-inline/);
  assert.match(experience, /import \{ ProjectReportModal \} from "@\/components\/map\/ProjectReportModal"/);
  assert.match(experience, /<ProjectReportModal[\s\S]*?projectName=\{selectedProject\.name\}/);
  assert.match(experience, /projectDirectoryTab === "projects"/);
  assert.doesNotMatch(experience, /import \{ ProjectReport \}|Valia Deck GitHub repository/);
  assert.match(css, /\.valia-project-report-window/);
  assert.match(css, /\.valia-project-report-scroll/);
});


test("place search is case-insensitive for administrative names and cell parcel lookups", async () => {
  const searchRoute = await readProjectFile("src/app/api/geography/areas/search/route.ts");
  const cellParcelRoute = await readProjectFile("src/app/api/geography/cell-parcels/route.ts");
  const areasRoute = await readProjectFile("src/app/api/geography/areas/route.ts");

  assert.match(searchRoute, /districtName\.toLocaleUpperCase\("en"\)/);
  assert.match(searchRoute, /const escapedUpper = query\.toLocaleUpperCase\("en"\)/);
  assert.match(searchRoute, /UPPER\(" \+ field \+ "\) =/);
  assert.match(searchRoute, /UPPER\(" \+ field \+ "\) LIKE/);
  assert.match(cellParcelRoute, /UPPER\(district\) =/);
  assert.match(cellParcelRoute, /UPPER\(sector\) =/);
  assert.match(cellParcelRoute, /UPPER\(cell\) =/);
  assert.match(areasRoute, /const splitBeforeQuery = area > 0\.0003 && depth < 1/);
  assert.match(areasRoute, /queryArcGisLayer\(\s*provider\.layerUrl,\s*bounds,\s*25,/);
  assert.match(areasRoute, /if \(features\.length >= 25 && depth < 3 && budget\.remaining >= 64/);
  assert.match(areasRoute, /if \(depth >= 2 \|\| area <= 0\.00002\)/);
  assert.match(areasRoute, /Retrying cadastral parcel GIS tile with smaller bounds/);
});


test("directory images are lazy, optimized and have honest visual fallbacks", async () => {
  const imageComponent = await readProjectFile("src/components/directories/BrandImage.tsx");
  const imageRoute = await readProjectFile("src/app/api/images/transform/route.ts");
  const assets = await readProjectFile("src/lib/brand-assets.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const directory = await readProjectFile("src/components/directories/DirectoryLandingPage.tsx");
  const css = await readProjectFile("src/app/globals.css");
  assert.match(imageComponent, /loading="lazy"/);
  assert.match(imageComponent, /decoding="async"/);
  assert.match(imageComponent, /brand-image-skeleton/);
  assert.match(imageComponent, /brand-image-initials/);
  assert.match(imageRoute, /ALLOWED_IMAGE_HOSTS/);
  assert.match(imageRoute, /cf:/);
  assert.match(imageRoute, /format/);
  assert.match(imageRoute, /s-maxage=2592000/);
  assert.match(assets, /optimizedBrandImageUrl/);
  assert.match(experience, /developerBrandImage/);
  assert.match(experience, /visibleProjects/);
  assert.match(experience, /visibleProjectDevelopers/);
  assert.match(directory, /candidateOrganization/);
  assert.match(css, /brand-image-skeleton/);
  assert.match(css, /prefers-reduced-motion/);
});

test("dense parcel viewports retrieve all object-ID pages in bounded concurrent batches", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/route.ts");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");
  assert.match(route, /queryParcelObjectIds/);
  assert.match(route, /queryParcelFeaturesByIds/);
  assert.match(route, /objectIds\?: string/);
  assert.match(route, /batchSize = 100/);
  assert.match(route, /workerCount = Math.min\(4/);
  assert.match(route, /pageOffset: number/);
  assert.match(route, /pageSize: number/);
  assert.match(route, /const objectIds = await queryParcelObjectIds/);
  assert.match(route, /X-Parcel-Next-Offset/);
  assert.match(route, /X-Parcel-Has-More/);
  assert.match(mapView, /while \(hasMorePages\)/);
  assert.match(route, /X-Parcel-Returned-Features/);
});



test("map toolbar and parcel facts use semantic Lucide icons", async () => {
  const packageJson = JSON.parse(await readProjectFile("package.json"));
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.equal(packageJson.dependencies["lucide-react"], "^1.70.0");
  for (const icon of [
    "GitCompareArrows",
    "MapIcon",
    "Satellite",
    "Layers",
    "Search",
    "MapPin",
    "LandPlot",
    "MapPinned",
    "Plus",
    "FileText",
    "Hash",
    "Landmark",
    "Grid",
    "House",
    "Ruler",
    "Waves",
    "CalendarDays"
  ]) {
    assert.ok(experience.includes(icon), "Expected semantic Lucide icon: " + icon);
  }
  assert.match(experience, /from "lucide-react"/);
  assert.doesNotMatch(experience, /PARCEL_FACT_ICON_CONTENT/);
  assert.doesNotMatch(experience, /isAddress \? "⌖"/);
  assert.doesNotMatch(experience, /level === "parcel" \? "▱"/);
  assert.doesNotMatch(experience, /comparison-empty-pin">⌖/);
});

test("project selection opens the five-page study in a draggable, resizable and dockable window", async () => {
  const modal = await readProjectFile("src/components/map/ProjectReportModal.tsx");
  const html = await readProjectFile("public/valia-deck/projects/bwiza-riverside-homes.html");
  const legacyHtml = await readProjectFile("public/valia-deck/index.html");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const css = await readProjectFile("src/app/globals.css");

  assert.match(experience, /<ProjectReportModal/);
  assert.match(experience, /projectName=\{selectedProject\.name\}/);
  assert.match(experience, /onClose=\{\(\) => setSelectedProjectId\(null\)\}/);
  assert.match(experience, /projectDirectoryTab === "projects"/);
  assert.ok(modal.includes('"bwiza-riverside-homes": "/valia-deck/projects/bwiza-riverside-homes.html"'));
  assert.match(legacyHtml, /window\.location\.replace\("\/valia-deck\/projects\/bwiza-riverside-homes\.html"\)/);
  assert.ok(modal.includes('"heza-estate-batsinda-project": "/valia-deck/projects/heza-estate-batsinda-project.html"'));
  assert.ok(modal.includes('"brilliant-tower": "/valia-deck/projects/brilliant-tower.html"'));
  assert.ok(modal.includes('"inzovu-mall": "/valia-deck/projects/inzovu-mall.html"'));
  assert.ok(modal.includes("const deckSrc = projectDecks[projectId] ??"));
  assert.ok(modal.includes("src={deckSrc}"));
  assert.match(modal, /document\.querySelectorAll\("\.page"\)/);
  assert.match(modal, /transform: "scale\(" \+ scale \+ "\)"/);
  assert.match(modal, /onPointerDown=\{handleHeaderPointerDown\}/);
  assert.match(modal, /onPointerMove=\{handleHeaderPointerMove\}/);
  assert.match(modal, /toggleMinimized/);
  assert.match(css, /\.valia-project-report-window/);
  assert.match(css, /left: 18px/);
  assert.match(css, /z-index: 18/);
  assert.match(css, /resize: both/);
  assert.match(css, /valia-project-report-window-minimized/);

  assert.match(html, /@page \{ size: 13\.333in 7\.5in; margin: 0; \}/);
  assert.match(html, /class="page cover(?:\s+[^"]*)?"/);
  assert.match(html, /class="page p2(?:\s+[^"]*)?"/);
  assert.match(html, /class="page p3(?:\s+[^"]*)?"/);
  assert.match(html, /class="page p4(?:\s+[^"]*)?"/);
  assert.match(html, /class="page p5(?:\s+[^"]*)?"/);
  assert.equal((html.match(/class="page /g) ?? []).length, 5);

  const cover = html.slice(0, html.indexOf('<div class="page p2'));
  assert.match(cover, /class="project-name">Bwiza Riverside Homes<\/div>/);
  assert.match(cover, /class="locality">NYARUGENGE DISTRICT<\/div>/);
  assert.match(html, /BWIZA RIVERSIDE HOMES MASTER PLAN/);
  assert.match(html, /NYARUGENGE DISTRICT/);
  assert.doesNotMatch(html, /GIZA/i);
  assert.match(html, /\.bwiza-p2 \.col-right \{ flex:0 0 3\.05in/);
  assert.match(html, /\.bwiza-p3 \.col-map \{ flex:0 0 3\.3in/);
  assert.match(html, /\.bwiza-p4 \.col-right \{ flex:0 0 2\.95in/);
  assert.match(html, /\.bwiza-p5 \.mall-col \{ flex:0 0 6\.9in/);
  assert.match(cover, /font-size: 52pt/);
  assert.match(cover, /font-size: 12pt/);
  assert.equal((cover.match(/<div class="icon-badge"><img src="data:image\/png;base64,/g) ?? []).length, 4);
  assert.match(cover, /class="stat-value">247<\/div>/);
  assert.match(cover, /Total residences across 1, 2, 3 &amp; 4-bedroom collections/);
  assert.match(cover, /class="stat-value">10 meters<\/div>/);
  assert.match(cover, /Ground floor and first floor/);
  assert.match(cover, /class="stat-value">2 nearby bus stops<\/div>/);
  assert.match(cover, /Serving the district, moments from the Iconic Station/);
  assert.match(cover, /class="stat-value">Q4 2024<\/div>/);
  assert.match(cover, /class="stat-label">Phase I completion<\/div>/);
  assert.match(cover, /class="label">STARTING FROM<\/div>/);
});

test("full UPI search uses exact cadastral lookup and does not fall through to address geocoding", async () => {
  const route = await readProjectFile("src/app/api/geography/areas/search/route.ts");
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(route, /function canonicalFullUpi\(value: string\): string \| null/);
  assert.match(route, /normalized\.split\(\/\[/);
  assert.match(route, /return parts\.length === 5 \? parts\.join\("\/"\) : null/);
  assert.match(route, /if \(fullUpiQuery\) \{[\s\S]*?searchParcels\(source\.id, source\.parcelUrl, fullUpiQuery\)/);
  assert.match(route, /exact UPI search is incomplete because one or more cadastral sources are unavailable/);
  assert.match(route, /No matching parcel UPI was found in the connected Kigali and Bugesera pilot cadastral layers/);
  assert.match(route, /conditions\.push\(upiField \+ " = '" \+ upiLookup \+ "'"\)/);

  const exactLookup = route.slice(
    route.indexOf("if (fullUpiQuery) {"),
    route.indexOf("const hierarchyPathTokens = query")
  );
  assert.doesNotMatch(exactLookup, /searchLayer\(/);
  assert.doesNotMatch(exactLookup, /ADMIN_MAP_SOURCES/);
  assert.match(experience, /function isFullUpiQuery\(value: string\): boolean/);
  assert.match(experience, /isFullUpiQuery\(query\)/);
  assert.match(experience, /isFullUpiQuery\(globalSearch\)/);
  assert.match(experience, /globalSearchResults\.length === 0 && !isFullUpi/);
  assert.match(experience, /No matching parcel UPI was found in the connected cadastral sources/);
});

test("Cloudflare CLI and Vite plugin use compatible Build Output versions", async () => {
  const packageJson = JSON.parse(await readProjectFile("package.json"));

  // cf 1.0.0-rc.0 requires Build Output from Cloudflare Vite plugin 2.0.0-rc.0 or newer.
  // Pin both packages to the same release channel; floating "latest" and "beta"
  // tags can silently combine incompatible Build Output generations.
  assert.equal(packageJson.devDependencies.cf, "1.0.0-rc.0");
  assert.equal(packageJson.devDependencies["@cloudflare/vite-plugin"], "2.0.0-rc.0");
  assert.equal(packageJson.scripts["deploy:vinext"], "vinext-cloudflare deploy");
});

test("map search accepts equivalent full-UPI separator formats", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const helperStart = experience.indexOf("function isFullUpiQuery");
  const helperEnd = experience.indexOf("\n}\n", helperStart);
  assert.notEqual(helperStart, -1);
  assert.notEqual(helperEnd, -1);

  const helper = experience.slice(helperStart, helperEnd);
  const literal = helper.match(/return (\/.*\/)\.test\(normalized\)/)?.[1];
  assert.ok(literal, "the shared UPI helper must contain one explicit validation pattern");
  const expression = new RegExp(literal.slice(1, literal.lastIndexOf("/")));

  for (const value of [
    "1/03/01/04/7509",
    "1.03.01.04.7509",
    "1-03-01-04-7509",
    "1 03 01 04 7509",
    "1 / 03 / 01 / 04 / 7509"
  ]) {
    assert.equal(expression.test(value.trim()), true, value + " should be treated as a full UPI");
  }

  for (const value of ["1/03/01/04", "1/03/01/04/7509 extra", "Bugesera"]) {
    assert.equal(expression.test(value.trim()), false, value + " should not be treated as a full UPI");
  }
});

test("the project research register contains unique identifiers", async () => {
  const source = await readProjectFile("src/data/project-directory.ts");
  const start = source.indexOf("export const RWANDA_PROJECT_RECORDS");
  const end = source.indexOf("export const RWANDA_PROJECT_DEVELOPERS", start);
  assert.notEqual(start, -1, "project records declaration must exist");
  assert.notEqual(end, -1, "project developers declaration must exist");
  const projectSource = source.slice(start, end);
  const ids = [...projectSource.matchAll(/"id":\s*"([^"]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length > 0, "project register must contain records");
  assert.equal(new Set(ids).size, ids.length, "project IDs must be unique");
  assert.equal(ids.filter((id) => id === "masaka-views-eco-estate").length, 1);
});

test("the generic project fallback uses source-aware image and map precision", async () => {
  const profile = await readProjectFile("public/valia-deck/projects/project-profile.html");
  const access = await readProjectFile("public/valia-deck/project-access.js");
  const modal = await readProjectFile("src/components/map/ProjectReportModal.tsx");
  const mapExperience = await readProjectFile("src/components/map/MapExperience.tsx");
  const standard = JSON.parse(await readProjectFile("public/valia-deck/report-standard.json"));

  assert.match(profile, /data-report-page="profile"/);
  assert.match(profile, /data-report-page="scope"/);
  assert.match(profile, /data-report-page="delivery"/);
  assert.match(profile, /data-report-page="market"/);
  assert.match(profile, /data-report-page="location"/);
  assert.match(profile, /project image not yet attached/i);
  assert.match(profile, /const exactPin = isPreciseProjectLocation/);
  assert.match(profile, /Area context only/);
  assert.match(profile, /mountProjectNearbyAccess/);
  assert.match(access, /if \(!isPreciseProjectLocation\(location\)\)/);
  assert.match(access, /address-coordinate/);
  assert.match(access, /parcel-upi/);
  assert.match(access, /RWANDA_BOUNDS/);
  assert.match(access, /latitude >= RWANDA_BOUNDS\.south/);
  assert.match(access, /longitude <= RWANDA_BOUNDS\.east/);
  assert.match(profile, /safeUrl/);
  assert.match(profile, /sourceList/);
  assert.match(profile, /categoryIsCommercial/);
  assert.match(profile, /categoryIsResidential/);
  assert.match(profile, /residentialMixRow.style.display = "none"/);
  assert.match(profile, /commercialMixRow.style.display = "none"/);

  for (const field of ["projectId", "owner", "landLabel", "unitsLabel", "parcelUpi", "latitude", "longitude", "imageUrl", "locationPrecision", "secondarySource", "thirdSource", "latestStatusSource"]) {
    assert.ok(modal.includes(field), "generic report URL must carry " + field);
  }
  assert.ok(mapExperience.includes("city={selectedProject.city ?? null}"));
  assert.ok(modal.includes("city: city ?? \"\""));
  assert.ok(profile.includes("const isKigaliDistrict = [\"gasabo\", \"kicukiro\", \"nyarugenge\"]"));
  assert.ok(profile.includes("const areaCity = city || (isKigaliDistrict ? \"Kigali City\" : \"\")"));
  assert.ok(profile.includes('const areaQuery = localAreaParts.length ? localAreaParts.concat("Rwanda").join(" ") : "";'));
  assert.ok(mapExperience.includes("owner={selectedProject.owner}"));
  assert.ok(mapExperience.includes("imageUrl={selectedProject.imageUrl}"));
  assert.ok(mapExperience.includes("latitude={selectedProject.latitude}"));
  assert.ok(mapExperience.includes("locationPrecision={selectedProject.locationPrecision}"));
  assert.ok(standard.genericFallbackRules.some((rule) => rule.includes("exact project pin")));
  assert.ok(standard.genericFallbackRules.some((rule) => rule.includes("administrative-area search map")));
});

test("all project reports use the shared five-page reporting sequence", async () => {
  const expectedPages = ["profile", "scope", "delivery", "market", "location"];
  const reportPaths = [
    "public/valia-deck/projects/bwiza-riverside-homes.html",
    "public/valia-deck/projects/heza-estate-batsinda-project.html",
    "public/valia-deck/projects/masaka-views-eco-estate.html",
    "public/valia-deck/projects/rugarama-park-estate.html",
    "public/valia-deck/projects/project-profile.html",
    "public/valia-deck/projects/project-report-template.html",
    "public/valia-deck/projects/brilliant-tower.html",
    "public/valia-deck/projects/inzovu-mall.html"
  ];

  for (const path of reportPaths) {
    const html = await readProjectFile(path);
    const pages = [...html.matchAll(/data-report-page="(profile|scope|delivery|market|location)"/g)]
      .map((match) => match[1]);
    assert.deepEqual(pages, expectedPages, path + " must preserve the standard page order");
    assert.ok(html.includes('href="../report-system.css"'), path + " must load the shared report stylesheet");
  }

  const standard = JSON.parse(await readProjectFile("public/valia-deck/report-standard.json"));
  assert.deepEqual(standard.requiredPages.map((page) => page.key), expectedPages);
  assert.deepEqual(Object.keys(standard.assetProfiles).sort(), ["commercial", "mixedUse", "residential"]);
  assert.equal(standard.standardVersion, 4);
  assert.ok(standard.visualRules.length >= 4);

  const brilliant = await readProjectFile("public/valia-deck/projects/brilliant-tower.html");
  assert.match(brilliant, /data-report-page="profile" data-report-type="commercial"/);
  assert.match(brilliant, /14,886 m²/);
  assert.match(brilliant, /40\+ units/);
  assert.match(brilliant, /210–1,040 m²/);
  assert.match(brilliant, /RWF 32,000/);
  assert.match(brilliant, /RWF 33,850/);
  assert.match(brilliant, /RWF 22,400/);
  assert.match(brilliant, /RWF 21,750/);
  assert.match(brilliant, /billing period in current listing/i);
  assert.doesNotMatch(brilliant, /\+48\.7%/);
  assert.match(brilliant, /permanent Kimihurura campus is under construction/i);
  assert.doesNotMatch(brilliant, /University of Kigali<\/b><span>[^<]*0\.2 km/i);
  assert.match(brilliant, /fully delivered/i);
  assert.match(brilliant, /developer-reported completion status/i);
  assert.match(brilliant, /fully delivered/i);
  assert.match(brilliant, /G\+12/);
  assert.match(brilliant, /building height in metres/i);
  assert.match(brilliant, /booking, occupancy and height/i);
  assert.doesNotMatch(brilliant, /bedrooms?/i);

  const inzovu = await readProjectFile("public/valia-deck/projects/inzovu-mall.html");
  assert.match(inzovu, /data-report-page="profile" data-report-type="commercial"/);
  assert.match(inzovu, /29,000 m²/);
  assert.match(inzovu, /95 rooms/);
  assert.match(inzovu, /9,000\+ m²/);
  assert.match(inzovu, /Q1 2027/);
  assert.match(inzovu, /RWF 36,750/);
  assert.match(inzovu, /RWF 32,000/);
  assert.match(inzovu, /6,600 m²/);
  assert.match(inzovu, /660 m²/);
  assert.match(inzovu, /6,939 m²/);
  assert.match(inzovu, /5,099 m²/);
  assert.match(inzovu, /10,247 m²/);
  assert.match(inzovu, /3,724 m²/);
  assert.match(inzovu, /10,157 m²/);
  assert.match(inzovu, /G\+9/);
  assert.match(inzovu, /G\+8/);
  assert.match(inzovu, /billing cycle/i);
  assert.match(inzovu, /whole-project market value is not published/i);
  assert.match(inzovu, /Office \/ commercial reference/);
  assert.match(inzovu, /University of Kigali/);
  assert.match(inzovu, /dedicated bus stop immediately outside the mall/i);
  assert.doesNotMatch(inzovu, /<th>Bedrooms?<\/th>/i);

  const masaka = await readProjectFile("public/valia-deck/projects/masaka-views-eco-estate.html");
  assert.match(masaka, /USD \/ m²/);
  assert.match(masaka, /USD 617\/m²/);
  assert.match(masaka, /RWF 5,000 per person/);
  assert.match(masaka, /not a home reservation deposit/i);
  assert.match(masaka, /382 reported/);
  assert.match(masaka, /302 \+ 51 \+ 33 = 386/);
  assert.match(masaka, /302 \+ 51 \+ 57 = 410/);
  assert.match(masaka, /unit breakdowns conflict/i);

  const heza = await readProjectFile("public/valia-deck/projects/heza-estate-batsinda-project.html");
  assert.match(heza, /heza-estate-batsinda-project/);
  assert.match(heza, /four-storey apartment blocks/i);

  const rugarama = await readProjectFile("public/valia-deck/projects/rugarama-park-estate.html");
  assert.match(rugarama, /rugarama-park-estate/);
  assert.match(rugarama, /not evidence of completed buildings/i);
  assert.match(rugarama, /2,700 homes/);
  assert.match(rugarama, /32.9 hectares/);
  assert.match(rugarama, /9 hectares/);
  assert.match(rugarama, /18 structures/);
  assert.match(rugarama, /USD 50 million/);
  assert.match(rugarama, /14,000 residents/);
  assert.match(rugarama, /amicable ending/i);
});
