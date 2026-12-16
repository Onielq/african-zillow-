"use client";

import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Info, ReceiptText } from "lucide-react";
import styles from "./parcel-property-tax.module.css";

type Zone = {
  code: string | null;
  name: string;
  condition?: string | null;
  prohibited?: string | null;
  sourceListsMultipleCodes?: boolean;
};

type Props = {
  district: string;
  parcelAreaM2: number | null;
  parcelAreaSource?: "cadastral-attribute" | "geometry-estimate" | null;
  zoning?: Zone[] | null;
  zoningStatus?: "loading" | "found" | "not-covered" | "error" | "unavailable" | null;
};

const MAX_RATE = 80;
const AGRICULTURAL_EXEMPT_AREA_M2 = 20_000;
const money = (value: number) =>
  "RWF " + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(Math.round(value));

type TaxClass = "agricultural" | "residential" | "commercial" | "industrial" | "unknown";

function classifyFromZoning(zoning: Zone[] | null | undefined, status: Props["zoningStatus"]): {
  taxClass: TaxClass;
  label: string;
  codes: string;
  confidence: "mapped" | "uncertain" | "missing";
} {
  if (status !== "found" || !zoning?.length) {
    return { taxClass: "unknown", label: "Planning classification unavailable", codes: "", confidence: "missing" };
  }
  const text = zoning.map((z) => [z.code, z.name].filter(Boolean).join(" ")).join(" ").toLowerCase();
  const codes = zoning.map((z) => z.code).filter(Boolean).join(", ");
  if (/agricultur|agro|forestry|livestock|rural production|farm/.test(text)) {
    return { taxClass: "agricultural", label: "Agricultural / rural-use zone", codes, confidence: "mapped" };
  }
  if (/industrial|manufactur|logistics|warehouse/.test(text) || /\bI\d/.test(codes)) {
    return { taxClass: "industrial", label: "Industrial planning zone", codes, confidence: "mapped" };
  }
  if (/commercial|business|mixed.?use|retail|office/.test(text) || /\bC\d/.test(codes)) {
    return { taxClass: "commercial", label: "Commercial planning zone", codes, confidence: "mapped" };
  }
  if (/residential|housing|dwelling|\bR[1-9A-Z]/.test(text) || /\bR\d/.test(codes)) {
    return { taxClass: "residential", label: "Residential planning zone", codes, confidence: "mapped" };
  }
  return { taxClass: "unknown", label: "Mapped zone · tax category needs confirmation", codes, confidence: "uncertain" };
}

export function ParcelPropertyTax({ district, parcelAreaM2, parcelAreaSource, zoning, zoningStatus }: Props) {
  const classification = useMemo(() => classifyFromZoning(zoning, zoningStatus), [zoning, zoningStatus]);
  const [areaValue, setAreaValue] = useState(parcelAreaM2 && parcelAreaM2 > 0 ? String(Math.round(parcelAreaM2)) : "");
  const [localRateValue, setLocalRateValue] = useState("");
  const [assessedValue, setAssessedValue] = useState("");
  const [floorsValue, setFloorsValue] = useState("1");

  const area = Number(areaValue);
  const validArea = Number.isFinite(area) && area > 0;
  const localRate = localRateValue.trim() ? Number(localRateValue) : null;
  const validRate = localRate === null || (Number.isFinite(localRate) && localRate >= 0 && localRate <= MAX_RATE);
  const value = Number(assessedValue);
  const validValue = Number.isFinite(value) && value > 0;
  const floors = Number(floorsValue);
  const validFloors = Number.isInteger(floors) && floors >= 1 && floors <= 100;

  const agriculturalExemptArea = classification.taxClass === "agricultural" ? Math.min(area, AGRICULTURAL_EXEMPT_AREA_M2) : 0;
  const taxableArea = Math.max(0, area - agriculturalExemptArea);
  const landTaxMin = 0;
  const landTaxMax = taxableArea * MAX_RATE;
  const landTaxActual = localRate === null ? null : taxableArea * localRate;

  const buildingRate = classification.taxClass === "residential"
    ? floors > 3 ? 0.001 : floors === 3 ? 0.0025 : 0.005
    : classification.taxClass === "commercial" ? 0.003
      : classification.taxClass === "industrial" ? 0.001 : null;
  const buildingTax = validValue && buildingRate !== null ? value * buildingRate : null;

  const classNote = classification.taxClass === "agricultural"
    ? "The first 2 hectares may qualify for exemption, subject to qualifying agricultural, livestock or forestry use."
    : classification.taxClass === "residential"
      ? "R1 / residential zoning is not agricultural. A mapped residential zone does not prove that a building exists; the land estimate below is shown until a registered building assessment is available."
      : classification.taxClass === "commercial"
        ? "The mapped zone is commercial. The 0.3% building-and-plot rate applies only to an assessed built property; vacant land is estimated separately below."
        : classification.taxClass === "industrial"
          ? "The mapped zone is industrial. The 0.1% building-and-plot rate applies only to an assessed built property; vacant land is estimated separately below."
          : "No tax class has been inferred from the available planning record. The vacant construction-land range is provisional and must be checked with the District.";

  return (
    <section className={styles.estimator} aria-label="Rwanda property tax estimator">
      <div className={styles.heading}>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>Rwanda · annual immovable property tax</span>
          <strong className={styles.title}>Estimated property tax</strong>
          <span className={styles.location}>{district || "District not available"} District · linked to this parcel</span>
        </div>
        <span className={styles.sourceBadge}>Estimate only</span>
      </div>

      <div className={styles.classification}>
        <div className={styles.classificationIcon}><ReceiptText size={17} /></div>
        <div>
          <strong>{classification.label}{classification.codes ? " · " + classification.codes : ""}</strong>
          <span>{classNote}</span>
        </div>
        {classification.confidence === "mapped" ? <CheckCircle2 size={16} className={styles.classificationStatus} /> : <AlertCircle size={16} className={styles.classificationWarning} />}
      </div>

      <div className={styles.fields}>
        <div className={styles.field}>
          <label htmlFor="parcel-tax-area">Parcel area (m²)</label>
          <input id="parcel-tax-area" inputMode="decimal" min="0" onChange={(event) => setAreaValue(event.target.value)} type="number" value={areaValue} />
          <span className={styles.hint}>{parcelAreaSource === "cadastral-attribute" ? "Prefilled from the cadastral parcel record." : parcelAreaSource === "geometry-estimate" ? "Mapped-boundary estimate. Confirm the cadastral area before relying on it." : "Area from the parcel record, where available."}</span>
        </div>
        <div className={styles.field}>
          <label htmlFor="parcel-tax-rate">District rate (RWF/m²/year)</label>
          <input id="parcel-tax-rate" inputMode="decimal" min="0" max={MAX_RATE} step="0.01" onChange={(event) => setLocalRateValue(event.target.value)} placeholder="Optional · from tax notice" type="number" value={localRateValue} />
          <span className={styles.hint}>The District / City Council sets the actual rate, up to RWF 80/m²/year.</span>
        </div>
      </div>

      {!validArea ? <div className={styles.warning}>A valid parcel area is needed to calculate the annual land-tax range.</div> : !validRate ? <div className={styles.warning}>The local rate must be between RWF 0 and RWF 80 per m² per year.</div> : (
        <div className={styles.result} aria-live="polite">
          <span className={styles.resultLabel}>{classification.taxClass === "agricultural" ? "Estimated annual land tax after potential exemption" : "Estimated annual vacant-land tax"}</span>
          <strong className={styles.resultValue}>{landTaxActual !== null ? money(landTaxActual) + " / year" : money(landTaxMin) + " – " + money(landTaxMax) + " / year"}</strong>
          <span className={styles.resultNote}>
            {classification.taxClass === "agricultural"
              ? "Potentially exempt area: " + new Intl.NumberFormat("en-RW").format(agriculturalExemptArea) + " m². Taxable area: " + new Intl.NumberFormat("en-RW").format(taxableArea) + " m². Eligibility is subject to legal conditions."
              : landTaxActual !== null
                ? "Uses the local rate entered: " + localRate + " RWF/m²/year."
                : "The range uses RWF 0–80/m²/year. The exact rate is set locally and is not connected to a live district-rate feed."}
          </span>
        </div>
      )}

      {classification.taxClass !== "agricultural" && classification.taxClass !== "unknown" ? (
        <details className={styles.buildingTax}>
          <summary>Building + plot tax, if a building is registered</summary>
          <p>The building tax uses the assessed market value of the building and plot, not the seller’s asking price or the land-price estimate.</p>
          <div className={styles.fields}>
            {classification.taxClass === "residential" ? (
              <div className={styles.field}>
                <label htmlFor="parcel-tax-floors">Building floors</label>
                <input id="parcel-tax-floors" inputMode="numeric" min="1" max="100" onChange={(event) => setFloorsValue(event.target.value)} type="number" value={floorsValue} />
                <span className={styles.hint}>Residential rate: 0.5%; 0.25% at 3 floors; 0.1% above 3 floors.</span>
              </div>
            ) : <div className={styles.field}><label>Applicable mapped-zone rate</label><strong className={styles.inlineRate}>{classification.taxClass === "commercial" ? "0.3%" : "0.1%"}</strong></div>}
            <div className={styles.field}>
              <label htmlFor="parcel-tax-value">Assessed building + plot value (RWF)</label>
              <input id="parcel-tax-value" inputMode="numeric" min="1" onChange={(event) => setAssessedValue(event.target.value)} placeholder="Enter official assessed value" type="number" value={assessedValue} />
              <span className={styles.hint}>Use the value assessed for tax purposes.</span>
            </div>
          </div>
          {classification.taxClass === "residential" && !validFloors ? <div className={styles.warning}>Enter a valid building floor count.</div> : buildingTax !== null ? (
            <div className={styles.result}>
              <span className={styles.resultLabel}>Estimated annual building + plot tax</span>
              <strong className={styles.resultValue}>{money(buildingTax)} / year</strong>
              <span className={styles.resultNote}>{(buildingRate! * 100).toLocaleString("en-RW")}% × assessed value. Confirm the official assessment and any principal-dwelling exemption.</span>
            </div>
          ) : null}
        </details>
      ) : null}

      <details className={styles.rules}>
        <summary>Rwanda tax rates and exemptions</summary>
        <div className={styles.rulesContent}>
          <p><b>Vacant construction land:</b> RWF 0–80 per m² per year. The District / City Council sets the actual local rate.</p>
          <p><b>Agricultural, livestock or forestry land:</b> the first 20,000 m² may qualify for exemption, subject to legal conditions.</p>
          <p><b>Residential building + plot:</b> 0.5% of assessed market value; possible multi-floor adjustments apply.</p>
          <p><b>Commercial property:</b> 0.3% of assessed market value.</p>
          <p><b>Industrial property:</b> 0.1% of assessed market value.</p>
          <p><b>Other exemptions:</b> qualifying principal dwellings and certain unbuilt residential plots may qualify. The plot is not automatically exempt. Confirm eligibility with RRA / the District.</p>
        </div>
      </details>

      <div className={styles.footer}>
        <span>Payment deadline: 31 December of the tax year. Confirm any transfer-date apportionment with RRA / the District before completion.</span>
        <span>Budget this annual tax as part of the buyer’s ownership cost. This estimate is not a tax assessment.</span>
        <div className={styles.links}>
          <a href="https://www.rra.gov.rw/en/domestic-tax-services/local-government-taxes/default-title" rel="noreferrer" target="_blank">RRA property tax rules ↗</a>
          <a href="https://localgov.rra.gov.rw/" rel="noreferrer" target="_blank">RRA tax declaration portal ↗</a>
        </div>
      </div>
    </section>
  );
}
