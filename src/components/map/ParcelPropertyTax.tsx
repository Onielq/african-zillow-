"use client";

import { useMemo, useState } from "react";
import styles from "./parcel-property-tax.module.css";
import {
  AGRICULTURAL_EXEMPT_AREA_M2,
  calculateBuildingPropertyTax,
  calculateLandTax,
  MAX_LAND_TAX_RATE_RWF_PER_M2,
  type ParcelPropertyUse
} from "@/lib/rwanda-property-tax";

type Props = {
  district: string;
  parcelAreaM2: number | null;
  parcelAreaSource?: "cadastral-attribute" | "geometry-estimate" | null;
};

const money = (value: number) =>
  "RWF " + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(Math.round(value));

export function ParcelPropertyTax({ district, parcelAreaM2, parcelAreaSource }: Props) {
  const [propertyUse, setPropertyUse] = useState<ParcelPropertyUse | "">("");
  const [areaValue, setAreaValue] = useState(parcelAreaM2 && parcelAreaM2 > 0 ? String(Math.round(parcelAreaM2)) : "");
  const [landRateValue, setLandRateValue] = useState("");
  const [marketValue, setMarketValue] = useState("");
  const [floors, setFloors] = useState("1");
  const [principalDwelling, setPrincipalDwelling] = useState(false);

  const area = areaValue.trim() === "" ? null : Number(areaValue);
  const validArea = area !== null && Number.isFinite(area) && area > 0;
  const rate = landRateValue.trim() === "" ? null : Number(landRateValue);
  const validRate = rate === null || (
    Number.isFinite(rate) &&
    rate >= 0 &&
    rate <= MAX_LAND_TAX_RATE_RWF_PER_M2
  );
  const assessedValue = marketValue.trim() === "" ? null : Number(marketValue);
  const validMarketValue = assessedValue !== null && Number.isFinite(assessedValue) && assessedValue > 0;
  const floorCount = Number(floors);
  const validFloorCount = Number.isInteger(floorCount) && floorCount >= 1 && floorCount <= 100;

  const landEstimate = useMemo(() => {
    if (!validArea || !validRate || area === null || (propertyUse !== "vacant" && propertyUse !== "agricultural")) return null;
    return calculateLandTax(area, propertyUse, rate);
  }, [area, propertyUse, rate, validArea, validRate]);

  const buildingEstimate = useMemo(() => {
    if (
      !validMarketValue ||
      assessedValue === null ||
      !validFloorCount ||
      (propertyUse !== "residential" && propertyUse !== "commercial" && propertyUse !== "industrial" && propertyUse !== "small-business")
    ) return null;
    return calculateBuildingPropertyTax(assessedValue, propertyUse, floorCount);
  }, [assessedValue, floorCount, propertyUse, validFloorCount, validMarketValue]);

  const landBasedUse = propertyUse === "vacant" || propertyUse === "agricultural";
  const builtUse = propertyUse === "residential" || propertyUse === "commercial" || propertyUse === "industrial" || propertyUse === "small-business";

  return (
    <section className={styles.estimator} aria-label="Rwanda property tax estimator">
      <div className={styles.heading}>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>Rwanda · annual immovable property tax</span>
          <strong className={styles.title}>Estimate the annual property tax</strong>
          <span className={styles.location}>{district || "District not available"} District · linked to this parcel</span>
        </div>
        <span className={styles.sourceBadge}>Estimate only</span>
      </div>

      <div className={styles.fields}>
        <div className={styles.field + " " + styles.fieldFull}>
          <label htmlFor="parcel-tax-use">Land / property use</label>
          <select id="parcel-tax-use" value={propertyUse} onChange={(event) => setPropertyUse(event.target.value as ParcelPropertyUse | "")}>
            <option value="">Select property use</option>
            <option value="vacant">Vacant construction land</option>
            <option value="agricultural">Agricultural, livestock or forestry</option>
            <option value="residential">Residential building + plot</option>
            <option value="commercial">Commercial building + plot</option>
            <option value="industrial">Industrial property</option>
            <option value="small-business">Qualifying micro / small enterprise</option>
            <option value="residential-reserve">Unbuilt residential plot reserved for construction</option>
          </select>
          <span className={styles.hint}>Choose the use that matches the parcel’s approved and actual classification.</span>
        </div>

        {landBasedUse ? (
          <>
            <div className={styles.field}>
              <label htmlFor="parcel-tax-area">Parcel area (m²)</label>
              <input id="parcel-tax-area" inputMode="decimal" min="0" onChange={(event) => setAreaValue(event.target.value)} type="number" value={areaValue} />
              <span className={styles.hint}>{parcelAreaSource === "cadastral-attribute" ? "Prefilled from the source-reported cadastral parcel area." : parcelAreaSource === "geometry-estimate" ? "Approximate area from the mapped boundary. Confirm the cadastral area before relying on this tax estimate." : parcelAreaM2 && parcelAreaM2 > 0 ? "Prefilled from the parcel information available in this map." : "No mapped area was supplied. Enter the area from the official parcel record."}</span>
            </div>
            <div className={styles.field}>
              <label htmlFor="parcel-tax-rate">Actual local rate (RWF/m²/year)</label>
              <input id="parcel-tax-rate" inputMode="decimal" min="0" max={MAX_LAND_TAX_RATE_RWF_PER_M2} step="0.01" onChange={(event) => setLandRateValue(event.target.value)} placeholder="Enter from tax notice" type="number" value={landRateValue} />
              <span className={styles.hint}>Optional. Use the rate on the District / City tax notice. Maximum: RWF 80/m². The Council considers city class, area development level and intended use.</span>
            </div>
          </>
        ) : null}

        {builtUse ? (
          <div className={styles.field + " " + styles.fieldFull}>
            <label htmlFor="parcel-tax-market-value">Assessed market value of building + plot (RWF)</label>
            <input id="parcel-tax-market-value" inputMode="numeric" min="1" onChange={(event) => setMarketValue(event.target.value)} placeholder="Enter the assessed market value" type="number" value={marketValue} />
            <span className={styles.hint}>Use the value assessed for tax purposes. Do not substitute the seller’s asking price or an area price benchmark.</span>
          </div>
        ) : null}

        {propertyUse === "residential" ? (
          <>
            <div className={styles.field}>
              <label htmlFor="parcel-tax-floors">Number of building floors</label>
              <input id="parcel-tax-floors" inputMode="numeric" min="1" onChange={(event) => setFloors(event.target.value)} type="number" value={floors} />
              <span className={styles.hint}>The residential rate changes at 3 floors.</span>
            </div>
            <label className={styles.check + " " + styles.fieldFull}>
              <input checked={principalDwelling} onChange={(event) => setPrincipalDwelling(event.target.checked)} type="checkbox" />
              <span>This is the owner’s principal dwelling.</span>
            </label>
          </>
        ) : null}
      </div>

      {!propertyUse ? (
        <div className={styles.warning}>Select the parcel’s property use to calculate the correct tax category.</div>
      ) : null}

      {landBasedUse ? (
        !validArea ? (
          <div className={styles.warning}>Enter a valid parcel area to calculate land tax.</div>
        ) : !validRate ? (
          <div className={styles.warning}>The local rate must be between RWF 0 and RWF 80 per m² per year.</div>
        ) : landEstimate ? (
          <div className={styles.result} aria-live="polite">
            <span className={styles.resultLabel}>Estimated annual land tax</span>
            <strong className={styles.resultValue}>
              {propertyUse === "agricultural" && landEstimate.taxableAreaM2 === 0
                ? "Potential exemption"
                : landEstimate.actualAnnualTaxRwf !== null
                  ? money(landEstimate.actualAnnualTaxRwf) + " / year"
                  : money(landEstimate.minimumAnnualTaxRwf) + "–" + money(landEstimate.maximumAnnualTaxRwf).replace("RWF ", "") + " / year"}
            </strong>
            {propertyUse === "agricultural" ? (
              <span className={styles.resultNote}>
                First {new Intl.NumberFormat("en-RW").format(AGRICULTURAL_EXEMPT_AREA_M2)} m² shown as exempt, subject to qualifying agricultural, livestock or forestry use.
                {landEstimate.taxableAreaM2 > 0 ? " Tax is calculated on the remaining " + new Intl.NumberFormat("en-RW").format(landEstimate.taxableAreaM2) + " m²." : " No excess area remains in this calculation."}
              </span>
            ) : (
              <span className={styles.resultNote}>
                {landEstimate.actualAnnualTaxRwf !== null
                  ? "Uses the local rate you entered: " + rate + " RWF/m²/year."
                  : "Range uses the statutory RWF 0–80/m² limit. The exact rate is set locally and is not connected to a live district-rate feed."}
              </span>
            )}
          </div>
        ) : null
      ) : null}

      {propertyUse === "residential-reserve" ? (
        <div className={styles.warning}>
          This land may qualify for an exemption where it is reserved for residential construction and has no basic infrastructure. The exemption is not automatic. Confirm the parcel’s status with RRA / the District before treating the tax as zero.
        </div>
      ) : null}

      {builtUse ? (
        principalDwelling && propertyUse === "residential" ? (
          <div className={styles.warning}>
            A qualifying owner’s principal dwelling may qualify for a building-tax exemption. The plot is not automatically exempt. This calculator does not treat the whole parcel as tax-free; request the RRA / District assessment for the correct land component.
          </div>
        ) : validMarketValue && buildingEstimate ? (
          <div className={styles.result} aria-live="polite">
            <span className={styles.resultLabel}>Estimated annual property tax</span>
            <strong className={styles.resultValue}>{money(buildingEstimate.annualTaxRwf)} / year</strong>
            <span className={styles.resultNote}>
              {((buildingEstimate.rate) * 100).toLocaleString("en-RW", { maximumFractionDigits: 2 })}% × {money(assessedValue as number)} assessed market value of the building and plot.
              {propertyUse === "residential" ? (floorCount > 3 ? " More than 3 floors rate." : floorCount === 3 ? " 3-floor residential rate." : " Residential rate.") : propertyUse === "small-business" ? " The 0.1% rate applies only if the taxpayer legally qualifies as a micro or small enterprise." : ""}
            </span>
          </div>
        ) : !validFloorCount && propertyUse === "residential" ? (
          <div className={styles.warning}>Enter a valid building floor count (1–100) for the residential rate.</div>
        ) : (
          <div className={styles.warning}>Enter the assessed market value of the building and plot to calculate this property-tax estimate.</div>
        )
      ) : null}

      {landBasedUse && propertyUse === "vacant" ? (
        <div className={styles.examples}>
          <span className={styles.examplesTitle}>Example · 500 m² vacant plot</span>
          <div className={styles.exampleRows}>
            <div className={styles.example}><span>RWF 20/m²</span><strong>RWF 10,000/year</strong></div>
            <div className={styles.example}><span>RWF 40/m²</span><strong>RWF 20,000/year</strong></div>
            <div className={styles.example}><span>RWF 80/m²</span><strong>RWF 40,000/year</strong></div>
          </div>
        </div>
      ) : null}

      <details className={styles.rules}>
        <summary>Rwanda tax rates and exemptions</summary>
        <div className={styles.rulesContent}>
          <p><b>Vacant construction land:</b> RWF 0–80 per m² per year. The District / City Council sets the actual local rate.</p>
          <p><b>Agricultural, livestock or forestry land:</b> the first 20,000 m² may qualify for exemption. Tax applies to excess area, subject to the legal conditions.</p>
          <p><b>Residential building + plot:</b> 0.5% of assessed market value. The rate is 0.25% for a 3-floor residential building and 0.1% for more than 3 floors.</p>
          <p><b>Commercial property:</b> 0.3% of assessed market value.</p>
          <p><b>Industrial property and qualifying micro / small enterprises:</b> 0.1% of assessed market value.</p>
          <p><b>Other possible exemptions:</b> an unbuilt residential plot reserved for construction without basic infrastructure may qualify. A qualifying owner’s principal dwelling may receive a building-tax exemption, but the plot is not automatically exempt. Confirm the exact parcel treatment with RRA.</p>
        </div>
      </details>

      <div className={styles.footer}>
        <span>Payment / declaration deadline: 31 December of the tax year. On a transfer, the buyer’s liability is prorated from the transfer date under RRA guidance.</span>
        <span>This is an estimate, not a tax assessment or a confirmation that an exemption applies.</span>
        <div className={styles.links}>
          <a href="https://www.rra.gov.rw/en/domestic-tax-services/local-government-taxes/default-title" rel="noreferrer" target="_blank">RRA property tax rules ↗</a>
          <a href="https://localgov.rra.gov.rw/" rel="noreferrer" target="_blank">RRA tax declaration portal ↗</a>
        </div>
      </div>
    </section>
  );
}
