"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Calculator,
  CalendarDays,
  Check,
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
  income: number;
  down: number;
  debt: number;
  targetPayment: number | null;
};

type FormValues = {
  location: string;
  credit: string;
  income: string;
  down: string;
  debt: string;
};

type ModalView = "form" | "result" | null;

type TaiseelHomeLoansProps = {
  listingPriceRwf: number | null;
  estimatedPriceRwf: number | null;
};

const FX = 1460;
const OFFER_BASELINE_USD = 439900;
const MIN_DOWN_RWF = 2190000;
const CREDIT_RATES: Record<string, number> = {
  "Below 580": 9.4,
  "580 - 619": 8.6,
  "620 - 659": 7.9,
  "660 - 719": 7.38,
  "720 - 759": 7,
  "760+": 6.75
};
const STATES = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,District of Columbia,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming".split(",");
const OFFER_STRENGTHS = {
  Strong: { multiplier: 438000 / OFFER_BASELINE_USD, chance: "Over 90% chance of a winning offer", tone: "strong" },
  Competitive: { multiplier: 436000 / OFFER_BASELINE_USD, chance: "Over 70% chance of a winning offer", tone: "medium" },
  Moderate: { multiplier: 432000 / OFFER_BASELINE_USD, chance: "Over 50% chance of a winning offer", tone: "medium" },
  Weak: { multiplier: 425000 / OFFER_BASELINE_USD, chance: "Less than 30% chance of a winning offer", tone: "low" }
};
type OfferStrength = keyof typeof OFFER_STRENGTHS;

const DEFAULT_PROFILE: Profile = {
  location: "Arizona",
  credit: "660 - 719",
  income: 30000,
  down: 89800,
  debt: 2000,
  targetPayment: null
};

const STATES_OPTIONS = STATES.map((state) => ({ value: state, label: state }));

function numberFromInput(value: string) {
  return Number(value.replace(/[^\d.]/g, "")) || 0;
}

function toRwf(usd: number) {
  return Math.round(usd * FX);
}

function formatRwf(usd: number, step = 1000) {
  const value = Math.round((usd * FX) / step) * step;
  return "RWF " + value.toLocaleString("en-US");
}

function formatRwfInput(usd: number) {
  return String(toRwf(usd).toLocaleString("en-US"));
}

function formatRwfMillions(amountRwf: number) {
  return "RWF " + Math.round(amountRwf / 1_000_000).toLocaleString("en-US") + "M";
}

function isValidRwfPrice(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function paymentFactor(rate: number) {
  const monthlyRate = rate / 1200;
  return monthlyRate / (1 - Math.pow(1 + monthlyRate, -360));
}

const factorAtDefaultRate = paymentFactor(7.38);
const paymentPriceSlope =
  ((10301 - factorAtDefaultRate * (1329089 - 89800)) -
    (7000 - factorAtDefaultRate * (928765 - 89800))) /
  (1329089 - 928765);
const paymentPriceIntercept =
  7000 - factorAtDefaultRate * (928765 - 89800) - paymentPriceSlope * 928765;

function estimatePayment(price: number, down: number, rate: number) {
  return paymentFactor(rate) * Math.max(0, price - down) + paymentPriceSlope * price + paymentPriceIntercept;
}

function priceForPayment(monthlyPayment: number, down: number, rate: number) {
  return (monthlyPayment - paymentPriceIntercept + paymentFactor(rate) * down) /
    (paymentFactor(rate) + paymentPriceSlope);
}

function calculate(profile: Profile) {
  const rate = CREDIT_RATES[profile.credit];
  const maxPayment = Math.max(0, Math.round((profile.income / 12) * (12301 / 2500) - profile.debt));
  const maxPrice = Math.max(profile.down, Math.round(priceForPayment(maxPayment, profile.down, rate)));
  const targetPayment = profile.targetPayment ?? Math.round((maxPayment * 0.68) / 100) * 100;
  const targetPrice = Math.min(
    maxPrice,
    Math.max(profile.down, Math.round(priceForPayment(targetPayment, profile.down, rate)))
  );
  return {
    rate,
    maxPayment,
    maxPrice,
    targetPayment,
    targetPrice,
    closingCosts: Math.round((targetPrice * 0.022) / 100) * 100,
    points: Math.round(((maxPrice - profile.down) * 0.011054) / 100) * 100
  };
}

function defaultFormValues(profile: Profile): FormValues {
  return {
    location: profile.location,
    credit: profile.credit,
    income: formatRwfInput(profile.income),
    down: formatRwfInput(profile.down),
    debt: formatRwfInput(profile.debt)
  };
}

export function TaiseelHomeLoans({
  listingPriceRwf,
  estimatedPriceRwf
}: TaiseelHomeLoansProps) {
  const [offerStrength, setOfferStrength] = useState<OfferStrength>("Strong");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saved, setSaved] = useState(false);
  const [modal, setModal] = useState<ModalView>(null);
  const [draft, setDraft] = useState<FormValues>(defaultFormValues(DEFAULT_PROFILE));
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [targetPaymentInput, setTargetPaymentInput] = useState("");
  const [downPaymentInput, setDownPaymentInput] = useState("");
  const [showComparison, setShowComparison] = useState(false);
  const [openBreakdown, setOpenBreakdown] = useState<string[]>([]);
  const [showMeaning, setShowMeaning] = useState(false);
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(null);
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
  const currentOfferPriceRwf = priceReferenceRwf === null
    ? null
    : priceReferenceRwf * currentOffer.multiplier;
  const payment = useMemo(() => (profile ? calculate(profile) : null), [profile]);
  const withinAbility = Boolean(
    saved && profile && payment && priceReferenceRwf !== null &&
    priceReferenceRwf / FX <= payment.maxPrice
  );

  function openForm() {
    const next = profile ?? DEFAULT_PROFILE;
    setDraft(defaultFormValues(next));
    setFormErrors({});
    setModal("form");
  }

  function openResult() {
    if (!profile) {
      openForm();
      return;
    }
    const result = calculate(profile);
    setTargetPaymentInput(formatRwfInput(result.targetPayment));
    setDownPaymentInput(formatRwfInput(profile.down));
    setShowMeaning(false);
    setModal("result");
  }

  function closeModal() {
    setModal(null);
  }

  function submitForm() {
    const incomeRwf = numberFromInput(draft.income);
    const downRwf = numberFromInput(draft.down);
    const debtRwf = numberFromInput(draft.debt);
    const errors: Record<string, string> = {};
    if (incomeRwf <= 0) errors.income = "Enter your annual income.";
    if (downRwf < MIN_DOWN_RWF) errors.down = "Down payment must be at least RWF 2,190,000.";
    if (!draft.debt.trim()) errors.debt = "Enter your monthly debt.";
    setFormErrors(errors);
    if (Object.keys(errors).length) return;

    setProfile({
      location: draft.location,
      credit: draft.credit,
      income: incomeRwf / FX,
      down: downRwf / FX,
      debt: debtRwf / FX,
      targetPayment: null
    });
    setSaved(false);
    const initial = calculate({
      location: draft.location,
      credit: draft.credit,
      income: incomeRwf / FX,
      down: downRwf / FX,
      debt: debtRwf / FX,
      targetPayment: null
    });
    setTargetPaymentInput(formatRwfInput(initial.targetPayment));
    setDownPaymentInput(formatRwfInput(downRwf / FX));
    setModal("result");
  }

  function updateTargetPayment(value: string) {
    setTargetPaymentInput(value);
    if (!profile) return;
    setProfile({ ...profile, targetPayment: numberFromInput(value) / FX });
  }

  function updateDownPayment(value: string) {
    setDownPaymentInput(value);
    if (!profile) return;
    setProfile({ ...profile, down: numberFromInput(value) / FX });
  }

  function updateSlider(value: number) {
    if (!profile || !payment) return;
    const targetPrice = Math.min(payment.maxPrice, (value / 1000 / 1.05) * payment.maxPrice);
    const nextPayment = Math.max(0, estimatePayment(targetPrice, profile.down, payment.rate));
    setProfile({ ...profile, targetPayment: nextPayment });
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
        const referencePriceUsd = priceReferenceRwf / FX;
        const down = referencePriceUsd * downPercent / 100;
        const monthly = paymentFactor(6.99) * (referencePriceUsd - down) + 452;
        return { downPercent, down, monthly };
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
                  <h4>Find homes in your budget</h4>
                  <p className={styles.dialogIntro}>See a real-time view of what you can afford in today’s market.</p>
                  <p className={styles.requiredNote}><span>*</span> indicates a required field</p>

                  <div className={styles.formGrid}>
                    <label className={styles.field}>
                      <span>Location <b>*</b></span>
                      <select
                        value={draft.location}
                        onChange={(event) => setDraft({ ...draft, location: event.target.value })}
                      >
                        {STATES_OPTIONS.map((state) => <option key={state.value} value={state.value}>{state.label}</option>)}
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span>Credit score <b>*</b></span>
                      <select
                        value={draft.credit}
                        onChange={(event) => setDraft({ ...draft, credit: event.target.value })}
                      >
                        {Object.keys(CREDIT_RATES).map((credit) => <option key={credit}>{credit}</option>)}
                      </select>
                    </label>
                    <label className={styles.field}>
                      <span>Annual income <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={draft.income}
                          onChange={(event) => setDraft({ ...draft, income: event.target.value })}
                          onBlur={() => setDraft({ ...draft, income: numberFromInput(draft.income).toLocaleString("en-US") })}
                          aria-invalid={Boolean(formErrors.income)}
                        />
                        <small>/year</small>
                      </div>
                      <small className={styles.help}>Pre-tax income</small>
                      {formErrors.income && <small className={styles.error}>{formErrors.income}</small>}
                    </label>
                    <label className={styles.field}>
                      <span>Down payment <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={draft.down}
                          onChange={(event) => setDraft({ ...draft, down: event.target.value })}
                          onBlur={() => setDraft({ ...draft, down: numberFromInput(draft.down).toLocaleString("en-US") })}
                          aria-invalid={Boolean(formErrors.down)}
                        />
                      </div>
                      <small className={styles.help}>At least RWF 2,190,000</small>
                      {formErrors.down && <small className={styles.error}>{formErrors.down}</small>}
                    </label>
                    <label className={styles.field}>
                      <span>Monthly debt <b>*</b></span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={draft.debt}
                          onChange={(event) => setDraft({ ...draft, debt: event.target.value })}
                          onBlur={() => setDraft({ ...draft, debt: numberFromInput(draft.debt).toLocaleString("en-US") })}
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
                  <div className={styles.targetPrice}>{formatRwf(payment.targetPrice)}</div>
                  <button className={styles.meaningButton} type="button" onClick={() => setShowMeaning(!showMeaning)}>
                    What this means
                  </button>
                  {showMeaning && (
                    <p className={styles.meaningText}>
                      Your target price is based on your target monthly payment and down payment. Your max is the most this estimate supports.
                    </p>
                  )}

                  <div className={styles.sliderBlock}>
                    <input
                      type="range"
                      min="0"
                      max="1000"
                      value={Math.round(Math.min(1000, Math.max(0, (payment.targetPrice / payment.maxPrice) * 1050)))}
                      onChange={(event) => updateSlider(Number(event.target.value))}
                      aria-label="Target home price"
                    />
                    <div className={styles.sliderLabels}>
                      <span>RWF 0</span>
                      <span>Max: {formatRwf(payment.maxPrice)}</span>
                    </div>
                  </div>

                  <div className={styles.resultInputs}>
                    <label className={styles.field}>
                      <span>Target payment</span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={targetPaymentInput}
                          onChange={(event) => updateTargetPayment(event.target.value)}
                          onBlur={() => setTargetPaymentInput(numberFromInput(targetPaymentInput).toLocaleString("en-US"))}
                        />
                        <small>/mo</small>
                      </div>
                    </label>
                    <label className={styles.field}>
                      <span>Down payment</span>
                      <div className={styles.inputWrap}>
                        <span>RWF</span>
                        <input
                          inputMode="numeric"
                          value={downPaymentInput}
                          onChange={(event) => updateDownPayment(event.target.value)}
                          onBlur={() => setDownPaymentInput(numberFromInput(downPaymentInput).toLocaleString("en-US"))}
                        />
                      </div>
                    </label>
                    <div className={styles.resultRow}>
                      <span>Estimated closing costs</span>
                      <strong>{formatRwf(payment.closingCosts)}</strong>
                    </div>
                    <button className={styles.textAction} type="button" onClick={openForm}>
                      <Pencil size={13} /> Edit your info
                    </button>
                  </div>

                  <div className={styles.offerDetails}>
                    <h4>What Taiseel Home Loans could offer</h4>
                    <div><span>Max home price</span><strong>{formatRwf(payment.maxPrice)}</strong></div>
                    <div><span>Max payment</span><strong>{formatRwf(payment.maxPayment, 100)}/mo</strong></div>
                    <div><span>Loan option</span><strong>30 Year Fixed</strong></div>
                    <div><span>Estimated interest rate</span><strong>{payment.rate.toFixed(2)}%</strong></div>
                    <div><span>APR</span><strong>{(payment.rate + 0.9).toFixed(2)}%</strong></div>
                    <div><span>Points</span><strong>{formatRwf(payment.points)} (2 points)</strong></div>
                    <button className={styles.primaryButton} type="button" onClick={() => setToast("Pre-qualification is a demo. Nothing was submitted.")}>
                      Get pre-qualified
                    </button>
                  </div>
                </div>
                <footer className={styles.dialogFooter}>
                  <button className={styles.primaryButton} type="button" onClick={() => {
                    setSaved(true);
                    setModal(null);
                    setToast("BuyAbility preferences saved.");
                  }}>
                    Save preferences
                  </button>
                  <p className={styles.privacyNote}>We’ll store your data according to the Taiseel Home Loans privacy policy.</p>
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
          <button className={styles.infoButton} type="button" onClick={() => setToast("Offer Insights compares an offer with the list price and local market conditions.")}>
            <Info size={13} /> About
          </button>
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
            <p className={styles.listPrice}>{priceReferenceLabel}: <strong>
              {priceReferenceRwf === null ? "Not available" : formatRwfMillions(priceReferenceRwf)}
            </strong></p>
            <div className={styles.offerAmount}>
              {currentOfferPriceRwf === null ? "Not available" : formatRwfMillions(currentOfferPriceRwf) + "+"}
            </div>
            <span className={styles.chance + " " + styles[currentOffer.tone]}>
              {priceReferenceRwf === null ? "No parcel price or estimate is available." : currentOffer.chance}
            </span>
            <div className={styles.abilityStatus}>
              {withinAbility ? <Check size={20} aria-hidden="true" /> : <Minus size={20} aria-hidden="true" />}
              <div>
                <strong>{withinAbility ? "Within" : "Not within"} BuyAbility<sup>SM</sup></strong>
                {withinAbility && payment && <small>Your max: {formatRwf(payment.maxPrice)}</small>}
              </div>
              <button type="button" onClick={openResult}>Edit</button>
            </div>
            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              <span>NMLS #10287</span>
            </div>
            <button className={styles.outlineButton} type="button" onClick={() => setToast("Agent advice request sent (demo).")}>
              Get advice from an agent
            </button>
          </div>

          <div className={styles.marketSummary}>
            <div><Home size={15} /><strong>Buyers market</strong></div>
            <div><CalendarDays size={15} /><strong>3 days on market</strong></div>
            <p>This home has been listed for fewer days than the median in 57103. A competitive offer may help you stand out in this buyers market.</p>
          </div>
        </div>
      </section>

      <div className={styles.rule} />

      <section className={styles.marketValue} aria-labelledby="marketValueHeading">
        <h3 id="marketValueHeading">Estimated market value</h3>
        <div className={styles.marketValueGrid}>
          <div><span>Zestimate®</span><strong>RWF --</strong></div>
          <div><span>Estimated sales range</span><strong>RWF -- – RWF --</strong></div>
          <div><span>Rent Zestimate®</span><strong>RWF --/mo</strong></div>
        </div>
        <p>Find assessor information on the county website.</p>
      </section>

      <div className={styles.rule} />

      <section className={styles.paymentSection} aria-labelledby="buyAbilityPaymentHeading">
        <h3 id="buyAbilityPaymentHeading">BuyAbility<sup>SM</sup> payment</h3>
        <div className={styles.paymentGrid}>
          <div className={styles.paymentSummary}>
            <span className={styles.mutedLabel}>Estimated payment</span>
            <strong className={styles.monthlyPayment}>{formatRwf(2779, 100)}/mo</strong>
            <div className={styles.paymentBar} aria-label="Payment composition">
              <span style={{ flex: 2327 }} />
              <span style={{ flex: 305 }} />
              <span style={{ flex: 147 }} />
            </div>
            <div className={styles.paymentLine}><span>Principal &amp; interest</span><strong>{formatRwf(2327, 100)}</strong></div>
            <div className={styles.paymentLine}><span>Property taxes</span><strong>{formatRwf(305, 100)}</strong></div>
            <div className={styles.paymentLine}><span>Home insurance</span><strong>{formatRwf(147, 100)}</strong></div>
          </div>

          <div className={styles.knowAbility}>
            <h4>Know your BuyAbility<sup>SM</sup></h4>
            <p>Tell us a few details to see if this home is a good fit for you.</p>
            <div className={styles.targetSummary}>
              <span>Your target <strong>{payment ? formatRwf(payment.targetPrice) : "RWF --"}</strong></span>
              <span>Your max <strong>{payment ? formatRwf(payment.maxPrice) : "RWF --"}</strong></span>
            </div>
            <button className={styles.outlineButton} type="button" onClick={openForm}>
              <Calculator size={14} /> Customize with BuyAbility<sup>SM</sup>
            </button>
            <div className={styles.poweredBy}>
              <span>Powered by <strong>Taiseel Home Loans</strong></span>
              <span>NMLS #10287</span>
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
        </div>

        <div className={styles.breakdown}>
          <h4>Payment breakdown</h4>
          <p>Explore the cost of this home by adjusting the details below.</p>
          {[
            { key: "principal", label: "Principal & interest", value: formatRwf(2327, 100), detail: "Monthly loan payment over 30 years." },
            { key: "tax", label: "Property taxes", value: formatRwf(305, 100), detail: "Estimated from the county tax rate." },
            { key: "insurance", label: "Home insurance", value: formatRwf(147, 100), detail: "Estimated homeowners insurance." }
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
        </div>
      </section>

      {modalContent}
      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </div>
  );
}
