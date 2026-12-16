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

test("buyer checks mount the compact native home-loan calculator without a nested website", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  const styles = await read("src/components/map/taiseel-home-loans.module.css");
  assert.match(experience, /<TaiseelHomeLoans\s/);
  assert.match(experience, /listingPriceRwf=\{homeLoanListingPriceRwf\}/);
  assert.match(experience, /import \{ TaiseelHomeLoans \}/);
  assert.doesNotMatch(experience, /TaiseelHomeLoansEmbed|ParcelPropertyTax/);
  assert.doesNotMatch(component, /<iframe|src="\/taiseel-home-loans\.html"/);
  assert.match(component, /function formView|modal === "form"/);
  assert.match(component, /function submitForm/);
  assert.match(component, /function resView|modal === "result"/);
  assert.match(component, /type="range"|type=\"range\"/);
  assert.match(component, /Compare down payment options/);
  assert.match(component, /listingPriceRwf/);
  assert.match(component, /estimatedPriceRwf/);
  assert.match(component, /priceReferenceRwf = hasListingPrice/);
  assert.match(component, /priceReferenceLabel = hasListingPrice \? "List price" : "Estimated price"/);
  assert.match(component, /currentOfferPriceRwf = priceReferenceRwf/);
  assert.doesNotMatch(component, /const LIST_PRICE =/);
  assert.match(experience, /linkedBuyerListing\?\.listingType === "sale"/);
  assert.match(experience, /homeLoanListingPriceRwf/);
  assert.match(experience, /estimatedPriceRwf=\{estimatedParcelValue\}/);
  assert.match(styles, /font-size: 12px/);
  assert.match(styles, /font-size: 10px/);
  assert.match(styles, /--surface|var\(--surface\)/);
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
