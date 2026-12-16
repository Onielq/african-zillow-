"use client";

import { useMemo, useState } from "react";
import { Calculator, Check, ChevronDown, Home, Info, X } from "lucide-react";
import styles from "./parcel-buyability.module.css";

type Props = {
  parcelName: string;
  estimatedValue: number | null;
  annualPropertyTax: number | null;
};

type BuyerProfile = {
  monthlyIncome: number;
  downPayment: number;
  monthlyDebt: number;
  annualRate: number;
  years: number;
};

const money = (value: number) => "RWF " + new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(Math.round(value));
const monthlyPayment = (principal: number, annualRate: number, years: number) => {
  const months = years * 12;
  const rate = annualRate / 1200;
  if (months <= 0 || principal <= 0) return 0;
  if (rate === 0) return principal / months;
  return principal * rate / (1 - Math.pow(1 + rate, -months));
};
const loanAmountForPayment = (payment: number, annualRate: number, years: number) => {
  const months = years * 12;
  const rate = annualRate / 1200;
  if (months <= 0 || payment <= 0) return 0;
  return rate === 0 ? payment * months : payment * (1 - Math.pow(1 + rate, -months)) / rate;
};

export function ParcelBuyAbility({ parcelName, estimatedValue, annualPropertyTax }: Props) {
  const [offerStrength, setOfferStrength] = useState<"Strong" | "Competitive" | "Moderate" | "Weak">("Competitive");
  const [modal, setModal] = useState<"form" | "result" | null>(null);
  const [profile, setProfile] = useState<BuyerProfile | null>(null);
  const [draft, setDraft] = useState({ monthlyIncome: "", downPayment: "", monthlyDebt: "0", annualRate: "16", years: "20" });
  const [saved, setSaved] = useState(false);\n  const [targetPriceOverride, setTargetPriceOverride] = useState<number | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);

  const result = useMemo(() => {
    if (!profile) return null;
    const affordableMonthlyLoan = Math.max(0, profile.monthlyIncome * 0.35 - profile.monthlyDebt);
    const maxLoan = loanAmountForPayment(affordableMonthlyLoan, profile.annualRate, profile.years);
    const maxPrice = maxLoan + profile.downPayment;
    const targetLoan = Math.max(0, Math.min(maxLoan, (estimatedValue ?? maxPrice) - profile.downPayment));
    const targetPrice = targetLoan + profile.downPayment;
    const monthlyPI = monthlyPayment(targetLoan, profile.annualRate, profile.years);
    const monthlyTax = annualPropertyTax !== null ? annualPropertyTax / 12 : null;
    return { affordableMonthlyLoan, maxLoan, maxPrice, targetPrice, monthlyPI, monthlyTax, totalMonthly: monthlyPI + (monthlyTax ?? 0) };
  }, [profile, estimatedValue, annualPropertyTax, targetPriceOverride]);

  const offerPercent = offerStrength === "Strong" ? 1 : offerStrength === "Competitive" ? 0.98 : offerStrength === "Moderate" ? 0.95 : 0.9;
  const offerValue = estimatedValue !== null ? estimatedValue * offerPercent : null;
  const offerLabels = {
    Strong: "At estimated market value",
    Competitive: "2% below estimated value",
    Moderate: "5% below estimated value",
    Weak: "10% below estimated value"
  } as const;

  function openForm() {
    if (profile) setDraft({
      monthlyIncome: String(profile.monthlyIncome),
      downPayment: String(profile.downPayment),
      monthlyDebt: String(profile.monthlyDebt),
      annualRate: String(profile.annualRate),
      years: String(profile.years)
    });
    setModal("form");
  }
  function calculate() {
    const monthlyIncome = Number(draft.monthlyIncome);
    const downPayment = Number(draft.downPayment);
    const monthlyDebt = Number(draft.monthlyDebt);
    const annualRate = Number(draft.annualRate);
    const years = Number(draft.years);
    if (![monthlyIncome, downPayment, monthlyDebt, annualRate, years].every(Number.isFinite) ||
      monthlyIncome <= 0 || downPayment < 0 || monthlyDebt < 0 || annualRate < 0 || annualRate > 100 || years < 1 || years > 40) return;
    setProfile({ monthlyIncome, downPayment, monthlyDebt, annualRate, years });
    setSaved(false);
    setModal("result");
  }

  return (
    <section className={styles.panel} aria-label="Taiseel Home Loans and offer insights">
      <div className={styles.panelHeader}>
        <div><span className={styles.eyebrow}>PARCEL FINANCING</span><h3>Offer insights</h3></div>
        <span className={styles.brand}><Home size={15} /> Taiseel Home Loans</span>
      </div>
      <div className={styles.offerGrid}>
        <div>
          <span className={styles.label}>Choose an offer strength</span>
          <div className={styles.offerOptions}>
            {(["Strong", "Competitive", "Moderate", "Weak"] as const).map((level) => (
              <button key={level} type="button" aria-pressed={offerStrength === level} className={offerStrength === level ? styles.offerActive : styles.offerButton} onClick={() => setOfferStrength(level)}>{level}</button>
            ))}
          </div>
          <div className={styles.offerEstimate}>
            <span>Indicative offer value</span>
            <strong>{offerValue !== null ? money(offerValue) : "Market estimate unavailable"}</strong>
            <small>{estimatedValue !== null ? offerLabels[offerStrength] : "A verified parcel value is needed to estimate an offer."}</small>\n            {saved && result ? <small className={styles.budgetFit}>{offerValue !== null && offerValue <= result.maxPrice ? "Within your saved BuyAbility" : "Above your saved BuyAbility"}</small> : null}
          </div>
        </div>
        <div className={styles.offerNote}>
          <strong><Info size={16} /> Before making an offer</strong>
          <p>This is a negotiation reference, not a prediction that a seller will accept. Compare the asking price, title, zoning, access and recent transaction evidence.</p>
          <span>{parcelName}</span>
        </div>
      </div>

      <div className={styles.financeGrid}>
        <div className={styles.paymentCard}>
          <span className={styles.label}>Estimated monthly payment</span>
          <strong className={styles.monthlyTotal}>{result ? money(result.totalMonthly) + "/mo" : "Set your BuyAbility"}</strong>
          <div className={styles.paymentRows}>
            <div><span>Principal &amp; interest</span><b>{result ? money(result.monthlyPI) : "—"}</b></div>
            <div><span>Property taxes</span><b>{result?.monthlyTax !== null && result?.monthlyTax !== undefined ? money(result.monthlyTax) : "Not available"}</b></div>
            <div><span>Home insurance</span><b>Not included</b></div>
          </div>
          <small>Loan estimate only. Bank fees, insurance and other ownership costs are not included unless shown.</small>
        </div>
        <div className={styles.buyabilityCard}>
          <h4>Know your BuyAbility</h4>
          <p>Estimate a home budget from your income, deposit, existing debt and an interest rate supplied by you or your lender.</p>
          {result ? <div className={styles.maxRow}><span>Your max purchase budget</span><strong>{money(result.maxPrice)}</strong></div> : <div className={styles.maxRow}><span>Your max purchase budget</span><strong>Not calculated</strong></div>}
          <button type="button" className={styles.primaryButton} onClick={openForm}><Calculator size={17} /> Customize with BuyAbility</button>
          {saved ? <span className={styles.saved}><Check size={14} /> Preferences saved for this parcel</span> : null}
        </div>
      </div>

      <button className={styles.breakdownToggle} type="button" aria-expanded={showBreakdown} onClick={() => setShowBreakdown((value) => !value)}>
        <span>Payment breakdown</span><ChevronDown size={17} />
      </button>
      {showBreakdown ? <div className={styles.breakdown}>
        <p>Monthly principal and interest are calculated from the loan amount, rate and term. Annual property tax is divided by 12 when a parcel estimate is available.</p>
        <div><span>Loan term</span><b>{profile ? profile.years + " years" : "Set BuyAbility first"}</b></div>
        <div><span>Interest rate</span><b>{profile ? profile.annualRate + "% (entered assumption)" : "Not supplied"}</b></div>
        <div><span>Annual property tax</span><b>{annualPropertyTax !== null ? money(annualPropertyTax) : "Not available"}</b></div>
      </div> : null}

      {modal ? <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
        <section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="taiseel-buyability-title">
          <header className={styles.modalHeader}><h3 id="taiseel-buyability-title">{modal === "form" ? "Customize your BuyAbility" : "Your BuyAbility"}</h3><button type="button" aria-label="Close" onClick={() => setModal(null)}><X size={20} /></button></header>
          {modal === "form" ? <div className={styles.modalBody}>
            <p>Enter your financial details to estimate a purchase budget for this parcel. Your figures stay in this page session.</p>
            <div className={styles.formGrid}>
              <label>Monthly income (RWF)<input inputMode="numeric" type="number" min="1" value={draft.monthlyIncome} onChange={(event) => setDraft((v) => ({ ...v, monthlyIncome: event.target.value }))} placeholder="e.g. 1,500,000" /></label>
              <label>Down payment (RWF)<input inputMode="numeric" type="number" min="0" value={draft.downPayment} onChange={(event) => setDraft((v) => ({ ...v, downPayment: event.target.value }))} placeholder="e.g. 10,000,000" /></label>
              <label>Monthly debt payments (RWF)<input inputMode="numeric" type="number" min="0" value={draft.monthlyDebt} onChange={(event) => setDraft((v) => ({ ...v, monthlyDebt: event.target.value }))} /></label>
              <label>Annual interest rate (%)<input inputMode="decimal" type="number" min="0" max="100" step="0.01" value={draft.annualRate} onChange={(event) => setDraft((v) => ({ ...v, annualRate: event.target.value }))} /></label>
              <label>Loan term (years)<input inputMode="numeric" type="number" min="1" max="40" value={draft.years} onChange={(event) => setDraft((v) => ({ ...v, years: event.target.value }))} /></label>
            </div>
            <small className={styles.disclaimer}>The 35% income allocation is a planning assumption, not a bank approval rule. Replace the rate with a written lender quote.</small>
          </div> : <div className={styles.modalBody}>
            {result ? <>
              <span className={styles.resultEyebrow}>ESTIMATED MAX PURCHASE BUDGET</span>
              <strong className={styles.resultAmount}>{money(result.maxPrice)}</strong>
              <div className={styles.resultRows}>
                <div><span>Estimated loan amount</span><b>{money(result.maxLoan)}</b></div>
                <div><span>Down payment</span><b>{money(profile!.downPayment)}</b></div>
                <div><span>Target monthly principal &amp; interest</span><b>{money(result.monthlyPI)}</b></div>
                <div><span>Estimated property tax / month</span><b>{result.monthlyTax !== null ? money(result.monthlyTax) : "Not available"}</b></div>
              </div>
              <p className={styles.disclaimer}>This is a planning estimate, not a mortgage offer, credit decision or guarantee of affordability.</p>
            </> : null}
          </div>}
          <footer className={styles.modalFooter}>
            {modal === "form" ? <button type="button" className={styles.primaryButton} onClick={calculate}>Calculate my BuyAbility</button> : <>
              <button type="button" className={styles.secondaryButton} onClick={openForm}>Edit details</button>
              <button type="button" className={styles.primaryButton} onClick={() => { setSaved(true); setModal(null); }}>Save preferences</button>
            </>}
          </footer>
        </section>
      </div> : null}
    </section>
  );
}
