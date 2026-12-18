import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

test("parcel zoning is a separate numeric panel while the official wetland layer remains connected", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const route = await read("src/app/api/geography/parcel-zoning/route.ts");
  assert.match(experience, /parcel-buyer-checks/);
  assert.match(experience, /buyer-check-available/);
  assert.match(experience, /buyer-check-unverified/);
  assert.match(experience, /parcel-zoning-summary/);
  assert.match(experience, /KIGALI_ZONE_PLOT_RULES/);
  assert.match(experience, /Maximum plot 100 m² \(single-family\) \/ 150 m² \(rowhousing\)/);
  assert.doesNotMatch(experience, /Planning & restrictions/);
  assert.doesNotMatch(experience, /A zoning map is not a building permit/);
  assert.doesNotMatch(experience, /<b>Conditions<\/b>|<b>Prohibited<\/b>|<b>Buffer \/ setback<\/b>/);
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

test("buyer checks load the supplied Offer Insights and BuyAbility HTML byte-for-byte", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  const source = await read("public/taiseel-affordability-offer-insights.html");

  assert.ok(experience.includes("<TaiseelHomeLoans"));
  assert.ok(experience.includes("listingPriceRwf={homeLoanListingPriceRwf}"));
  assert.ok(experience.includes("estimatedPriceRwf={estimatedParcelValue}"));
  assert.ok(component.includes("<iframe"));
  assert.ok(component.includes('src="/taiseel-affordability-offer-insights.html"'));
  assert.equal(
    createHash("sha256").update(source).digest("hex"),
    "5b71319899ed53e91f45f78d317974b300b70fedac83c352fd26b198434cca93"
  );
  assert.ok(source.includes('id="pills"'));
  assert.ok(source.includes('id="accs"'));
});

test("BuyAbility keeps the supplied source calculation model unchanged", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  assert.ok(source.includes("const MAX_DTI=.5,TARGET_SHARE=.28"));
  assert.ok(source.includes("Below 580':9.4"));
  assert.ok(source.includes("Math.pow(1+r,-360)"));
  assert.ok(source.includes("MIN_DOWN=2190000"));
  assert.ok(source.includes("PMI_RATE=.0086"));
});

test("supplied BuyAbility inputs keep their original blur and keyboard handlers", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  assert.ok(source.includes("['fIn','fDn','fDb'].forEach"));
  assert.ok(source.includes("el.onblur="));
  assert.ok(source.includes("['iT','iD'].forEach"));
  assert.ok(source.includes("document.addEventListener('keydown'"));
  assert.ok(source.includes("const LIVE=new Set("));
});

test("supplied BuyAbility keeps its original grouped-number input parser", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  assert.ok(source.includes("num=s=>+String(s).replace("));
  assert.ok(source.includes("replace(/^0+(?=\\d)/,'')"));
});

test("Offer Insights retains the offer strengths and thresholds from the supplied HTML", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  assert.ok(source.includes("Strong:[438000,null"));
  assert.ok(source.includes("Competitive:[433000,438000"));
  assert.ok(source.includes("Moderate:[427000,433000"));
  assert.ok(source.includes("Weak:[null,427000"));
  assert.ok(source.includes("Over 90% chance of a winning offer"));
  assert.ok(source.includes("70% to 90% chance of a winning offer"));
});

test("Offer Insights preserves the supplied reference labels and market card", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  for (const label of ["Buyers market", "3 days on market", "Zestimate", "Zillow Home Loans", "NMLS #10287"]) {
    assert.ok(source.includes(label), `missing supplied reference label: ${label}`);
  }
});

test("the supplied tax model receives parcel-specific property details", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.ok(source.includes("window.setParcel=p=>{Object.assign(PROP,p)"));
  assert.ok(source.includes("PROP.type==='land'"));
  assert.ok(source.includes("PROP.use==='agricultural'"));
  assert.ok(component.includes('type: isBuilding ? "home" : "land"'));
  assert.ok(component.includes("sqm: parcelAreaSqm"));
  assert.ok(component.includes("district: districtName"));
  assert.ok(component.includes("use,"));
});

test("supplied BuyAbility form, result modal and six payment accordions remain present", async () => {
  const source = await read("public/taiseel-affordability-offer-insights.html");
  for (const id of ["mb", "mb2", "pills", "cust", "cmp", "accs", "rg", "pq"]) {
    assert.ok(source.includes(`id="${id}"`), `missing supplied element id: ${id}`);
  }
  for (const label of ["Principal & interest", "Mortgage insurance", "Property taxes", "Home insurance", "HOA fees", "Utilities"]) {
    assert.ok(source.includes(label), `missing supplied payment category: ${label}`);
  }
  assert.ok(source.includes("function formView()"));
  assert.ok(source.includes("function resView()"));
});

test("the selected parcel district and zoning flow into the supplied parcel hook", async () => {
  const experience = await read("src/components/map/MapExperience.tsx");
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.ok(experience.includes("districtName={selectedArea.district}"));
  assert.ok(experience.includes("zoningDescription="));
  assert.ok(component.includes('districtName || "Gasabo"'));
  assert.ok(component.includes("child?.setParcel?.(parcel)"));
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

