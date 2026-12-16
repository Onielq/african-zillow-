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
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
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
  assert.ok(component.includes("Estimated land value (parcel only)"));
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

test("buyer checks connect offer insights and payment estimates to Rwanda parcel data", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  const styles = await read("src/components/map/taiseel-home-loans.module.css");
  assert.match(experience, /<TaiseelHomeLoans\s/);
  assert.match(experience, /listingPriceRwf=\{homeLoanListingPriceRwf\}/);
  assert.match(experience, /estimatedPriceRwf=\{estimatedParcelValue\}/);
  assert.match(experience, /parcelAreaSqm=\{selectedArea\.parcelSizeM2 \?\? null\}/);
  assert.match(experience, /propertyType=\{linkedBuyerListing\?\.propertyType \?\? "land"\}/);
  assert.match(experience, /districtName=\{selectedArea\.district\}/);
  assert.match(experience, /sectorName=\{selectedArea\.sector\}/);
  assert.match(experience, /cellName=\{selectedArea\.cell\}/);
  assert.match(experience, /villageName=\{selectedArea\.village\}/);
  assert.match(experience, /propertyAddress=\{linkedBuyerListing\?\.address \?\? null\}/);
  assert.match(experience, /zoningDescription=\{\(selectedArea\.zoning \?\? \[\]\)/);
  assert.match(component, /function monthlyLoanPayment/);
  assert.match(component, /priceReferenceRwf = hasListingPrice/);
  assert.match(component, /priceReferenceLabel = hasListingPrice/);
  assert.match(component, /priceReferenceRwf - effectiveDownPaymentRwf/);
  assert.match(component, /monthlyLoanPayment\(/);
  assert.match(component, /LAND_TAX_MAX_RWF_PER_SQM = 80/);
  assert.match(component, /taxableLandArea \* LAND_TAX_MAX_RWF_PER_SQM/);
  assert.match(component, /parcelLocation/);
  assert.match(component, /District Council or City of Kigali/);
  assert.match(component, /first 20,000 m²/);
  assert.doesNotMatch(component, /KIGALI_CITY_DISTRICTS|SATELLITE_AND_SECONDARY_CITY_DISTRICTS|monthlyMinRwf|monthlyMaxRwf|formatRwfRange/);
  assert.match(component, /insuranceMonthlyRwf = 0/);
  assert.match(component, /monthlyTaxKnown/);
  assert.match(component, /Tax estimate needed/);
  assert.match(component, /Estimated land value \\(parcel only\\)/);
  assert.match(component, /monthlyTotalRwf === null \? "Not available" : formatRwf\(monthlyTotalRwf\) \+ "\/mo"/);
  assert.doesNotMatch(component, /taxLocationLabel|Estimated price · parcel land only/);
  assert.match(component, /BNR_WEIGHTED_AVERAGE_LENDING_RATE = 15\.87/);
  assert.match(component, /0\.005/);
  assert.match(component, /0\.003/);
  assert.match(component, /0\.001/);
  assert.match(component, /residentialFloors/);
  assert.match(component, /4\+.*0\.1%/);
  assert.match(component, /3 floors.*0\.25%/);
  assert.match(component, /Compare down payment options/);
  assert.match(component, /Rwanda Revenue Authority/);
  assert.doesNotMatch(component, /<iframe|NMLS|Arizona|439900|FX =|1460|Over 90% chance|Zestimate®|3 days on market/);
  assert.doesNotMatch(experience, /TaiseelHomeLoansEmbed|ParcelPropertyTax/);
  assert.match(styles, /font-size: 12px/);
  assert.match(styles, /font-size: 10px/);
  assert.match(styles, /--surface|var\(--surface\)/);
  assert.match(styles, /taxToggle/);
  assert.match(styles, /taxSource/);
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
