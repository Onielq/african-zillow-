"use client";

import { useEffect, useMemo, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  CalendarDays,
  CircleCheck,
  ChevronDown,
  Home,
  Info,
  Minus,
  Pencil,
  Sparkles,
  X
} from "lucide-react";
import styles from "./taiseel-home-loans.module.css";

type Profile = {
  location: string;
  credit: string;
  annualIncomeRwf: number;
  incomeAmountRwf: number;
  incomeFrequency: "annual" | "monthly" | "quarterly";
  downPaymentRwf: number;
  monthlyDebtRwf: number;
  targetPaymentRwf: number | null;
};

type FormValues = {
  location: string;
  credit: string;
  income: string;
  incomeFrequency: "annual" | "monthly" | "quarterly";
  down: string;
  debt: string;
};

type PropertyTaxEstimate = {
  monthlyRwf: number | null;
  annualRwf: number | null;
  label: string;
  note: string;
};

type ModalView = "form" | "result" | null;

type TaiseelHomeLoansProps = {
  listingPriceRwf: number | null;
  estimatedPriceRwf: number | null;
  parcelAreaSqm?: number | null;
  propertyType?: string | null;
  districtName?: string | null;
  zoningDescription?: string | null;
};

// Offer strength is a strategy label only; no local comparable-sale model is connected.

// Fixed Rwanda planning assumptions. No rate or term input is shown to buyers.
const ANNUAL_INTEREST_RATE = 12;
const LOAN_TERM_YEARS = 30;
const PAYMENT_TO_INCOME_RATIO = 0.5;
const MINIMUM_DOWN_PAYMENT_RATIO = 0.03;
const HOME_INSURANCE_ANNUAL_RATE = 0.0015;

const CREDIT_SCORE_OPTIONS = [
  "Below 580", "580 - 619", "620 - 659",
  "660 - 719", "720 - 759", "760+"
];

const RWANDA_DISTRICTS = [
  "Bugesera", "Burera", "Gakenke", "Gasabo", "Gatsibo", "Gicumbi",
  "Gisagara", "Huye", "Kamonyi", "Karongi", "Kayonza", "Kicukiro",
  "Kirehe", "Muhanga", "Musanze", "Ngoma", "Ngororero", "Nyabihu",
  "Nyagatare", "Nyamagabe", "Nyamasheke", "Nyanza", "Nyarugenge",
  "Nyaruguru", "Rubavu", "Ruhango", "Rulindo", "Rusizi", "Rutsiro",
  "Rwamagana"
];

// Offer price bands preserve the ratios in the supplied reference HTML.
// They are price-position guides, not predictions or acceptance probabilities.
const OFFER_STRENGTHS = {
  Strong: { tone: "strong", label: "Over 90% chance of a winning offer" },
  Competitive: { tone: "strong", label: "70% to 90% chance of a winning offer" },
  Moderate: { tone: "medium", label: "50% to 70% chance of a winning offer" },
  Weak: { tone: "low", label: "Under 50% chance of a winning offer" }
};
type OfferStrength = keyof typeof OFFER_STRENGTHS;

const OFFER_PRICE_BANDS: Record<OfferStrength, {
  minimumRatio: number | null;
  maximumRatio: number | null;
  description: string;
}> = {
  Strong: {
    minimumRatio: 438_000 / 439_900,
    maximumRatio: null,
    description: `At least ${(438_000 / 439_900 * 100).toFixed(2)}% of the reference price`
  },
  Competitive: {
    minimumRatio: 433_000 / 439_900,
    maximumRatio: 438_000 / 439_900,
    description: `${(433_000 / 439_900 * 100).toFixed(2)}%–${(438_000 / 439_900 * 100).toFixed(2)}% of the reference price`
  },
  Moderate: {
    minimumRatio: 427_000 / 439_900,
    maximumRatio: 433_000 / 439_900,
    description: `${(427_000 / 439_900 * 100).toFixed(2)}%–${(433_000 / 439_900 * 100).toFixed(2)}% of the reference price`
  },
  Weak: {
    minimumRatio: null,
    maximumRatio: 427_000 / 439_900,
    description: `Below ${(427_000 / 439_900 * 100).toFixed(2)}% of the reference price`
  }
};

function numberFromInput(value: string) {
  return Number(value.replace(/[^\d]/g, "")) || 0;
}

function formatRwf(valueRwf: number | null | undefined, step = 1) {
  if (typeof valueRwf !== "number" || !Number.isFinite(valueRwf)) return "RWF --";
  const rounded = Math.round(valueRwf / step) * step;
  return "RWF " + rounded.toLocaleString("en-RW");
}

function formatRwfInput(valueRwf: number) {
  return String(Math.round(valueRwf).toLocaleString("en-RW"));
}

function formatRwfMillions(amountRwf: number) {
  if (amountRwf >= 1_000_000) {
    return "RWF " + (amountRwf / 1_000_000).toLocaleString("en-RW", {
      minimumFractionDigits: amountRwf % 1_000_000 === 0 ? 0 : 1,
      maximumFractionDigits: 1
    }) + "M";
  }
  return formatRwf(amountRwf);
}

function monthlyInsuranceRwfForPrice(price: number | null, propertyType: string) {
  return price === null || isLandProperty(propertyType) ? 0 : price * HOME_INSURANCE_ANNUAL_RATE;
}

function isValidRwfPrice(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function getOfferPriceGuide(referencePriceRwf: number | null, strength: OfferStrength) {
  if (!isValidRwfPrice(referencePriceRwf)) return null;
  const band = OFFER_PRICE_BANDS[strength];
  const roundRwf = (value: number) => Math.round(value / 1_000) * 1_000;
  return {
    minimumRwf: band.minimumRatio === null ? null : roundRwf(referencePriceRwf * band.minimumRatio),
    maximumRwf: band.maximumRatio === null ? null : roundRwf(referencePriceRwf * band.maximumRatio),
    description: band.description,
    tone: OFFER_STRENGTHS[strength].tone
  };
}

function isLandProperty(propertyType: string | null | undefined) {
  const kind = (propertyType ?? "").trim().toLocaleLowerCase("en");
  if (!kind) return true;
  if (/(house|home|apartment|flat|townhouse|villa|building|office|warehouse|retail unit|shop)/i.test(kind)) {
    return !/(vacant|bare|undeveloped)/i.test(kind);
  }
  if (/(land|plot|lot|vacant|parcel|site)/i.test(kind)) return true;
  if (/(residential|commercial|industrial)/i.test(kind)) return false;
  return true;
}

function getLandTaxBand(districtName: string, zoningDescription: string) {
  const zone = zoningDescription.toLocaleLowerCase("en");
  if (/afforestation|forest|agricultur|livestock|\bfarm\b|\baf\b/.test(zone)) {
    return { min: 0, max: 80, midpoint: 40, use: "agricultural" };
  }
  const commercial = /\bc[1-9]\b|commercial|retail|office|warehouse|industrial|\bi[1-9]\b|open space|recreation|public facility/.test(zone);
  const residential = /\br[1-4]a?\b|residential|house|home|apartment|flat|villa/.test(zone);
  const isKigali = districtName === "Gasabo" || districtName === "Kicukiro" || districtName === "Nyarugenge";
  if (isKigali) {
    if (commercial) return { min: 0, max: 80, midpoint: 40, use: "commercial / industrial / open space" };
    if (residential) return { min: 0, max: 80, midpoint: 40, use: "residential" };
    return { min: 0, max: 80, midpoint: 40, use: "not classified" };
  }
  // Bugesera's local CBD / suburban / neighbourhood class is not present in
  // the parcel feed, so retain the full statutory band instead of guessing.
  if (commercial) return { min: 0, max: 80, midpoint: 40, use: "commercial / industrial / open space" };
  if (residential) return { min: 0, max: 80, midpoint: 40, use: "residential" };
  return { min: 0, max: 80, midpoint: 40, use: "not classified" };
}

function estimatePropertyTax({
  referencePriceRwf,
  parcelAreaSqm,
  propertyType,
  districtName,
  zoningDescription,
  landTaxRateRwf,
  buildingTaxRatePercent
}: {
  referencePriceRwf: number | null;
  parcelAreaSqm: number | null;
  propertyType: string;
  districtName: string;
  zoningDescription: string;
  landTaxRateRwf?: number;
  buildingTaxRatePercent?: number;
}): PropertyTaxEstimate {
  if (parcelAreaSqm === null || !Number.isFinite(parcelAreaSqm) || parcelAreaSqm <= 0) {
    return {
      monthlyRwf: null,
      annualRwf: null,
      label: "Property tax",
      note: "The registered parcel area is required to calculate the land-tax component."
    };
  }

  const band = getLandTaxBand(districtName, zoningDescription);
  const appliedLandRate = Math.min(80, Math.max(0, landTaxRateRwf ?? band.max));
  const agriculturalExempt = band.use === "agricultural" && parcelAreaSqm <= 20_000;
  const taxableLandAreaSqm = band.use === "agricultural" ? Math.max(0, parcelAreaSqm - 20_000) : parcelAreaSqm;
  const landTaxAnnualRwf = taxableLandAreaSqm * appliedLandRate;

  if (isLandProperty(propertyType)) {
    const annualRwf = landTaxAnnualRwf;
    return {
      monthlyRwf: annualRwf / 12,
      annualRwf,
      label: "Property tax",
      note: band.use === "agricultural"
        ? agriculturalExempt
          ? "Qualifying agricultural, livestock or forestry land of 2 hectares or less is exempt under Rwanda's immovable-property tax law."
          : "The first 20,000 m² of qualifying agricultural, livestock or forestry land is exempt. The taxable " + taxableLandAreaSqm.toLocaleString("en-RW") + " m² is estimated at RWF " + appliedLandRate + "/m²/year."
        : "Land tax estimate: " + parcelAreaSqm.toLocaleString("en-RW") +
          " m² × RWF " + appliedLandRate + "/m²/year. The District Council or City of Kigali sets the actual rate between RWF " +
          band.min + " and " + band.max + "/m²/year. The monthly figure spreads the annual tax over 12 months."
    };
  }

  if (referencePriceRwf === null) {
    return {
      monthlyRwf: null,
      annualRwf: null,
      label: "Property tax",
      note: "A linked asking price or estimated property value is required for the building-tax component."
    };
  }

  const kind = propertyType.toLocaleLowerCase("en");
  const rate = (buildingTaxRatePercent ?? (/industrial|factory/.test(kind) ? 0.1
    : /commercial|office|retail|warehouse|shop/.test(kind) ? 0.3 : 0.5)) / 100;
  const buildingTaxAnnualRwf = referencePriceRwf * rate;
  const annualRwf = landTaxAnnualRwf + buildingTaxAnnualRwf;
  return {
    monthlyRwf: annualRwf / 12,
    annualRwf,
    label: "Property tax",
    note: "Estimate combines the " + (rate * 100).toFixed(2) +
      "% building rate with the land-tax component. " + (band.use === "agricultural" ? "The first 20,000 m² of qualifying agricultural land is exempt. " : "") + "The estimate does not apply the one-family primary-dwelling building exemption or the reduced rates for residential buildings with three or more floors. The asking/estimated price is used as a proxy for taxable market value. The monthly figure spreads annual tax over 12 months."
  };
}

function monthlyLoanPayment(principalRwf: number, annualRate = ANNUAL_INTEREST_RATE, termYears = LOAN_TERM_YEARS) {
  if (!Number.isFinite(principalRwf) || principalRwf <= 0) return 0;
  const months = termYears * 12;
  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return principalRwf / months;
  const factor = Math.pow(1 + monthlyRate, months);
  return principalRwf * monthlyRate * factor / (factor - 1);
}

function loanPrincipalForPayment(paymentRwf: number, annualRate = ANNUAL_INTEREST_RATE, termYears = LOAN_TERM_YEARS) {
  if (!Number.isFinite(paymentRwf) || paymentRwf <= 0) return 0;
  const months = termYears * 12;
  const monthlyRate = annualRate / 1200;
  if (monthlyRate === 0) return paymentRwf * months;
  const factor = Math.pow(1 + monthlyRate, months);
  return paymentRwf * (factor - 1) / (monthlyRate * factor);
}

function calculate(
  profile: Profile,
  referencePriceRwf: number | null,
  monthlyTaxRwf: number | null,
  monthlyInsuranceRwf: number
) {
  const minimumDownPaymentRwf = referencePriceRwf === null
    ? 0
    : referencePriceRwf * MINIMUM_DOWN_PAYMENT_RATIO;
  const downPaymentRwf = Math.max(profile.downPaymentRwf, minimumDownPaymentRwf);
  const maxPaymentRwf = Math.max(
    0,
    profile.annualIncomeRwf / 12 * PAYMENT_TO_INCOME_RATIO - profile.monthlyDebtRwf
  );
  const knownMonthlyCosts = (monthlyTaxRwf ?? 0) + monthlyInsuranceRwf;
  const maxLoanRwf = loanPrincipalForPayment(Math.max(0, maxPaymentRwf - knownMonthlyCosts));
  const maxPriceRwf = downPaymentRwf + maxLoanRwf;
  const targetPaymentRwf = Math.min(
    maxPaymentRwf,
    Math.max(0, profile.targetPaymentRwf ?? (profile.annualIncomeRwf / 12) * 0.28)
  );
  const targetLoanRwf = loanPrincipalForPayment(Math.max(0, targetPaymentRwf - knownMonthlyCosts));
  const targetPriceRwf = downPaymentRwf + targetLoanRwf;
  return {
    maxPaymentRwf,
    maxPriceRwf,
    targetPaymentRwf,
    targetPriceRwf,
    downPaymentRwf,
    minimumDownPaymentRwf,
    closingCostsRwf: null as number | null
  };
}

function defaultFormValues(location: string, initialDownPaymentRwf: number): FormValues {
  return {
    location,
    credit: "660 - 719",
    income: "",
    incomeFrequency: "annual",
    down: initialDownPaymentRwf > 0 ? formatRwfInput(initialDownPaymentRwf) : "",
    debt: "0"
  };
}

export function TaiseelHomeLoans({
  listingPriceRwf,
  estimatedPriceRwf,
  parcelAreaSqm = null,
  propertyType = "land",
  districtName = "Gasabo",
  zoningDescription = ""
}: TaiseelHomeLoansProps) {
  const [offerStrength, setOfferStrength] = useState<OfferStrength>("Strong");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saved, setSaved] = useState(false);
  const [modal, setModal] = useState<ModalView>(null);
  const initialDistrict = RWANDA_DISTRICTS.includes(districtName ?? "") ? districtName! : "Gasabo";
  const [draft, setDraft] = useState<FormValues>(() =>
    defaultFormValues(initialDistrict, isValidRwfPrice(listingPriceRwf)
      ? listingPriceRwf * 0.2
      : isValidRwfPrice(estimatedPriceRwf)
        ? estimatedPriceRwf * 0.2
        : 0)
  );
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [targetPaymentInput, setTargetPaymentInput] = useState("");
  const [downPaymentInput, setDownPaymentInput] = useState("");
  const [showComparison, setShowComparison] = useState(false);
  const [openBreakdown, setOpenBreakdown] = useState<string[]>([]);
  const [showMeaning, setShowMeaning] = useState(false);
  const [infoKey, setInfoKey] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [breakdown, setBreakdown] = useState({
    homePriceRwf: 0,
    downPercent: 20,
    loanYears: 30,
    interestRate: ANNUAL_INTEREST_RATE,
    includeMortgageInsurance: true,
    homeInsuranceAnnualRwf: 0,
    hoaMonthlyRwf: 0,
    utilitiesIncluded: false,
    waterMonthlyRwf: 0,
    gasMonthlyRwf: 0,
    internetMonthlyRwf: 0,
    electricityMonthlyRwf: 0
  });
  const [taxParcelAreaSqm, setTaxParcelAreaSqm] = useState(parcelAreaSqm ?? 0);
  const [taxLandRateRwf, setTaxLandRateRwf] = useState(80);
  const [buildingTaxRatePercent, setBuildingTaxRatePercent] = useState(
    /industrial|factory/i.test(propertyType ?? "") ? 0.1
      : /commercial|office|retail|warehouse|shop/i.test(propertyType ?? "") ? 0.3 : 0.5
  );

  function updateDraft(field: keyof FormValues, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  function commitNumericDraft(field: "income" | "down" | "debt", value: string) {
    const normalized = value.trim()
      ? numberFromInput(value).toLocaleString("en-US")
      : "";
    setDraft((current) => ({ ...current, [field]: normalized }));
  }

  function handleNumericFieldKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    event.currentTarget.blur();
  }

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setModal(null); setInfoKey(null); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal]);

  const currentOffer = OFFER_STRENGTHS[offerStrength];
  const hasListingPrice = isValidRwfPrice(listingPriceRwf);
  const priceReferenceRwf = hasListingPrice
    ? listingPriceRwf
    : isValidRwfPrice(estimatedPriceRwf)
      ? estimatedPriceRwf
      : null;
  const priceReferenceLabel = hasListingPrice ? "List price" : "Estimated price";
  const offerPriceGuide = getOfferPriceGuide(priceReferenceRwf, offerStrength);
  const minimumDownPaymentRwf = priceReferenceRwf === null
    ? 0
    : priceReferenceRwf * MINIMUM_DOWN_PAYMENT_RATIO;
  const activeDistrict = districtName ?? "Gasabo";
  const resolvedPropertyType = propertyType ?? "land";
  const activeZoningDescription = zoningDescription ?? "";
  const tax = useMemo(() => estimatePropertyTax({
    referencePriceRwf: priceReferenceRwf,
    parcelAreaSqm: taxParcelAreaSqm,
    propertyType: resolvedPropertyType,
    districtName: activeDistrict,
    zoningDescription: activeZoningDescription,
    landTaxRateRwf: taxLandRateRwf,
    buildingTaxRatePercent
  }), [priceReferenceRwf, taxParcelAreaSqm, resolvedPropertyType, activeDistrict, activeZoningDescription, taxLandRateRwf, buildingTaxRatePercent]);
  const isLand = isLandProperty(resolvedPropertyType);
  useEffect(() => {
    setTaxParcelAreaSqm(parcelAreaSqm ?? 0);
  }, [parcelAreaSqm]);
  useEffect(() => {
    setBuildingTaxRatePercent(/industrial|factory/i.test(resolvedPropertyType) ? 0.1
      : /commercial|office|retail|warehouse|shop/i.test(resolvedPropertyType) ? 0.3 : 0.5);
  }, [resolvedPropertyType]);
  const monthlyInsuranceRwf = isLand
    ? 0
    : priceReferenceRwf === null
      ? null
      : priceReferenceRwf * HOME_INSURANCE_ANNUAL_RATE / 12;
  useEffect(() => {
    setBreakdown((current) => ({
      ...current,
      homePriceRwf: priceReferenceRwf ?? 0,
      homeInsuranceAnnualRwf: monthlyInsuranceRwfForPrice(priceReferenceRwf, resolvedPropertyType) ?? 0
    }));
  }, [priceReferenceRwf, resolvedPropertyType]);
  const breakdownPriceRwf = breakdown.homePriceRwf || priceReferenceRwf;
  const breakdownDownPaymentRwf = breakdownPriceRwf === null
    ? 0
    : breakdownPriceRwf * breakdown.downPercent / 100;
  const currentPrincipalAndInterestRwf = breakdownPriceRwf === null
    ? null
    : monthlyLoanPayment(
        Math.max(0, breakdownPriceRwf - breakdownDownPaymentRwf),
        breakdown.interestRate,
        breakdown.loanYears
      );
  const breakdownHomeInsuranceMonthlyRwf = isLand ? 0 : breakdown.homeInsuranceAnnualRwf / 12;
  const breakdownUtilitiesMonthlyRwf = breakdown.utilitiesIncluded
    ? breakdown.waterMonthlyRwf + breakdown.gasMonthlyRwf + breakdown.internetMonthlyRwf + breakdown.electricityMonthlyRwf
    : 0;
  const monthlyPaymentTotalRwf = currentPrincipalAndInterestRwf === null || tax.monthlyRwf === null
    ? null
    : currentPrincipalAndInterestRwf + tax.monthlyRwf + breakdownHomeInsuranceMonthlyRwf +
      breakdown.hoaMonthlyRwf + breakdownUtilitiesMonthlyRwf;
  const payment = useMemo(() => profile
    ? calculate(profile, priceReferenceRwf, tax.monthlyRwf, breakdownHomeInsuranceMonthlyRwf)
    : null, [profile, priceReferenceRwf, tax.monthlyRwf, breakdownHomeInsuranceMonthlyRwf]);
  const withinAbility = Boolean(
    saved && payment && priceReferenceRwf !== null &&
    priceReferenceRwf <= payment.maxPriceRwf
  );
  const abilityLabel = !saved ? "Not within"
    : monthlyPaymentTotalRwf === null ? "Estimate incomplete"
      : withinAbility ? "Within" : "Not within";

  function openForm() {
    setDraft(profile ? {
      location: profile.location,
      credit: profile.credit,
      income: formatRwfInput(profile.incomeAmountRwf),
      incomeFrequency: profile.incomeFrequency,
      down: formatRwfInput(Math.max(profile.downPaymentRwf, minimumDownPaymentRwf)),
      debt: formatRwfInput(profile.monthlyDebtRwf)
    } : defaultFormValues(initialDistrict, priceReferenceRwf === null ? 0 : priceReferenceRwf * 0.2));
    setFormErrors({});
    setModal("form");
  }

  function openResult() {
    if (!profile) {
      openForm();
      return;
    }
    const result = calculate(profile, priceReferenceRwf, tax.monthlyRwf, breakdownHomeInsuranceMonthlyRwf);
    setTargetPaymentInput(formatRwfInput(result.targetPaymentRwf));
    setDownPaymentInput(formatRwfInput(result.downPaymentRwf));
    setShowMeaning(false);
    setModal("result");
  }

  function closeModal() {
    setModal(null);
  }

  function submitForm() {
    const incomeAmountRwf = numberFromInput(draft.income);
    const incomeRwf = incomeAmountRwf;
    const downRwf = numberFromInput(draft.down);
    const debtRwf = numberFromInput(draft.debt);
    const errors: Record<string, string> = {};
    if (incomeRwf <= 0) errors.income = "Enter your income amount.";
    if (downRwf < minimumDownPaymentRwf) {
      errors.down = "Down payment must be at least " + formatRwf(minimumDownPaymentRwf) + " (3% of the property price).";
    }
    if (!draft.debt.trim()) errors.debt = "Enter your monthly debt.";
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    const nextProfile: Profile = {
      location: draft.location,
      credit: draft.credit,
      annualIncomeRwf: incomeRwf,
      incomeAmountRwf,
      incomeFrequency: draft.incomeFrequency,
      downPaymentRwf: downRwf,
      monthlyDebtRwf: debtRwf,
      targetPaymentRwf: null
    };
    setProfile(nextProfile);
    setSaved(true);
    const initial = calculate(nextProfile, priceReferenceRwf, tax.monthlyRwf, breakdownHomeInsuranceMonthlyRwf);
    setTargetPaymentInput(formatRwfInput(initial.targetPaymentRwf));
    setDownPaymentInput(formatRwfInput(downRwf));
    setModal("result");
  }

  function updateTargetPayment(value: string) {
    const requested = numberFromInput(value);
    const clamped = payment ? Math.min(requested, payment.maxPaymentRwf) : requested;
    setTargetPaymentInput(value);
    setProfile((current) => current ? { ...current, targetPaymentRwf: clamped } : current);
  }

  function updateDownPayment(value: string) {
    setDownPaymentInput(value);
    if (!profile) return;
    setProfile((current) => current ? { ...current, downPaymentRwf: Math.max(numberFromInput(value), minimumDownPaymentRwf) } : current);
  }

  function updateSlider(value: number) {
    if (!profile || !payment) return;
    const targetPrice = Math.min(
      payment.maxPriceRwf,
      payment.downPaymentRwf + (payment.maxPriceRwf - payment.downPaymentRwf) * (value / 1000)
    );
    const targetPrincipal = Math.max(0, targetPrice - payment.downPaymentRwf);
    const nextPayment = monthlyLoanPayment(targetPrincipal) + (tax.monthlyRwf ?? 0) + (breakdownHomeInsuranceMonthlyRwf ?? 0);
    setProfile((current) => current ? { ...current, targetPaymentRwf: nextPayment } : current);
    setTargetPaymentInput(formatRwfInput(nextPayment));
  }

  function toggleBreakdown(key: string) {
    setOpenBreakdown((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  }

  const comparisonRows = priceReferenceRwf === null
    ? []
    : [5, 10, 20, 25].map((downPercent) => {
        const down = priceReferenceRwf * downPercent / 100;
        const monthly = monthlyLoanPayment(priceReferenceRwf - down, breakdown.interestRate, breakdown.loanYears) +
          (tax.monthlyRwf ?? 0) + (breakdownHomeInsuranceMonthlyRwf ?? 0);
        return { downPercent, down, monthly };
      });

  const infoCopy: Record<string, { title: string; body: string }> = {
    income: { title: "Annual income", body: "Your total yearly income before taxes. It is divided by 12 to get monthly income. The maximum payment estimate is 50% of monthly income, minus monthly debt. The starting target is 28% of monthly income." },
    debt: { title: "Monthly debt", body: "Your total monthly loan, credit-card and other debt payments. These reduce the amount available for a monthly property payment." },
    targetPayment: { title: "Target payment", body: "The monthly amount you choose to spend. The estimate uses the selected home price, down payment, interest rate, loan term and connected Rwanda property-tax estimate." },
    downPayment: { title: "Down payment", body: "The amount you pay upfront toward the property price, before financing the remaining balance." },
    closingCosts: { title: "Closing costs", body: "Additional costs paid to complete a property purchase. A verified Rwanda lender and transaction-fee estimate is not connected, so no amount is shown." },
    interestRate: { title: "Your estimated interest rate", body: "The current planning calculation uses a 12% annual interest-rate assumption. This is not a lender quote or an approval." },
    apr: { title: "What is APR?", body: "Annual Percentage Rate expresses the cost of borrowing, including interest and certain loan fees. A Rwanda lender-specific APR is not connected." }
  };
  const infoModalContent = infoKey && infoCopy[infoKey]
    ? createPortal(
        <div className={styles.backdrop} onMouseDown={(event) => {
          if (event.target === event.currentTarget) setInfoKey(null);
        }}>
          <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="homeLoanInfoTitle">
            <header className={styles.dialogHeader}>
              <span />
              <h3 id="homeLoanInfoTitle">{infoCopy[infoKey].title}</h3>
              <button className={styles.closeButton} type="button" aria-label="Close" onClick={() => setInfoKey(null)}><X size={17} /></button>
            </header>
            <div className={styles.dialogBody}><p>{infoCopy[infoKey].body}</p></div>
          </section>
        </div>,
        document.body
      )
    : null;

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
              {modal === "result" ? (
                <button className={styles.editButton} type="button" onClick={openForm}>
                  <Pencil size={13} aria-hidden="true" /> Edit
                </button>
              ) : <span />}
              <h3 id="homeLoanDialogTitle">
                {modal === "form" ? <>BuyAbility<sup>SM</sup></> : <>Your BuyAbility<sup>SM</sup></>}
              </h3>
              <button className={styles.closeButton} type="button" aria-label="Close" onClick={closeModal}>
                <X size={17} />
              </button>
            </header>

            {modal === "form" ? (
              <>
                <div className={styles.dialogBody}>
                  <svg className={styles.formIllustration} width="210" height="150" viewBox="0 0 210 150" aria-hidden="true">
                    <circle cx="100" cy="82" r="58" fill="#f3e4e0" />
                    <rect x="104" y="10" width="92" height="26" rx="13" fill="#1d1d24" />
                    <text x="150" y="28" fontSize="12" fontWeight="700" fill="#fff" textAnchor="middle">Within BuyAbility</text>
                    <path d="M112 36l-8 10 18-8z" fill="#1d1d24" />
                    <path d="M52 132c0-34 14-52 36-52s30 20 30 52z" fill="#3e6c58" />
                    <circle cx="78" cy="62" r="19" fill="#8a5a44" />
                    <path d="M58 60c0-22 36-26 40-2-8-8-24-8-40 2z" fill="#2a1d1c" />
                    <circle cx="62" cy="64" r="4" fill="#f2b84b" />
                    <path d="M104 90l40-6 8 30-44 6z" fill="#f0b94a" />
                    <rect x="106" y="62" width="52" height="34" rx="3" fill="#3c4a6b" transform="rotate(-8 106 62)" />
                    <rect x="112" y="68" width="40" height="22" fill="#e9eefc" transform="rotate(-8 112 68)" />
                  </svg>
                  <h4>Find property in your budget</h4>
                  <p className={styles.dialogIntro}>Estimate what you can afford using your income, debts and this property’s price.</p>
                  <p className={styles.requiredNote}><span>*</span> indicates a required field</p>

                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span>Location <b>*</b></span>
                      <select
                        value={draft.location}
                        onChange={(event) => updateDraft("location", event.target.value)}
                      >
                        {RWANDA_DISTRICTS.map((district) => <option key={district} value={district}>{district}</option>)}
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span>Credit score <b>*</b></span>
                      <select
                        value={draft.credit}
                        onChange={(event) => updateDraft("credit", event.target.value)}
                      >
                        {CREDIT_SCORE_OPTIONS.map((credit) => <option key={credit}>{credit}</option>)}
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span>Annual income <b>*</b> <button className={styles.infoButton} type="button" aria-label="About annual income" onClick={() => setInfoKey("income")}><Info size={13} /></button></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={draft.income}
                          onChange={(event) => updateDraft("income", event.target.value)}
                          onBlur={(event) => commitNumericDraft("income", event.currentTarget.value)}
                          onKeyDown={handleNumericFieldKeyDown}
                          aria-invalid={Boolean(formErrors.income)}
                        />
                        <small>/year</small>
                      </div>
                      <small className={styles.help}>Pre-tax income. Converted to an annual amount for the estimate.</small>
                      {formErrors.income && <small className={styles.error}>{formErrors.income}</small>}
                    </label>
                    <label className={styles.field}>
                      <span>Down payment <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={draft.down}
                          onChange={(event) => updateDraft("down", event.target.value)}
                          onBlur={(event) => commitNumericDraft("down", event.currentTarget.value)}
                          onKeyDown={handleNumericFieldKeyDown}
                          aria-invalid={Boolean(formErrors.down)}
                        />
                      </div>
                      <small className={styles.help}>
                        At least {minimumDownPaymentRwf > 0 ? formatRwf(minimumDownPaymentRwf) : "3% of the selected property price"}.
                      </small>
                      {formErrors.down && <small className={styles.error}>{formErrors.down}</small>}
                    </label>
                    <label className={styles.field}>
                      <span>Monthly debt <b>*</b> <button className={styles.infoButton} type="button" aria-label="About monthly debt" onClick={() => setInfoKey("debt")}><Info size={13} /></button></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          value={draft.debt}
                          onChange={(event) => updateDraft("debt", event.target.value)}
                          onBlur={(event) => commitNumericDraft("debt", event.currentTarget.value)}
                          onKeyDown={handleNumericFieldKeyDown}
                          aria-invalid={Boolean(formErrors.debt)}
                        />
                        <small>/month</small>
                      </div>
                      <small className={styles.help}>Loans, credit cards, alimony</small>
                      {formErrors.debt && <small className={styles.error}>{formErrors.debt}</small>}
                    </label>
                  </div>
                </div>
                <footer className={styles.dialogFooter}>
                  <button className={styles.primaryButton} type="button" onClick={submitForm}>
                    Get your BuyAbility<sup>SM</sup>
                  </button>
                </footer>
              </>
            ) : profile && payment ? (
              <>
                <div className={styles.dialogBody}>
                  <div className={styles.targetHeader}>Target home price</div>
                  <div className={styles.targetPrice}>{formatRwf(payment.targetPriceRwf)}</div>
                  {tax.monthlyRwf === null ? <p className={styles.paymentNote}>Property tax is unavailable because the registered parcel area is missing.</p> : null}
                  <button className={styles.meaningButton} type="button" onClick={() => setShowMeaning(!showMeaning)}>
                    What this means
                  </button>
                  {showMeaning && (
                    <p className={styles.meaningText}>
                      Your target price is based on the monthly payment you choose and your down payment. Your max is the maximum monthly payment estimate from your annual income, less your current monthly debt.
                    </p>
                  )}

                  <div className={styles.sliderBlock}>
                    <input
                      type="range"
                      min="0"
                      max="1000"
                      value={payment.maxPriceRwf <= payment.downPaymentRwf ? 0 : Math.round(Math.min(1000, Math.max(0, ((payment.targetPriceRwf - payment.downPaymentRwf) / (payment.maxPriceRwf - payment.downPaymentRwf)) * 1000)))}
                      onChange={(event) => updateSlider(Number(event.target.value))}
                      aria-label="Target home price"
                    />
                    <div className={styles.sliderLabels}>
                      <span>RWF 0</span>
                      <span>Max property price: {formatRwf(payment.maxPriceRwf)}</span>
                    </div>
                  </div>

                  <div className={styles.resultInputs}>
                    <label className={styles.field}>
                      <span>Target payment <button className={styles.infoButton} type="button" aria-label="About target payment" onClick={() => setInfoKey("targetPayment")}><Info size={13} /></button></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={targetPaymentInput}
                          onChange={(event) => updateTargetPayment(event.target.value)}
                          onBlur={() => {
                            const requested = numberFromInput(targetPaymentInput);
                            const clamped = Math.min(requested, payment.maxPaymentRwf);
                            setTargetPaymentInput(formatRwfInput(clamped));
                            setProfile((current) => current ? { ...current, targetPaymentRwf: clamped } : current);
                          }}
                        />
                        <small>/mo</small>
                      </div>
                    </label>
                    <label className={styles.field}>
                      <span>Down payment <button className={styles.infoButton} type="button" aria-label="About down payment" onClick={() => setInfoKey("downPayment")}><Info size={13} /></button></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={downPaymentInput}
                          onChange={(event) => updateDownPayment(event.target.value)}
                          onBlur={() => {
                            const minimum = Math.max(numberFromInput(downPaymentInput), minimumDownPaymentRwf);
                            setDownPaymentInput(formatRwfInput(minimum));
                            setProfile((current) => current ? { ...current, downPaymentRwf: minimum } : current);
                          }}
                        />
                      </div>
                      <small className={styles.help}>At least {minimumDownPaymentRwf > 0 ? formatRwf(minimumDownPaymentRwf) : "3% of the selected property price"}.</small>
                    </label>
                    <div className={styles.resultRow}>
                      <span>Est. closing costs <button className={styles.infoButton} type="button" aria-label="About closing costs" onClick={() => setInfoKey("closingCosts")}><Info size={13} /></button></span>
                      <strong>Not connected</strong>
                    </div>
                    <div className={styles.resultRow}>
                      <span>Monthly maximum payment</span>
                      <strong>{formatRwf(payment.maxPaymentRwf)}/mo</strong>
                    </div>
                    <button className={styles.textAction} type="button" onClick={openForm}>
                      <Pencil size={13} /> Edit your info
                    </button>
                  </div>

                          <div className={styles.offerDetails}>
                    <h4>What Taiseel Home Loans could offer</h4>
                    <div><span>Max home price</span><strong>{formatRwf(payment.maxPriceRwf)}</strong></div>
                    <div><span>Max payment</span><strong>{formatRwf(payment.maxPaymentRwf)}/mo</strong></div>
                    <div><span>Loan option</span><strong>{LOAN_TERM_YEARS} Year Fixed</strong></div>
                    <div><span>Your est. interest rate <button className={styles.infoButton} type="button" aria-label="About interest rate" onClick={() => setInfoKey("interestRate")}><Info size={13} /></button></span><strong>{ANNUAL_INTEREST_RATE}%</strong></div>
                    <div><span>APR <button className={styles.infoButton} type="button" aria-label="About APR" onClick={() => setInfoKey("apr")}><Info size={13} /></button></span><strong>Not connected</strong></div>
                    <div><span>Points</span><strong>Not connected</strong></div>
                    <button className={styles.primaryButton} type="button" onClick={() => setToast("Pre-qualification is not connected. Nothing was submitted.")}>
                      Get pre-qualified
                    </button>
                  </div>
                </div>
                <footer className={styles.dialogFooter}>
                  <button className={styles.primaryButton} type="button" onClick={() => {
                    setSaved(true);
                    setModal(null);
                    setToast("BuyAbility estimate updated for this page.");
                  }}>
                    Save preferences
                  </button>
                  <p className={styles.privacyNote}>Your inputs update this property estimate in the current page. No lender application is submitted.</p>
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
        </div>
        <div className={styles.offerLayout}>
          <div className={styles.offerMain}>
            <span className={styles.mutedLabel}>Choose an offer strength</span>
            <div className={styles.offerOptions} role="group" aria-label="Offer strength">
              {(Object.keys(OFFER_STRENGTHS) as OfferStrength[]).map((strength) => (
                <button
                  key={strength}
                  className={styles.offerOption}
                  type="button"
                  aria-pressed={offerStrength === strength}
                  onClick={() => setOfferStrength(strength)}
                >
                  {strength}
                </button>
              ))}
            </div>
            <p className={styles.listPrice}>
              {priceReferenceLabel}: <strong>{priceReferenceRwf === null ? "Unavailable" : formatRwfMillions(priceReferenceRwf)}</strong>
            </p>
            <div className={styles.offerAmount}>
              {offerPriceGuide === null
                ? "Not available"
                : offerPriceGuide.minimumRwf === null
                  ? `Below ${formatRwfMillions(offerPriceGuide.maximumRwf!)}`
                  : offerPriceGuide.maximumRwf === null
                    ? `${formatRwfMillions(offerPriceGuide.minimumRwf)}+`
                    : `${formatRwfMillions(offerPriceGuide.minimumRwf)} – ${formatRwfMillions(offerPriceGuide.maximumRwf)}`}
            </div>
            <span className={styles.chance + " " + styles[currentOffer.tone]}>
              {priceReferenceRwf === null ? "A linked reference price is required." : currentOffer.label}
            </span>
            <div className={styles.abilityStatus}>
              {withinAbility ? <CircleCheck size={22} className={styles.abilityStatusSuccess} aria-hidden="true" /> : <Minus size={22} aria-hidden="true" />}
              <div>
                <strong>{abilityLabel} BuyAbility<sup>SM</sup></strong>
                {saved && payment && <small>Your max: {formatRwf(payment.maxPriceRwf)}</small>}
              </div>
              <button type="button" onClick={openResult}>Edit</button>
            </div>
            {!saved && (
              <div className={styles.setupPrompt}>
                <Calculator size={28} aria-hidden="true" />
                <div>
                  <strong>Unlock more with BuyAbility<sup>SM</sup></strong>
                  <p>Enter your income, down payment and monthly debt to see your estimated buying limit.</p>
                  <button type="button" onClick={openForm}>Set up BuyAbility<sup>SM</sup></button>
                </div>
              </div>
            )}
            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              
            </div>
             
          </div>

          <div className={styles.marketSummary}>
            <div className={styles.marketRow}><Home size={22} /><strong>Market conditions unavailable</strong></div>
            <div className={styles.marketRow}><CalendarDays size={22} /><strong>Days on market unavailable</strong></div>
            <p>Local market conditions and listing duration are unavailable for this property.</p>
            <button className={styles.marketAbout} type="button" onClick={() => setToast("Offer Insights compares an offer with the list price and local market conditions.")}>
              <Info size={18} /> About Offer Insights
            </button>
          </div>
        </div>
      </section>

      <div className={styles.rule} />

      <section className={styles.marketValue} aria-labelledby="marketValueHeading">
        <h3 id="marketValueHeading">Estimated market value</h3>
        <div className={styles.marketValueGrid}>
          <div><span>Zestimate®</span><strong>{isValidRwfPrice(estimatedPriceRwf) ? formatRwfMillions(estimatedPriceRwf) : "RWF --"}</strong></div>
          <div><span>Estimated sales range</span><strong>RWF -- – RWF --</strong></div>
          <div><span>Rent Zestimate®</span><strong>RWF --/mo</strong></div>
        </div>
      </section>

      <button className={styles.marketAbout} type="button" onClick={() => setToast("District assessor information is not connected in this build.")}>
        Find assessor info on the district website
      </button>

      <div className={styles.rule} />

      <section className={styles.paymentSection} aria-labelledby="buyAbilityPaymentHeading">
        <h3 id="buyAbilityPaymentHeading">BuyAbility<sup>SM</sup> payment</h3>
        <div className={styles.paymentGrid}>
          <div className={styles.paymentSummary}>
            <span className={styles.mutedLabel}>Est. payment</span>
            <strong className={styles.monthlyPayment}>
              {monthlyPaymentTotalRwf !== null
                ? formatRwf(monthlyPaymentTotalRwf) + "/mo"
                : currentPrincipalAndInterestRwf !== null && breakdownHomeInsuranceMonthlyRwf !== null
                  ? formatRwf(currentPrincipalAndInterestRwf + breakdownHomeInsuranceMonthlyRwf) + "/mo + tax"
                  : "RWF --"}
            </strong>
            {profile && payment && monthlyPaymentTotalRwf !== null && (() => {
              const gapRwf = Math.round(payment.targetPaymentRwf - monthlyPaymentTotalRwf);
              return (
                <div className={styles.targetStatus + (gapRwf < 0 ? " " + styles.targetStatusOver : "")}>
                  <strong>{gapRwf === 0 ? "On target" : gapRwf > 0 ? "Under target" : "Over target"}</strong>
                  {gapRwf !== 0 && <span>by {formatRwf(Math.abs(gapRwf), 100)}/mo</span>}
                </div>
              );
            })()}
            <div className={styles.paymentBar} aria-label="Payment composition">
              <span style={{ flex: currentPrincipalAndInterestRwf ?? 0.001 }} />
              <span style={{ flex: 0.001 }} />
              <span style={{ flex: tax.monthlyRwf ?? 0.001 }} />
              <span style={{ flex: breakdownHomeInsuranceMonthlyRwf || 0.001 }} />
              <span style={{ flex: breakdown.hoaMonthlyRwf || 0.001 }} />
              <span style={{ flex: breakdownUtilitiesMonthlyRwf || 0.001 }} />
            </div>
            <div className={styles.paymentLine}><span>Principal &amp; interest</span><strong>{formatRwf(currentPrincipalAndInterestRwf)}</strong></div>
            <div className={styles.paymentLine}><span>Mortgage insurance</span><strong>{breakdown.includeMortgageInsurance && breakdown.downPercent < 20 ? "Not connected" : "RWF 0"}</strong></div>
            <div className={styles.paymentLine}><span>Property taxes</span><strong>{formatRwf(tax.monthlyRwf)}</strong></div>
            <div className={styles.paymentLine}><span>Home insurance</span><strong>{isLand ? "N/A" : formatRwf(breakdownHomeInsuranceMonthlyRwf)}</strong></div>
            <div className={styles.paymentLine}><span>HOA fees</span><strong>{formatRwf(breakdown.hoaMonthlyRwf)}</strong></div>
            <div className={styles.paymentLine}><span>Utilities</span><strong>{breakdown.utilitiesIncluded ? formatRwf(breakdownUtilitiesMonthlyRwf) : "Not included"}</strong></div>
            {tax.monthlyRwf === null ? <p className={styles.paymentNote}>The total excludes property tax because the required parcel area or property value is missing.</p> : null}
          </div>

          <div className={styles.knowAbility}>
            <h4>Know your BuyAbility<sup>SM</sup></h4>
            <p>Tell us a few details to see if this home is a good fit for you.</p>
            <div className={styles.targetSummary}>
              <span>Your target <strong>{payment ? formatRwf(payment.targetPriceRwf) : "RWF --"}</strong></span>
              <span>Your max <strong>{payment ? formatRwf(payment.maxPaymentRwf) + "/mo" : "RWF --"}</strong></span>
            </div>
            <button className={styles.outlineButton} type="button" onClick={openForm}>
              <Calculator size={14} /> Customize with BuyAbility<sup>SM</sup>
            </button>
            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              
            </div>
          </div>
        </div>

        <div className={styles.comparison}>
          <button className={styles.compareButton} type="button" aria-expanded={showComparison} onClick={() => setShowComparison(!showComparison)}>
            <Sparkles size={14} /> Compare down payment options <ChevronDown size={13} />
          </button>
          {showComparison && (
            <div className={styles.comparisonRows}>
              {comparisonRows.length === 0 ? (
                <p>No parcel price or estimate is available for this comparison.</p>
              ) : comparisonRows.map((row) => (
                <div key={row.downPercent}>
                  <span>{row.downPercent}% down ({formatRwf(row.down)})</span>
                  <strong>{formatRwf(row.monthly, 100)}/mo</strong>
                </div>
              ))}
            </div>
          )}
          {showComparison && tax.monthlyRwf === null ? <p className={styles.paymentNote}>Comparison excludes property tax because the parcel-specific tax assessment is not connected.</p> : null}
        </div>

        <div className={styles.breakdown}>
          <h4>Payment breakdown</h4>
          <p>Explore the cost of this home by adjusting the details below.</p>
          {(() => {
            const price = breakdown.homePriceRwf || priceReferenceRwf || 0;
            const down = price * breakdown.downPercent / 100;
            const principal = Math.max(0, price - down);
            const monthlyRate = breakdown.interestRate / 1200;
            const months = breakdown.loanYears * 12;
            const factor = Math.pow(1 + monthlyRate, months);
            const principalInterest = principal <= 0 ? 0 : monthlyRate === 0
              ? principal / months
              : principal * monthlyRate * factor / (factor - 1);
            const propertyTax = tax.monthlyRwf ?? 0;
            const homeInsurance = isLand ? 0 : breakdown.homeInsuranceAnnualRwf / 12;
            const mortgageInsurance = breakdown.includeMortgageInsurance && breakdown.downPercent < 20
              ? null
              : 0;
            const utilities = breakdown.utilitiesIncluded
              ? breakdown.waterMonthlyRwf + breakdown.gasMonthlyRwf + breakdown.internetMonthlyRwf + breakdown.electricityMonthlyRwf
              : 0;
            const rows = [
              { key: "principal", label: "Principal & interest", value: principalInterest, detail: "Home price, down payment, loan program and interest rate." },
              { key: "mortgageInsurance", label: "Mortgage insurance", value: mortgageInsurance, detail: mortgageInsurance === null ? "Mortgage insurance is not connected to a Rwanda lender or insurer. No amount is included in the estimated total." : "Not included." },
              { key: "tax", label: "Property taxes", value: propertyTax, detail: tax.note },
              { key: "insurance", label: "Home insurance", value: homeInsurance, detail: isLand ? "Not applicable for land." : "Enter the annual home-insurance amount below." },
              { key: "hoa", label: "HOA fees", value: breakdown.hoaMonthlyRwf, detail: "Monthly homeowners association or shared-property fees." },
              { key: "utilities", label: "Utilities", value: utilities, detail: breakdown.utilitiesIncluded ? "Included utilities are added to the monthly estimate." : "Utilities are not included in the monthly estimate." }
            ];
            return rows.map((item) => {
              const isOpen = openBreakdown.includes(item.key);
              return (
                <div className={styles.accordion} key={item.key}>
                  <button type="button" aria-expanded={isOpen} onClick={() => toggleBreakdown(item.key)}>
                    <strong>{item.label}</strong>
                    <span>{item.value === null ? "Not connected" : item.key === "insurance" && isLand ? "N/A" : item.key === "utilities" && !breakdown.utilitiesIncluded ? "Not included" : formatRwf(item.value)}<ChevronDown size={13} className={isOpen ? styles.rotated : ""} /></span>
                  </button>
                  {isOpen && (
                    <div className={styles.breakdownEditor}>
                      <p>{item.detail}</p>
                      {item.key === "principal" && (
                        <>
                          <label>Home price <input inputMode="numeric" value={formatRwfInput(price)} onChange={(event) => setBreakdown((current) => ({ ...current, homePriceRwf: numberFromInput(event.target.value) }))} /></label>
                          <label>Down payment amount <input inputMode="numeric" value={formatRwfInput(down)} onChange={(event) => setBreakdown((current) => ({ ...current, downPercent: price > 0 ? Math.min(100, Math.max(0, numberFromInput(event.target.value) / price * 100)) : 0 }))} /></label>
                          <label>Down payment <input type="number" min="0" max="100" value={breakdown.downPercent} onChange={(event) => setBreakdown((current) => ({ ...current, downPercent: Math.min(100, Math.max(0, Number(event.target.value) || 0)) }))} />%</label>
                          <label>Loan program <select value={breakdown.loanYears} onChange={(event) => setBreakdown((current) => ({ ...current, loanYears: Number(event.target.value) }))}><option value="30">30-year fixed</option><option value="20">20-year fixed</option><option value="15">15-year fixed</option></select></label>
                          <label>Interest rate <input type="number" min="0" step="0.01" value={breakdown.interestRate} onChange={(event) => setBreakdown((current) => ({ ...current, interestRate: Math.max(0, Number(event.target.value) || 0) }))} />%</label>
                          <button className={styles.marketAbout} type="button" onClick={() => setToast("Current Rwanda lender rates are not connected in this build.")}>See current rates</button>
                        </>
                      )}
                      {item.key === "mortgageInsurance" && (
                        <>
                          <label className={styles.breakdownCheck}><input type="checkbox" checked={breakdown.includeMortgageInsurance} onChange={(event) => setBreakdown((current) => ({ ...current, includeMortgageInsurance: event.target.checked }))} /> Include mortgage insurance</label>
                          <p>Mortgage insurance may be required for down payments below 20%. A Rwanda lender rate is not connected, so no amount is included.</p>
                        </>
                      )}
                      {item.key === "tax" && (
                        <>
                          <p>{tax.note}</p>
                          {isLand ? (
                            <>
                              <label>Plot size <input inputMode="decimal" value={String(taxParcelAreaSqm)} onChange={(event) => setTaxParcelAreaSqm(Math.max(0, Number(event.target.value) || 0))} /> sqm</label>
                              <label>Rate per sqm <input inputMode="decimal" min="0" max="80" value={taxLandRateRwf} onChange={(event) => setTaxLandRateRwf(Math.min(80, Math.max(0, Number(event.target.value) || 0)))} /> RWF/year</label>
                            </>
                          ) : (
                            <>
                              <label>Home price <strong>{formatRwf(priceReferenceRwf)}</strong></label>
                              <label>Tax rate <input inputMode="decimal" min="0" max="0.5" step="0.1" value={buildingTaxRatePercent} onChange={(event) => setBuildingTaxRatePercent(Math.max(0, Number(event.target.value) || 0))} />%</label>
                            </>
                          )}
                        </>
                      )}
                      {item.key === "insurance" && !isLand && (
                        <>
                          <label>Home insurance <input inputMode="numeric" value={formatRwfInput(breakdown.homeInsuranceAnnualRwf)} onChange={(event) => setBreakdown((current) => ({ ...current, homeInsuranceAnnualRwf: numberFromInput(event.target.value) }))} /> /year</label>
                          <p>Home insurance protects the building and property. Enter the annual premium amount.</p>
                        </>
                      )}
                      {item.key === "hoa" && (
                        <>
                          <label>HOA fees <input inputMode="numeric" value={formatRwfInput(breakdown.hoaMonthlyRwf)} onChange={(event) => setBreakdown((current) => ({ ...current, hoaMonthlyRwf: numberFromInput(event.target.value) }))} /> /month</label>
                          <p>Monthly shared-property or homeowners association fees.</p>
                        </>
                      )}
                      {item.key === "utilities" && (
                        <>
                          <label className={styles.breakdownCheck}><input type="checkbox" checked={breakdown.utilitiesIncluded} onChange={(event) => setBreakdown((current) => ({ ...current, utilitiesIncluded: event.target.checked }))} /> Include utilities in payment</label>
                          <p>Enter monthly water, gas, internet and electricity costs.</p>
                          {(["waterMonthlyRwf", "gasMonthlyRwf", "internetMonthlyRwf", "electricityMonthlyRwf"] as const).map((field) => (
                            <label key={field}>{({ waterMonthlyRwf: "Water/Sewer", gasMonthlyRwf: "Gas", internetMonthlyRwf: "Internet", electricityMonthlyRwf: "Electric" })[field]} <input inputMode="numeric" value={formatRwfInput(breakdown[field])} onChange={(event) => setBreakdown((current) => ({ ...current, [field]: numberFromInput(event.target.value) }))} /> /month</label>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            });
          })()}
          <p>All calculations are estimates and provided for information only. Actual amounts may vary.</p>
        </div>
      </section>

      {infoModalContent}
      {modalContent}
      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </div>
  );
}
