"use client";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  Check,
  ChevronDown,
  Info,
  MapPin,
  Pencil,
  Sparkles,
  X
} from "lucide-react";
import styles from "./taiseel-home-loans.module.css";

type BuyerProfile = {
  monthlyIncomeRwf: number;
  downPaymentRwf: number;
  monthlyDebtRwf: number;
  annualRate: number;
  termYears: number;
};

type FormValues = {
  monthlyIncome: string;
  downPayment: string;
  monthlyDebt: string;
  annualRate: string;
  termYears: string;
};

type ModalView = "form" | "result" | null;

type TaiseelHomeLoansProps = {
  listingPriceRwf: number | null;
  estimatedPriceRwf: number | null;
  parcelAreaSqm?: number | null;
  propertyType?: string | null;
  districtName?: string | null;
  sectorName?: string | null;
  cellName?: string | null;
  villageName?: string | null;
  propertyAddress?: string | null;
  zoningDescription?: string | null;
};

type TaxEstimate = {
  monthlyMinRwf: number | null;
  monthlyMaxRwf: number | null;
  label: string;
  note: string;
};

type LandUseCategory = "residential" | "commercial-industrial" | "open-space" | "agriculture" | "unknown";

type LandTaxBand = {
  minRwfPerSqm: number;
  maxRwfPerSqm: number;
  locationClass: "kigali" | "satellite-secondary" | "elsewhere";
  landUse: LandUseCategory;
  locationDescription: string;
};

const BNR_WEIGHTED_AVERAGE_LENDING_RATE = 15.87;
const DEFAULT_TERM_YEARS = 20;
const DEFAULT_DOWN_PAYMENT_PERCENT = 20;
const PAYMENT_TO_INCOME_GUIDE = 0.4;
const KIGALI_CITY_DISTRICTS = new Set(["gasabo", "kicukiro", "nyarugenge"]);
const SATELLITE_AND_SECONDARY_CITY_DISTRICTS = new Set([
  "bugesera", "muhanga", "rwamagana",
  "huye", "karongi", "kayonza", "kirehe", "musanze", "nyagatare", "rubavu", "rusizi"
]);

const OFFER_STRENGTHS = {
  Strong: { percent: 99.5681, description: "About 0.4% below the reference price", tone: "strong" },
  Competitive: { percent: 99.1134, description: "About 0.9% below the reference price", tone: "medium" },
  Moderate: { percent: 98.2041, description: "About 1.8% below the reference price", tone: "medium" },
  Weak: { percent: 96.6129, description: "About 3.4% below the reference price", tone: "low" }
} as const;

type OfferStrength = keyof typeof OFFER_STRENGTHS;

function parseRwf(value: string): number {
  const parsed = Number(value.replace(/[^\d.]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isValidPrice(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function formatRwf(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "Not available";
  return "RWF " + Math.round(value).toLocaleString("en-RW");
}

function formatRwfMillions(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Not available";
  if (value >= 1_000_000) {
    const millions = value / 1_000_000;
    return "RWF " + Math.round(millions).toLocaleString("en-RW") + "M";
  }
  return formatRwf(value);
}

function formatRwfRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return "Not available";
  if (Math.abs(max - min) < 1) return formatRwf((min + max) / 2);
  return formatRwf(min) + " – " + formatRwf(max);
}

function monthlyLoanPayment(principalRwf: number, annualRate: number, termYears: number): number {
  if (!Number.isFinite(principalRwf) || principalRwf <= 0) return 0;
  const months = Math.max(1, Math.round(termYears * 12));
  const monthlyRate = annualRate / 100 / 12;
  if (monthlyRate === 0) return principalRwf / months;
  const growth = Math.pow(1 + monthlyRate, months);
  return principalRwf * (monthlyRate * growth) / (growth - 1);
}

function loanPrincipalForPayment(monthlyPaymentRwf: number, annualRate: number, termYears: number): number {
  if (!Number.isFinite(monthlyPaymentRwf) || monthlyPaymentRwf <= 0) return 0;
  const months = Math.max(1, Math.round(termYears * 12));
  const monthlyRate = annualRate / 100 / 12;
  if (monthlyRate === 0) return monthlyPaymentRwf * months;
  const growth = Math.pow(1 + monthlyRate, months);
  return monthlyPaymentRwf * (growth - 1) / (monthlyRate * growth);
}

function isLandProperty(propertyType: string | null | undefined): boolean {
  if (!propertyType?.trim()) return true;
  const kind = propertyType.toLocaleLowerCase("en");
  if (/(house|home|apartment|flat|townhouse|villa|building|office|warehouse|retail unit|shop)/i.test(kind) &&
      !/(vacant|bare|undeveloped)/i.test(kind)) return false;
  return /(land|plot|lot|vacant|parcel|site)/i.test(kind);
}

function getLandTaxBand(
  districtName: string | null | undefined,
  propertyType: string | null | undefined,
  zoningDescription: string | null | undefined
): LandTaxBand {
  const district = (districtName ?? "").trim().toLocaleLowerCase("en");
  const zoningAndUse = ((zoningDescription ?? "") + " " + (propertyType ?? "")).toLocaleLowerCase("en");
  const locationClass = KIGALI_CITY_DISTRICTS.has(district)
    ? "kigali"
    : SATELLITE_AND_SECONDARY_CITY_DISTRICTS.has(district)
      ? "satellite-secondary"
      : "elsewhere";

  let landUse: LandUseCategory = "unknown";
  if (/afforestation|forest|agricultur|livestock|\bfarm\b|\baf\b/i.test(zoningAndUse)) {
    landUse = "agriculture";
  } else if (/\b(open space|park|recreation)\b/i.test(zoningAndUse)) {
    landUse = "open-space";
  } else if (/industrial|factory|\bi[1-9]\b/i.test(zoningAndUse)) {
    landUse = "commercial-industrial";
  } else if (/commercial|office|retail|warehouse|\bc[1-9]\b|public facilit|public utilit|administrative|transport|tourism/i.test(zoningAndUse)) {
    landUse = "commercial-industrial";
  } else if (/residential|\br[1-4]a?\b|house|home|apartment|flat|townhouse|villa/i.test(zoningAndUse)) {
    landUse = "residential";
  }

  if (landUse === "agriculture") {
    return {
      minRwfPerSqm: 0,
      maxRwfPerSqm: 0.4,
      locationClass,
      landUse,
      locationDescription: locationClass === "kigali" ? "City of Kigali" :
        locationClass === "satellite-secondary" ? "Satellite or secondary city" : "Elsewhere in Rwanda"
    };
  }

  if (locationClass === "kigali") {
    return {
      minRwfPerSqm: landUse === "unknown" ? 0 : 30,
      maxRwfPerSqm: 80,
      locationClass,
      landUse,
      locationDescription: "City of Kigali · 2025 City Council rate schedule"
    };
  }

  if (locationClass === "satellite-secondary") {
    return {
      minRwfPerSqm: landUse === "residential" || landUse === "unknown" ? 0 : 5,
      maxRwfPerSqm: landUse === "residential" ? 60 : 70,
      locationClass,
      landUse,
      locationDescription: "Satellite and secondary city standard bands"
    };
  }

  return {
    minRwfPerSqm: landUse === "residential" || landUse === "unknown" ? 0 : 5,
    maxRwfPerSqm: landUse === "residential" || landUse === "unknown" ? 20 : 20,
    locationClass,
    landUse,
    locationDescription: "Elsewhere in Rwanda · district standard bands"
  };
}

function landTaxEstimate(
  areaSqm: number | null,
  band: LandTaxBand,
  firstHomeExemption = false
): TaxEstimate {
  if (areaSqm === null) {
    return {
      monthlyMinRwf: null,
      monthlyMaxRwf: null,
      label: "Land tax · location-based range",
      note: "Parcel area is missing. A per-square-metre tax cannot be estimated until the registered area is available."
    };
  }

  const taxableArea = band.landUse === "agriculture"
    ? Math.max(0, areaSqm - 20_000)
    : areaSqm;
  const monthlyMinRwf = taxableArea * band.minRwfPerSqm / 12;
  const monthlyMaxRwf = taxableArea * band.maxRwfPerSqm / 12;
  const rateText = band.minRwfPerSqm + "–" + band.maxRwfPerSqm + " RWF/m²/year";
  const exemptionText = band.landUse === "agriculture"
    ? areaSqm <= 20_000
      ? " The first 20,000 m² of agricultural, livestock or forestry land is exempt under the published rules."
      : " The first 20,000 m² of agricultural, livestock or forestry land is excluded; the band is applied only to the remaining area."
    : "";
  return {
    monthlyMinRwf,
    monthlyMaxRwf,
    label: firstHomeExemption ? "Land tax · residential plot" : "Land tax · location-based range",
    note: "Location: " + band.locationDescription + ". " + rateText + " is the applicable published band for this district group and mapped land use. The exact rate also depends on the parcel's development category and the local council's parcel schedule, which is not yet linked to this UPI." + exemptionText + " This is a planning range, not a tax assessment."
  };
}

function propertyTaxEstimate({
  propertyType,
  parcelAreaSqm,
  listingPriceRwf,
  districtName,
  zoningDescription,
  firstHomeExemption,
  residentialFloors
}: {
  propertyType: string | null | undefined;
  parcelAreaSqm: number | null | undefined;
  listingPriceRwf: number | null;
  districtName: string | null | undefined;
  zoningDescription: string | null | undefined;
  firstHomeExemption: boolean;
  residentialFloors: "1-2" | "3" | "4+";
}): TaxEstimate {
  const area = typeof parcelAreaSqm === "number" && Number.isFinite(parcelAreaSqm) && parcelAreaSqm > 0
    ? parcelAreaSqm
    : null;
  const isLand = isLandProperty(propertyType);
  const landTaxBand = getLandTaxBand(districtName, propertyType, zoningDescription);

  if (isLand || (firstHomeExemption && /residential|house|home|apartment|flat|townhouse|villa/i.test(propertyType ?? ""))) {
    return landTaxEstimate(area, landTaxBand, firstHomeExemption && !isLand);
  }

  if (!isValidPrice(listingPriceRwf)) {
    return {
      monthlyMinRwf: null,
      monthlyMaxRwf: null,
      label: "Property tax",
      note: "The linked listing has no original home asking price or assessed building-and-plot value. The parcel estimate used for principal and interest is land-only, so it is not used as a building tax value."
    };
  }

  const kind = propertyType?.toLocaleLowerCase("en") ?? "";
  const rate = /industrial|micro enterprise|small business/i.test(kind)
    ? 0.001
    : /commercial|office|retail|warehouse/i.test(kind)
      ? 0.003
      : residentialFloors === "4+"
        ? 0.001
        : residentialFloors === "3"
          ? 0.0025
          : 0.005;
  const monthly = listingPriceRwf * rate / 12;
  return {
    monthlyMinRwf: monthly,
    monthlyMaxRwf: monthly,
    label: "Property tax · indicative",
    note: (rate * 100).toFixed(2).replace(/0+$/, "").replace(/\.$/, "") + "% applied to the original asking price as a proxy for the RRA market-value base of the building and associated plot. The RRA may use an assessed market value instead. The rate is national and depends on property use and residential floors, not district. A qualifying first owner-occupied home may be exempt from the building component."
  };
}

function defaultFormValues(priceRwf: number | null): FormValues {
  return {
    monthlyIncome: "",
    downPayment: priceRwf === null
      ? ""
      : Math.round(priceRwf * DEFAULT_DOWN_PAYMENT_PERCENT / 100).toLocaleString("en-RW"),
    monthlyDebt: "0",
    annualRate: String(BNR_WEIGHTED_AVERAGE_LENDING_RATE),
    termYears: String(DEFAULT_TERM_YEARS)
  };
}

export function TaiseelHomeLoans({
  listingPriceRwf,
  estimatedPriceRwf,
  parcelAreaSqm = null,
  propertyType = "land",
  districtName = null,
  sectorName = null,
  cellName = null,
  villageName = null,
  propertyAddress = null,
  zoningDescription = null
}: TaiseelHomeLoansProps) {
  const [offerStrength, setOfferStrength] = useState<OfferStrength>("Strong");
  const [profile, setProfile] = useState<BuyerProfile | null>(null);
  const [draft, setDraft] = useState<FormValues>(() => defaultFormValues(
    isValidPrice(listingPriceRwf) ? listingPriceRwf : isValidPrice(estimatedPriceRwf) ? estimatedPriceRwf : null
  ));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<ModalView>(null);
  const [targetRatio, setTargetRatio] = useState(0.8);
  const [showComparison, setShowComparison] = useState(false);
  const [openBreakdown, setOpenBreakdown] = useState<string[]>([]);
  const [firstHomeExemption, setFirstHomeExemption] = useState(false);
  const [residentialFloors, setResidentialFloors] = useState<"1-2" | "3" | "4+">("1-2");
  const [showMeaning, setShowMeaning] = useState(false);
  const [showAbout, setShowAbout] = useState(false);

  const hasListingPrice = isValidPrice(listingPriceRwf);
  const priceReferenceRwf = hasListingPrice
    ? listingPriceRwf
    : isValidPrice(estimatedPriceRwf)
      ? estimatedPriceRwf
      : null;
  const priceReferenceLabel = hasListingPrice
    ? "Original asking price"
    : isLandProperty(propertyType)
      ? "Estimated land value"
      : "Estimated price · parcel land only";
  const currentOffer = OFFER_STRENGTHS[offerStrength];
  const currentOfferPriceRwf = priceReferenceRwf === null
    ? null
    : Math.round(priceReferenceRwf * currentOffer.percent / 100);
  const isLand = isLandProperty(propertyType);
  const supportsFirstHomeExemption = !isLand && /residential|house|home|apartment|flat|townhouse|villa/i.test(propertyType ?? "");

  const taxLocationLabel = [propertyAddress, villageName, cellName, sectorName, districtName]
    .filter((part): part is string => Boolean(part?.trim()))
    .filter((part, index, all) => all.indexOf(part) === index)
    .join(" · ");
  const tax = useMemo(() => propertyTaxEstimate({
    propertyType,
    parcelAreaSqm,
    listingPriceRwf: hasListingPrice ? listingPriceRwf : null,
    districtName,
    zoningDescription,
    firstHomeExemption,
    residentialFloors
  }), [propertyType, parcelAreaSqm, listingPriceRwf, hasListingPrice, districtName, zoningDescription, firstHomeExemption, residentialFloors]);

  const effectiveDownPaymentRwf = priceReferenceRwf === null
    ? profile?.downPaymentRwf ?? null
    : Math.min(
        priceReferenceRwf,
        Math.max(0, profile?.downPaymentRwf ?? priceReferenceRwf * DEFAULT_DOWN_PAYMENT_PERCENT / 100)
      );
  const currentPrincipalRwf = priceReferenceRwf === null || effectiveDownPaymentRwf === null
    ? null
    : Math.max(0, priceReferenceRwf - effectiveDownPaymentRwf);
  const monthlyPrincipalAndInterestRwf = currentPrincipalRwf === null
    ? null
    : monthlyLoanPayment(
        currentPrincipalRwf,
        profile?.annualRate ?? BNR_WEIGHTED_AVERAGE_LENDING_RATE,
        profile?.termYears ?? DEFAULT_TERM_YEARS
      );
  const insuranceMonthlyRwf = 0;
  const monthlyTaxKnown = tax.monthlyMinRwf !== null && tax.monthlyMaxRwf !== null;
  const monthlyTaxPlanningRwf = monthlyTaxKnown
    ? ((tax.monthlyMinRwf ?? 0) + (tax.monthlyMaxRwf ?? 0)) / 2
    : null;
  const monthlyTaxForAffordabilityRwf = tax.monthlyMaxRwf ?? 0;
  const monthlyTotalMinRwf = monthlyPrincipalAndInterestRwf === null || !monthlyTaxKnown
    ? null
    : monthlyPrincipalAndInterestRwf + (tax.monthlyMinRwf ?? 0) + insuranceMonthlyRwf;
  const monthlyTotalMaxRwf = monthlyPrincipalAndInterestRwf === null || !monthlyTaxKnown
    ? null
    : monthlyPrincipalAndInterestRwf + (tax.monthlyMaxRwf ?? 0) + insuranceMonthlyRwf;

  const affordability = useMemo(() => {
    if (!profile) return null;
    const monthlyIncome = profile.monthlyIncomeRwf;
    const monthlyCapacity = Math.max(0, monthlyIncome * PAYMENT_TO_INCOME_GUIDE - profile.monthlyDebtRwf);
    const taxAllowance = monthlyTaxForAffordabilityRwf;
    const principalAndInterestBudget = Math.max(0, monthlyCapacity - taxAllowance);
    const maxLoanRwf = loanPrincipalForPayment(principalAndInterestBudget, profile.annualRate, profile.termYears);
    const maxPriceRwf = profile.downPaymentRwf + maxLoanRwf;
    const targetPriceRwf = profile.downPaymentRwf + maxLoanRwf * targetRatio;
    return {
      monthlyCapacity,
      principalAndInterestBudget,
      maxPriceRwf,
      targetPriceRwf,
      targetPaymentRwf: principalAndInterestBudget * targetRatio
    };
  }, [profile, monthlyTaxForAffordabilityRwf, targetRatio]);

  const withinAbility = affordability !== null && monthlyTotalMaxRwf !== null && monthlyTaxKnown
    ? monthlyTotalMaxRwf <= affordability.monthlyCapacity
    : null;

  function openForm() {
    setDraft(profile ? {
      monthlyIncome: profile.monthlyIncomeRwf.toLocaleString("en-RW"),
      downPayment: profile.downPaymentRwf.toLocaleString("en-RW"),
      monthlyDebt: profile.monthlyDebtRwf.toLocaleString("en-RW"),
      annualRate: String(profile.annualRate),
      termYears: String(profile.termYears)
    } : defaultFormValues(priceReferenceRwf));
    setFormErrors({});
    setModal("form");
  }

  function openResult() {
    if (!profile) {
      openForm();
      return;
    }
    setShowMeaning(false);
    setModal("result");
  }

  function closeModal() {
    setModal(null);
  }

  function submitForm() {
    const monthlyIncomeRwf = parseRwf(draft.monthlyIncome);
    const downPaymentRwf = parseRwf(draft.downPayment);
    const monthlyDebtRwf = parseRwf(draft.monthlyDebt);
    const annualRate = Number(draft.annualRate);
    const termYears = Number(draft.termYears);
    const errors: Record<string, string> = {};

    if (monthlyIncomeRwf <= 0) errors.monthlyIncome = "Enter your gross monthly income.";
    if (downPaymentRwf < 0) errors.downPayment = "Down payment cannot be negative.";
    if (!draft.monthlyDebt.trim() || monthlyDebtRwf < 0) errors.monthlyDebt = "Enter your monthly debt.";
    if (!Number.isFinite(annualRate) || annualRate <= 0 || annualRate > 50) errors.annualRate = "Enter an annual rate between 0 and 50%.";
    if (![5, 10, 15, 20, 25, 30].includes(termYears)) errors.termYears = "Choose a valid loan term.";
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setProfile({
      monthlyIncomeRwf,
      downPaymentRwf,
      monthlyDebtRwf,
      annualRate,
      termYears
    });
    setTargetRatio(0.8);
    setShowMeaning(false);
    setModal("result");
  }

  function toggleBreakdown(key: string) {
    setOpenBreakdown((current) => current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key]
    );
  }

  const comparisonRows = priceReferenceRwf === null
    ? []
    : [5, 10, 20, 25].map((downPercent) => {
        const down = priceReferenceRwf * downPercent / 100;
        const principal = Math.max(0, priceReferenceRwf - down);
        const monthlyPi = monthlyLoanPayment(
          principal,
          profile?.annualRate ?? BNR_WEIGHTED_AVERAGE_LENDING_RATE,
          profile?.termYears ?? DEFAULT_TERM_YEARS
        );
        return {
          downPercent,
          down,
          monthlyMin: monthlyPi + (tax.monthlyMinRwf ?? 0) + insuranceMonthlyRwf,
          monthlyMax: monthlyPi + (tax.monthlyMaxRwf ?? 0) + insuranceMonthlyRwf,
          taxKnown: monthlyTaxKnown
        };
      });

  const modalContent = modal
    ? createPortal(
        <div className={styles.backdrop} onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}>
          <section
            className={styles.dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="homeLoanDialogTitle"
          >
            <header className={styles.dialogHeader}>
              {modal === "result"
                ? <button className={styles.editButton} type="button" onClick={openForm}><Pencil size={13} aria-hidden="true" /> Edit</button>
                : <span />}
              <h3 id="homeLoanDialogTitle">{modal === "form" ? "BuyAbility" : "Your BuyAbility"}</h3>
              <button className={styles.closeButton} type="button" aria-label="Close" onClick={closeModal}>
                <X size={17} />
              </button>
            </header>

            {modal === "form" ? (
              <>
                <div className={styles.dialogBody}>
                  <h4>Set your buying budget</h4>
                  <p className={styles.dialogIntro}>Enter your RWF income, deposit and existing debt. The selected parcel price is already connected to the payment estimate.</p>
                  <p className={styles.requiredNote}><span>*</span> Required fields</p>

                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span>Gross monthly income <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input inputMode="numeric" value={draft.monthlyIncome} onChange={(event) => setDraft({ ...draft, monthlyIncome: event.target.value })} onBlur={() => setDraft({ ...draft, monthlyIncome: parseRwf(draft.monthlyIncome).toLocaleString("en-RW") })} aria-invalid={Boolean(formErrors.monthlyIncome)} />
                      </div>
                      {formErrors.monthlyIncome && <small className={styles.error}>{formErrors.monthlyIncome}</small>}
                    </label>

                    <label className={styles.field}>
                      <span>Down payment</span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input inputMode="numeric" value={draft.downPayment} onChange={(event) => setDraft({ ...draft, downPayment: event.target.value })} onBlur={() => setDraft({ ...draft, downPayment: parseRwf(draft.downPayment).toLocaleString("en-RW") })} aria-invalid={Boolean(formErrors.downPayment)} />
                      </div>
                      <small className={styles.help}>Default is 20% of the selected price.</small>
                      {formErrors.downPayment && <small className={styles.error}>{formErrors.downPayment}</small>}
                    </label>

                    <label className={styles.field}>
                      <span>Existing monthly debt</span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input inputMode="numeric" value={draft.monthlyDebt} onChange={(event) => setDraft({ ...draft, monthlyDebt: event.target.value })} onBlur={() => setDraft({ ...draft, monthlyDebt: parseRwf(draft.monthlyDebt).toLocaleString("en-RW") })} aria-invalid={Boolean(formErrors.monthlyDebt)} />
                      </div>
                      {formErrors.monthlyDebt && <small className={styles.error}>{formErrors.monthlyDebt}</small>}
                    </label>

                    <label className={styles.field}>
                      <span>Annual interest rate <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <input inputMode="decimal" value={draft.annualRate} onChange={(event) => setDraft({ ...draft, annualRate: event.target.value })} aria-invalid={Boolean(formErrors.annualRate)} />
                        <small>% p.a.</small>
                      </div>
                      <small className={styles.help}>15.87% is the BNR Q3 2026 average lending rate, not a mortgage quote.</small>
                      {formErrors.annualRate && <small className={styles.error}>{formErrors.annualRate}</small>}
                    </label>

                    <label className={styles.field}>
                      <span>Loan term</span>
                      <select value={draft.termYears} onChange={(event) => setDraft({ ...draft, termYears: event.target.value })} aria-invalid={Boolean(formErrors.termYears)}>
                        {[5, 10, 15, 20, 25, 30].map((years) => <option key={years} value={years}>{years} years</option>)}
                      </select>
                      {formErrors.termYears && <small className={styles.error}>{formErrors.termYears}</small>}
                    </label>
                  </div>
                </div>
                <footer className={styles.dialogFooter}>
                  <button className={styles.primaryButton} type="button" onClick={submitForm}>Calculate my BuyAbility</button>
                </footer>
              </>
            ) : profile && affordability ? (
              <>
                <div className={styles.dialogBody}>
                  <div className={styles.targetHeader}>Your target property budget</div>
                  <div className={styles.targetPrice}>{formatRwf(affordability.targetPriceRwf)}</div>
                  <button className={styles.meaningButton} type="button" onClick={() => setShowMeaning(!showMeaning)}>What this means</button>
                  {showMeaning && (
                    <p className={styles.meaningText}>This guide uses 40% of gross monthly income, less existing monthly debt and the estimated property tax. It is a planning guide, not a bank approval or lender rule.</p>
                  )}

                  <div className={styles.sliderBlock}>
                    <input type="range" min="10" max="100" step="5" value={Math.round(targetRatio * 100)} onChange={(event) => setTargetRatio(Number(event.target.value) / 100)} aria-label="Target property budget" />
                    <div className={styles.sliderLabels}>
                      <span>10% of budget</span>
                      <span>Max: {formatRwf(affordability.maxPriceRwf)}</span>
                    </div>
                  </div>

                  <div className={styles.resultInputs}>
                    <div className={styles.resultRow}><span>Estimated principal &amp; interest budget</span><strong>{formatRwf(affordability.targetPaymentRwf)}/mo</strong></div>
                    <div className={styles.resultRow}><span>Down payment used</span><strong>{formatRwf(profile.downPaymentRwf)}</strong></div>
                    <div className={styles.resultRow}><span>Existing monthly debt</span><strong>{formatRwf(profile.monthlyDebtRwf)}</strong></div>
                    <div className={styles.resultRow}><span>Interest rate / term</span><strong>{profile.annualRate.toFixed(2)}% · {profile.termYears} years</strong></div>
                  </div>

                  <div className={styles.offerDetails}>
                    <h4>Your affordability guide</h4>
                    <div><span>Maximum property budget</span><strong>{formatRwf(affordability.maxPriceRwf)}</strong></div>
                    <div><span>Monthly cost capacity</span><strong>{formatRwf(affordability.monthlyCapacity)}</strong></div>
                    <div><span>Selected property price</span><strong>{formatRwf(priceReferenceRwf)}</strong></div>
                    <a className={styles.primaryButton} href="/contact?topic=home-loan">Speak to Taiseel about financing</a>
                  </div>
                </div>
                <footer className={styles.dialogFooter}>
                  <button className={styles.primaryButton} type="button" onClick={closeModal}>Save preferences</button>
                  <p className={styles.privacyNote}>Planning estimate only. A bank must confirm eligibility, rate, fees and loan terms.</p>
                </footer>
              </>
            ) : null}
          </section>
        </div>,
        document.body
      )
    : null;

  return (
    <div className={styles.root}>
      <section className={styles.offerSection} aria-labelledby="taiseelOfferHeading">
        <div className={styles.sectionHeading}>
          <h3 id="taiseelOfferHeading">Offer Insights</h3>
          <button className={styles.infoButton} type="button" aria-expanded={showAbout} onClick={() => setShowAbout(!showAbout)}>
            <Info size={13} /> About
          </button>
        </div>
        {showAbout && <p className={styles.marketNote}>Offer prices are illustrative negotiation scenarios based on the original asking price, or the parcel estimate when no asking price is linked. They do not predict the chance of winning.</p>}

        <div className={styles.offerLayout}>
          <div className={styles.offerMain}>
            <span className={styles.mutedLabel}>Choose an offer strength</span>
            <div className={styles.offerOptions} role="group" aria-label="Offer strength">
              {(Object.keys(OFFER_STRENGTHS) as OfferStrength[]).map((strength) => (
                <button key={strength} className={styles.offerOption} type="button" aria-pressed={offerStrength === strength} onClick={() => setOfferStrength(strength)}>
                  {strength}
                </button>
              ))}
            </div>

            <p className={styles.listPrice}>{priceReferenceLabel}: <strong>{formatRwfMillions(priceReferenceRwf)}</strong></p>
            <div className={styles.offerAmount}>{formatRwfMillions(currentOfferPriceRwf)}</div>
            <span className={styles.chance + " " + styles[currentOffer.tone]}>{currentOffer.description}</span>

            <div className={styles.abilityStatus}>
              {withinAbility === true ? <Check size={19} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
              <div>
                <strong>{withinAbility === null ? (profile ? "Tax estimate needed" : "Set up") : withinAbility ? "Within" : "Above"} BuyAbility</strong>
                <small>{affordability
                  ? "Your max" + (monthlyTaxKnown ? ": " : " before property tax: ") + formatRwf(affordability.maxPriceRwf)
                  : "Add your income and deposit to check affordability."}</small>
              </div>
              <button type="button" onClick={openResult}>{profile ? "Edit" : "Set up"}</button>
            </div>

            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              <span>RWF planning estimate</span>
            </div>
            <a className={styles.outlineButton} href="/contact?topic=property-agent">Get advice from an agent</a>
          </div>

          <div className={styles.marketSummary}>
            <div><MapPin size={15} /><strong>{taxLocationLabel || (districtName ? districtName + " District" : "Rwanda")}</strong></div>
            <div><Info size={15} /><strong>Market conditions unverified</strong></div>
            <p>Verified days-on-market and area-wide supply or demand data are not connected for this parcel. No buyers-market or winning-offer claim is made.</p>
          </div>
        </div>
      </section>

      <div className={styles.rule} />

      <section className={styles.marketValue} aria-labelledby="marketValueHeading">
        <h3 id="marketValueHeading">Estimated market value</h3>
        <div className={styles.marketValueGrid}>
          <div><span>{isLand ? "Estimated land value" : "Estimated parcel land value"}</span><strong>{formatRwf(estimatedPriceRwf)}</strong></div>
          <div><span>Original asking price</span><strong>{formatRwf(listingPriceRwf)}</strong></div>
          <div><span>Rental evidence</span><strong>Not available</strong></div>
        </div>
        <p>{isLand
          ? "The estimate uses parcel area and a local transaction-price reference. It is not a formal valuation."
          : "The parcel estimate is land-only, not a valuation of the building. " + (!hasListingPrice ? "Because no original home asking price is linked, principal and interest use this land-only estimate and do not include building value. " : "The linked asking price is used for principal and interest; the parcel estimate remains land-only.")} Sale ranges and rental estimates are not shown without verified comparable records.</p>
      </section>

      <div className={styles.rule} />

      <section className={styles.paymentSection} aria-labelledby="buyAbilityPaymentHeading">
        <h3 id="buyAbilityPaymentHeading">BuyAbility payment</h3>
        <div className={styles.paymentGrid}>
          <div className={styles.paymentSummary}>
            <span className={styles.mutedLabel}>Estimated monthly cost</span>
            <strong className={styles.monthlyPayment}>{monthlyTotalMinRwf === null || monthlyTotalMaxRwf === null ? "Not available" : formatRwfRange(monthlyTotalMinRwf, monthlyTotalMaxRwf) + "/mo"}</strong>
            <div className={styles.paymentBar} aria-label="Payment composition">
              <span style={{ flex: Math.max(0, monthlyPrincipalAndInterestRwf ?? 0) || 0.001 }} />
              <span style={{ flex: Math.max(0, monthlyTaxPlanningRwf ?? 0) || 0.001 }} />
              <span style={{ flex: insuranceMonthlyRwf || 0.001 }} />
            </div>
            <div className={styles.paymentLine}><span>Principal &amp; interest</span><strong>{formatRwf(monthlyPrincipalAndInterestRwf)}</strong></div>
            <div className={styles.paymentLine}><span>{tax.label}</span><strong>{formatRwfRange(tax.monthlyMinRwf, tax.monthlyMaxRwf)}</strong></div>
            <div className={styles.paymentLine}><span>Home insurance</span><strong>{formatRwf(insuranceMonthlyRwf)}</strong></div>
            <small className={styles.paymentNote}>
              Home insurance is set to RWF 0 in this estimate. Any actual insurer premium is excluded.
              {!monthlyTaxKnown ? " Property tax is not included in the monthly total because the required local rate or building value is not verified." : " The monthly total is shown as a range where the local land-tax rate is not yet resolved to the exact parcel."}
            </small>
          </div>

          <div className={styles.knowAbility}>
            <h4>Know your BuyAbility</h4>
            <p>Enter your income, existing debt and deposit to see how the selected parcel fits your budget.</p>
            <div className={styles.targetSummary}>
              <span>Your target <strong>{affordability ? formatRwf(affordability.targetPriceRwf) : "Not set"}</strong></span>
              <span>Your max <strong>{affordability ? formatRwf(affordability.maxPriceRwf) : "Not set"}</strong></span>
            </div>
            <button className={styles.outlineButton} type="button" onClick={openForm}>
              <Calculator size={14} /> Customize with BuyAbility
            </button>
            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              <span>Not a bank offer</span>
            </div>
          </div>
        </div>

        <div className={styles.comparison}>
          <button className={styles.compareButton} type="button" aria-expanded={showComparison} onClick={() => setShowComparison(!showComparison)}>
            <Sparkles size={14} /> Compare down payment options <ChevronDown size={13} />
          </button>
          {showComparison && (
            <div className={styles.comparisonRows}>
              {comparisonRows.length === 0
                ? <p>No parcel price or estimate is available for this comparison.</p>
                : comparisonRows.map((row) => (
                    <div key={row.downPercent}>
                      <span>{row.downPercent}% down ({formatRwf(row.down)})</span>
                      <strong>{row.taxKnown ? formatRwfRange(row.monthlyMin, row.monthlyMax) : formatRwf(row.monthlyMin) + " + tax"}/mo</strong>
                    </div>
                  ))}
            </div>
          )}
        </div>

        <div className={styles.breakdown}>
          <h4>Payment breakdown</h4>
          <p>Principal and interest use the original parcel-linked asking price when available. Otherwise, they use the parcel estimate; for a home, that fallback is clearly marked as land-only.</p>
          {isLand ? (
            <div className={styles.taxToggleNote}>
              Land tax is calculated from the parcel area and the Rwanda rate band for the district group and mapped land use. The exact rate also depends on the parcel&apos;s development category and its local council rate record.
            </div>
          ) : supportsFirstHomeExemption ? (
            <>
              {!firstHomeExemption && (
                <label className={styles.taxToggle}>
                  <span>Residential building floors</span>
                  <select value={residentialFloors} onChange={(event) => setResidentialFloors(event.target.value as "1-2" | "3" | "4+")}>
                    <option value="1-2">1–2 floors · 0.5%</option>
                    <option value="3">3 floors · 0.25%</option>
                    <option value="4+">More than 3 floors · 0.1%</option>
                  </select>
                </label>
              )}
              <label className={styles.taxToggle}>
                <input type="checkbox" checked={firstHomeExemption} onChange={(event) => setFirstHomeExemption(event.target.checked)} />
                <span>Apply first owner-occupied residential-building exemption</span>
              </label>
            </>
          ) : null}
          {[
            {
              key: "principal",
              label: "Principal & interest",
              value: formatRwf(monthlyPrincipalAndInterestRwf),
              detail: "Calculated from " + (hasListingPrice ? "the original linked asking price" : "the estimated parcel value") + ", minus the selected down payment, using a " + (profile?.annualRate ?? BNR_WEIGHTED_AVERAGE_LENDING_RATE).toFixed(2) + "% annual rate over " + (profile?.termYears ?? DEFAULT_TERM_YEARS) + " years."
            },
            { key: "tax", label: tax.label, value: formatRwfRange(tax.monthlyMinRwf, tax.monthlyMaxRwf), detail: tax.note },
            {
              key: "insurance",
              label: "Home insurance",
              value: formatRwf(insuranceMonthlyRwf),
              detail: isLand
                ? "Land does not receive a home-insurance charge in this calculator."
                : "Home insurance is set to RWF 0 in this estimate. Any actual insurer premium is excluded."
            }
          ].map((item) => {
            const isOpen = openBreakdown.includes(item.key);
            return (
              <div className={styles.accordion} key={item.key}>
                <button type="button" aria-expanded={isOpen} onClick={() => toggleBreakdown(item.key)}>
                  <strong>{item.label}</strong>
                  <span>{item.value}<ChevronDown size={13} className={isOpen ? styles.rotated : ""} /></span>
                </button>
                {isOpen && <p>{item.detail}</p>}
              </div>
            );
          })}
          <a className={styles.taxSource} href="https://www.rra.gov.rw/en/domestic-tax-services/local-government-taxes/default-title" target="_blank" rel="noreferrer">Rwanda Revenue Authority · Immovable property tax ↗</a>
          <small className={styles.paymentNote}>Rate assumption: BNR reported a 15.87% weighted average lending rate in Q3 2026. This is a general lending benchmark, not a published mortgage quote. Replace it with a written bank offer before making a borrowing decision.</small>
          <a className={styles.taxSource} href="https://www.bnr.rw/documents/MPC_Press_Release_English_Version_November_2026.pdf#page=2" target="_blank" rel="noreferrer">National Bank of Rwanda · Q3 2026 lending rate ↗</a>
        </div>
      </section>

      {modalContent}
    </div>
  );
}
