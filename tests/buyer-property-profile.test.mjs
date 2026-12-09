import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readProjectFile = (path) => readFile(join(root, path), "utf8");

test("parcel panel is organized around buyer decisions, not internal intelligence layers", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.doesNotMatch(experience, /BuyerPropertyProfile|One property\. Three intelligence layers/);
  for (const section of [
    "parcel-overview-grid",
    "parcel-admin-section",
    "parcel-planning-panel",
    "parcel-price-evidence",
    "parcel-access-panel",
    "parcel-risk-panel"
  ]) {
    assert.ok(experience.includes(section), "missing buyer decision section: " + section);
  }
  for (const label of ["District", "Sector", "Cell", "Village"]) {
    assert.ok(experience.includes("<span>" + label + "</span>"), "missing separate administrative field: " + label);
  }
  assert.match(experience, /Unique parcel identifier \(UPI\)/);
  assert.match(experience, /Approx\. area from mapped boundary/);
  assert.match(experience, /Planning & restrictions/);
  assert.match(experience, /Road access & nearby places/);
  assert.match(experience, /const visibleMarketMetrics = propertyScope === "land"/);
  assert.match(experience, /metric.id !== "marketSupply" && metric.id !== "upcomingSupply"/);
  assert.match(experience, /const effectiveSelectedMetric = visibleMarketMetrics\.some/);
  assert.match(experience, /visibleMarketMetrics\.find\(\(metric\) => metric\.id === effectiveSelectedMetric\)/);
  assert.doesNotMatch(experience, /setSelectedMetric\("averageLandPricePerM2"\)/);
  assert.match(experience, /selectedMetric=\{effectiveSelectedMetric\}/);
  assert.match(experience, /aria-pressed=\{effectiveSelectedMetric === metric\.id\}/);
  assert.equal((experience.match(/visibleMarketMetrics\.map/g) || []).length, 2);
  assert.match(experience, /Boundary and area/);
  assert.match(experience, /Utilities and site conditions/);
  assert.match(experience, /not rental income or cash flow/);
  assert.match(experience, /No verified land lease or rental feed is connected/);
  assert.match(experience, /Active residential units or properties available to buy or rent/);
  assert.match(experience, /Government land releases require a separate parcel or subdivision dataset/);
  assert.doesNotMatch(experience, /MARKET_METRICS\.map/);
  const order = ["parcel-overview-grid", "parcel-planning-panel", "parcel-access-panel", "parcel-price-evidence", "<BuyerListingEvidence", "parcel-risk-panel"].map((marker) => experience.indexOf(marker));
  assert.ok(order.every((value, index) => value >= 0 && (index === 0 || value > order[index - 1])), "buyer sections should follow the purchase decision order");
});

test("a project directory match is not presented as proof of regulatory approval", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");

  assert.match(experience, /Development on this parcel/);
  assert.match(experience, /Project directory match only · registration and approvals are not verified here/);
});

test("parcel price evidence never turns an area benchmark into a parcel valuation", async () => {
  const experience = await readProjectFile("src/components/map/MapExperience.tsx");
  const mapView = await readProjectFile("src/components/map/MapView.tsx");

  assert.match(experience, /getUnitPriceEstimate\(landPriceRows, selectedArea, false\)/);
  assert.doesNotMatch(experience, /calculateParcelAskingPrice/);
  assert.doesNotMatch(mapView, /calculateParcelAskingPrice/);
  await assert.rejects(readProjectFile("src/lib/parcel-pricing.ts"), { code: "ENOENT" });
  assert.match(experience, /No parcel-specific price evidence/);
  assert.match(experience, /Area-level transaction price reference/);
  assert.match(experience, /District reference benchmark/);
  assert.match(experience, /Source observation date and weighting method are not disclosed/);
  assert.match(experience, /multiplying it by this parcel area would not prove/);
  assert.match(mapView, /This map metric is an area-level RWF\/m² reference/);
  assert.match(mapView, /Price filters include only source-confirmed asking prices on parcels marked available/);
});

test("listing records cannot be joined to a parcel using proximity alone", async () => {
  const contract = await readProjectFile("docs/BUYER_PROPERTY_INTELLIGENCE.md");
  const architecture = await readProjectFile("docs/ARCHITECTURE.md");

  assert.match(contract, /independently checked listing-to-UPI relationship/);
  assert.match(contract, /Do not link a listing to a parcel using nearest coordinates/);
  assert.match(architecture, /Never use nearest coordinates/);
  assert.match(contract, /does not prove legal ownership, title/);
});
