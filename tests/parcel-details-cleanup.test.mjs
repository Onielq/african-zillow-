import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFile(join(root, path), "utf8");

test("GIS null sentinels are discarded instead of rendered as zoning conditions", async () => {
  const route = await read("src/app/api/geography/parcel-zoning/route.ts");
  assert.match(route, /null\|undefined\|<null>\|n\\\/a/);
  assert.match(route, /if \(.*\) continue/);
});

test("parcel details keep wetland zoning in planning restrictions without a duplicate overlay row", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const route = await read("src/app/api/geography/parcel-zoning/route.ts");
  assert.match(experience, /parcel-buyer-checks/);
  assert.match(experience, /buyer-check-available/);
  assert.match(experience, /buyer-check-unverified/);
  assert.match(experience, /Wetland overlay/);
  assert.doesNotMatch(experience, /Weather overlay/);
  assert.match(route, /KIGALI_WETLAND_LAYER/);
  assert.match(route, /MapServer\/106/);
  assert.match(route, /wet_name/);
  assert.match(route, /planningPayloads\.flatMap/);
  assert.match(experience, /Estimated land value/);
});

test("nearby access includes main roads, fuel stations and only precise project locations", async () => {
  const route = await read("src/app/api/geography/nearby-access/route.ts");
  assert.match(route, /Fuel station/);
  assert.match(route, /Major development/);
  assert.match(route, /project\.locationPrecision/);
  assert.match(route, /parcel-upi.*address-coordinate/);
  assert.match(route, /getNearestArcGisMainRoad/);
  assert.match(route, /NEARBY_ARCGIS\.health/);
  assert.match(route, /NEARBY_ARCGIS\.fuel/);
  assert.match(route, /essentialCategories/);
  assert.match(route, /\.slice\(0, 6\)/);
  assert.match(route, /routeStatus: "straight-line"/);
});

test("parcel viewport boundaries are paginated without a single-response cap", async () => {
  const route = await read("src/app/api/geography/areas/route.ts");
  const mapView = await read("src/components/map/MapView.tsx");
  assert.match(route, /parcelBudget = \{ remaining: pageSize \}/);
  assert.match(route, /queryParcelObjectIds/);
  assert.match(route, /X-Parcel-Next-Offset/);
  assert.match(route, /X-Parcel-Has-More/);
  assert.match(mapView, /while \(hasMorePages\)/);
  assert.match(mapView, /parcel-api-page/);
  assert.match(mapView, /uniqueParcelFeatures/);
  assert.match(mapView, /feature\.properties\?\.upi/);
});

test("buyer checks use a parcel-linked Rwanda property tax estimator and RRA rules", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const component = await read("src/components/map/ParcelPropertyTax.tsx");
  const rules = await read("src/lib/rwanda-property-tax.ts");
  assert.match(experience, /<ParcelPropertyTax/);
  assert.ok(component.includes("31 December"));
  assert.ok(component.includes('useState<ParcelPropertyUse | "">("");'));
  assert.ok(component.includes("Confirm the cadastral area before relying on this tax estimate"));
  assert.ok(experience.includes("parcelAreaSource={selectedArea.parcelSizeSource"));
  assert.ok(component.includes("RRA property tax rules"));
  assert.ok(component.includes("Rwanda tax rates and exemptions"));
  assert.ok(component.includes("0.5% of assessed market value"));
  assert.ok(component.includes("0.25%"));
  assert.ok(component.includes("0.3% of assessed market value"));
  assert.ok(component.includes("0.1% of assessed market value"));
  assert.ok(component.includes("20,000 m²"));
  assert.ok(component.includes("not connected to a live district-rate feed"));
  assert.match(rules, /MAX_LAND_TAX_RATE_RWF_PER_M2 = 80/);
  assert.match(rules, /AGRICULTURAL_EXEMPT_AREA_M2 = 20_000/);
  assert.match(rules, /areaM2 - agriculturalAreaExemptedM2/);
  assert.match(rules, /return 0\.0025/);
  assert.match(rules, /return 0\.001/);
  assert.match(rules, /totalMarketValueRwf \* rate/);
});

test("address search is limited to the four supported Rwanda pilot districts", async () => {
  const route = await read("src/app/api/geography/areas/search/route.ts");
  const experience = await read("src/components/map/MapExperience.tsx");
  assert.match(route, /PILOT_DISTRICTS = new Set\(\["gasabo", "kicukiro", "nyarugenge", "bugesera"\]\)/);
  assert.match(route, /countrycodes", "rw"/);
  assert.match(route, /if \(!districtKey\) return \[\]/);
  assert.match(route, /district,/);
  assert.match(experience, /\.district \+ " District · " \+/);
});
