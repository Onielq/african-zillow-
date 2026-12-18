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
  assert.match(component, /const OFFER_PRICE_BANDS/);
  assert.match(component, /Strong: \{[\s\S]*?minimumRatio: 438_000 \/ 439_900/);
  assert.match(component, /referencePriceRwf \* band\.minimumRatio/);
  assert.match(component, /priceReferenceRwf <= payment\.maxPriceRwf/);
  assert.match(component, /offerPriceGuide\.description/);
  assert.match(component, /chance labels are illustrative guidance from the supplied reference, not measured Rwanda market probabilities/);
  assert.match(component, /Your max: \\{formatRwf\\(payment\\.maxPriceRwf\\)\\}/);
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

test("BuyAbility uses Rwanda prices, a 20 percent minimum down payment and monthly loan capacity", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  const experience = await read("src/components/map/MapExperience.tsx");
  assert.match(component, /ANNUAL_INTEREST_RATE = 12/);
  assert.match(component, /LOAN_TERM_YEARS = 20/);
  assert.match(component, /MINIMUM_DOWN_PAYMENT_RATIO = 0\.2/);
  assert.match(component, /PAYMENT_TO_INCOME_RATIO = 0\.4/);
  assert.match(component, /HOME_INSURANCE_ANNUAL_RATE = 0\.0015/);
  assert.match(component, /monthlyLoanPayment\(Math\.max\(0, priceReferenceRwf - currentDownPaymentRwf\)\)/);
  assert.match(component, /estimatePropertyTax/);
  assert.match(component, /parcelAreaSqm/);
  assert.match(component, /CircleCheck/);
  assert.match(component, /payment\.maxPaymentRwf/);
  assert.match(component, /RWANDA_DISTRICTS/);
  assert.match(component, /ACCESSIBLE_DISTRICTS/);
  assert.doesNotMatch(component, /const FX =/);
  assert.doesNotMatch(component, /CREDIT_RATES/);
  assert.match(experience, /parcelAreaSqm=\{selectedArea\.parcelSizeM2/);
  assert.match(experience, /districtName=\{selectedArea\.district\}/);
});


test("BuyAbility numeric fields keep their values on blur and Enter without shrinking the number area", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  const styles = await read("src/components/map/taiseel-home-loans.module.css");

  assert.match(component, /function updateDraft\(field: keyof FormValues, value: string\)[\s\S]*?setDraft\(\(current\) => \(\{ \.\.\.current, \[field\]: value \}\)\)/);
  assert.match(component, /function commitNumericDraft\([\s\S]*?event\.currentTarget\.blur\(\)/);
  assert.match(component, /function handleNumericFieldKeyDown\([\s\S]*?event\.preventDefault\(\);\s*event\.currentTarget\.blur\(\)/);

  for (const field of ["income", "down", "debt"]) {
    assert.ok(component.includes(`value={draft.${field}}`));
    assert.ok(component.includes(`onChange={(event) => updateDraft("${field}", event.target.value)}`));
    assert.ok(component.includes(`onBlur={(event) => commitNumericDraft("${field}", event.currentTarget.value)}`));
    assert.ok(component.includes("onKeyDown={handleNumericFieldKeyDown}"));
  }

  assert.match(styles, /\.inputWrap input\s*\{[^}]*flex:\s*1 1 0%[^}]*min-width:\s*0/s);
  assert.match(styles, /\.inputWrap\s*\{[^}]*width:\s*100%/s);
});


test("BuyAbility parses grouped RWF values as integers", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.ok(component.includes("value.replace(/[^\\d]/g, \"\")"));
});

test("Offer Insights derives price bands from the selected Rwanda property reference price", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.match(component, /OFFER_PRICE_BANDS/);
  assert.match(component, /getOfferPriceGuide\(priceReferenceRwf, offerStrength\)/);
  assert.match(component, /minimumRwf: band\.minimumRatio === null/);
  assert.match(component, /maximumRwf: band\.maximumRatio === null/);
  assert.match(component, /chance labels are illustrative guidance from the supplied reference, not measured Rwanda market probabilities/);
  assert.match(component, /Over 90% chance of a winning offer/);\n  assert.match(component, /70% to 90% chance of a winning offer/);
});

test("Offer Insights keeps US sample facts out and discloses illustrative chance labels", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.doesNotMatch(component, /57103|Zestimate|NMLS #10287|OFFER_BASELINE_USD/);
  assert.match(component, /Verified local comparable sales/);
});

test("BuyAbility does not invent a land-tax midpoint when the District Council rate is not linked", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.match(component, /Upper-bound planning estimate/);
  assert.match(component, /maximum land rate of RWF/);
  assert.match(component, /2 hectares or less is exempt/);
});


test("BuyAbility normalizes income periods and clamps target payments to the monthly limit", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.match(component, /incomeFrequency === "monthly" \? 12/);
  assert.match(component, /incomeFrequency === "quarterly" \? 4/);
  assert.match(component, /Math\.min\(requested, payment\.maxPaymentRwf\)/);
  assert.match(component, /payment\.downPaymentRwf \+ \(payment\.maxPriceRwf - payment\.downPaymentRwf\)/);
  assert.match(component, /\[20, 25, 30, 40\]\.map/);
  assert.match(component, /const abilityLabel = !saved/);
});


test("BuyAbility property tax uses the selected parcel district, not the buyer's editable search location", async () => {
  const component = await read("src/components/map/TaiseelHomeLoans.tsx");
  assert.match(component, /const activeDistrict = districtName \?\? "Gasabo"/);
  assert.doesNotMatch(component, /const activeDistrict = profile\?\.location/);
});
