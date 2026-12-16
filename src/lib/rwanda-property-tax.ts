export const MAX_LAND_TAX_RATE_RWF_PER_M2 = 80;
export const AGRICULTURAL_EXEMPT_AREA_M2 = 20_000;

export type ParcelPropertyUse =
  | "vacant"
  | "agricultural"
  | "residential"
  | "commercial"
  | "industrial"
  | "small-business"
  | "residential-reserve";

export type LandTaxEstimate = {
  taxableAreaM2: number;
  minimumAnnualTaxRwf: number;
  maximumAnnualTaxRwf: number;
  actualAnnualTaxRwf: number | null;
  agriculturalAreaExemptedM2: number;
};

export function calculateLandTax(
  areaM2: number,
  propertyUse: ParcelPropertyUse,
  ratePerM2: number | null
): LandTaxEstimate | null {
  if (!Number.isFinite(areaM2) || areaM2 <= 0) return null;
  if (propertyUse !== "vacant" && propertyUse !== "agricultural") return null;
  if (
    ratePerM2 !== null &&
    (!Number.isFinite(ratePerM2) || ratePerM2 < 0 || ratePerM2 > MAX_LAND_TAX_RATE_RWF_PER_M2)
  ) {
    return null;
  }

  const agriculturalAreaExemptedM2 = propertyUse === "agricultural"
    ? Math.min(areaM2, AGRICULTURAL_EXEMPT_AREA_M2)
    : 0;
  const taxableAreaM2 = Math.max(0, areaM2 - agriculturalAreaExemptedM2);
  const maximumAnnualTaxRwf = taxableAreaM2 * MAX_LAND_TAX_RATE_RWF_PER_M2;

  return {
    taxableAreaM2,
    minimumAnnualTaxRwf: 0,
    maximumAnnualTaxRwf,
    actualAnnualTaxRwf: ratePerM2 === null ? null : taxableAreaM2 * ratePerM2,
    agriculturalAreaExemptedM2
  };
}

export function getBuildingPropertyTaxRate(
  propertyUse: ParcelPropertyUse,
  floors: number
): number | null {
  if (propertyUse === "residential") {
    if (!Number.isFinite(floors) || floors < 1) return null;
    if (floors > 3) return 0.001;
    if (floors === 3) return 0.0025;
    return 0.005;
  }
  if (propertyUse === "commercial") return 0.003;
  if (propertyUse === "industrial" || propertyUse === "small-business") return 0.001;
  return null;
}

export function calculateBuildingPropertyTax(
  totalMarketValueRwf: number,
  propertyUse: ParcelPropertyUse,
  floors: number
): { annualTaxRwf: number; rate: number } | null {
  if (!Number.isFinite(totalMarketValueRwf) || totalMarketValueRwf <= 0) return null;
  const rate = getBuildingPropertyTaxRate(propertyUse, floors);
  if (rate === null) return null;
  return { annualTaxRwf: Math.round(totalMarketValueRwf * rate), rate };
}
