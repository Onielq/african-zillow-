"use client";

import { useState } from "react";
import styles from "./buyer-listing-evidence.module.css";
import type { BuyerListingRecord, BuyerVerifiedParcelLink } from "@/components/map/BuyerListingLookup";

type Props = {
  linkedListing: BuyerListingRecord | null;
  listingParcelLink: BuyerVerifiedParcelLink | null;
};

type ListingHistoryEvent = {
  eventType: string;
  occurredAt: string;
  description: string;
  sourceReported: boolean;
  previousAskingAmount: string | null;
  askingAmount: string;
  currency: string;
  previousStatus: string | null;
  listingStatus: string;
};

type ListingHistoryResponse = {
  ok: boolean;
  events?: ListingHistoryEvent[];
  historyBasis?: "source_observations" | "no_observations";
  note?: string;
  message?: string;
};

function formatAskingPrice(listing: BuyerListingRecord): string {
  const amount = Number(listing.askingAmount);
  if (!Number.isFinite(amount) || amount <= 0) return "Asking price not supplied";
  const formatted = new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(amount);
  const period = listing.listingType === "rent" && listing.rentPeriod !== "not_applicable"
    ? " / " + listing.rentPeriod
    : "";
  return formatted + " " + listing.currency + period;
}

function formatEvidenceDate(value: string): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-RW", { dateStyle: "medium" }).format(date);
}

function formatHistoryAmount(value: string | null, currency: string): string | null {
  if (value === null) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value + (currency ? " " + currency : "");
  return new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(amount) + (currency ? " " + currency : "");
}

export function BuyerListingEvidence({ linkedListing, listingParcelLink }: Props) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyStatus, setHistoryStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [history, setHistory] = useState<ListingHistoryResponse | null>(null);
  const [historyError, setHistoryError] = useState("");

  if (!linkedListing || !listingParcelLink) return null;

  const sourceName = linkedListing.sourcePublisher ?? linkedListing.sourceTitle ?? linkedListing.sourceKey;
  const reviewedDate = formatEvidenceDate(listingParcelLink.reviewedAt);
  const listingUrl = linkedListing.listingUrl ?? linkedListing.sourceUrl;
  const firstSeen = formatEvidenceDate(linkedListing.firstSeenAt);
  const lastSeen = formatEvidenceDate(linkedListing.lastSeenAt);
  const advertisedPlotArea = Number(linkedListing.plotAreaSqm ?? "");
  const advertisedPropertyArea = Number(linkedListing.propertyAreaSqm ?? "");

  const loadHistory = async () => {
    setHistoryStatus("loading");
    setHistoryError("");
    try {
      const response = await fetch(
        "/api/market/listings/" + encodeURIComponent(linkedListing.historyId) + "/history",
        { cache: "no-store" }
      );
      const payload = await response.json() as ListingHistoryResponse;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.message ?? "Listing history is not available.");
      }
      setHistory(payload);
      setHistoryStatus("ready");
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Listing history could not be loaded.");
      setHistoryStatus("error");
    }
  };

  const toggleHistory = async () => {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }
    setHistoryOpen(true);
    if (historyStatus === "ready" || historyStatus === "loading") return;
    await loadHistory();
  };

  return (
    <section aria-label="Source listing linked to parcel" className={styles.evidence}>
      <div className={styles.header}>
        <div>
          <p className={styles.eyebrow}>SOURCE LISTING</p>
          <h3>Source listing linked to this UPI</h3>
        </div>
        <span className={styles.status}>Parcel link checked</span>
      </div>
      <div className={styles.summary}>
        <div>
          <span>Source-reported asking price</span>
          <strong>{formatAskingPrice(linkedListing)}</strong>
        </div>
        <div>
          <span>Source-reported status</span>
          <strong>{linkedListing.sourceReportedStatus || "Not supplied"}</strong>
        </div>
      </div>
      <p className={styles.detail}>
        {sourceName} · Listing ID {linkedListing.sourceListingId}
      </p>
      {Number.isFinite(advertisedPlotArea) && advertisedPlotArea > 0 ? (
        <p className={styles.detail}>Advertised plot area: {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(advertisedPlotArea)} m²</p>
      ) : Number.isFinite(advertisedPropertyArea) && advertisedPropertyArea > 0 ? (
        <p className={styles.detail}>Advertised property area: {new Intl.NumberFormat("en-RW", { maximumFractionDigits: 0 }).format(advertisedPropertyArea)} m²</p>
      ) : null}
      <p className={styles.detail}>
        Link role: {listingParcelLink.relationshipRole.replaceAll("_", " ")} · Evidence: {listingParcelLink.evidenceType.replaceAll("_", " ")}
        {reviewedDate ? " · Checked " + reviewedDate : ""}
      </p>
      {firstSeen || lastSeen ? <p className={styles.detail}>Observed in source feed: {firstSeen ? "first seen " + firstSeen : ""}{firstSeen && lastSeen ? " · " : ""}{lastSeen ? "last seen " + lastSeen : ""}</p> : null}
      <p className={styles.caveat}>
        This confirms the source listing was linked to this UPI. Feed observations are not proof of a completed sale or lease, and the reported amount is not independently validated as market value or current availability.
      </p>
      {linkedListing.attributionRequired ? (
        <p className={styles.caveat}>Source attribution is required for this listing record.</p>
      ) : null}

      <button
        aria-expanded={historyOpen}
        className={styles.historyToggle}
        onClick={toggleHistory}
        type="button"
      >
        {historyOpen ? "Hide listing history" : "View listing history"}
        <span aria-hidden="true">{historyOpen ? "−" : "+"}</span>
      </button>

      {historyOpen ? (
        <div className={styles.historyPanel} aria-live="polite">
          {historyStatus === "loading" ? (
            <p className={styles.historyMessage}>Loading source observations…</p>
          ) : historyStatus === "error" ? (
            <div className={styles.historyEmpty}>
              <strong>History unavailable</strong>
              <p>{historyError}</p>
              <button className={styles.historyRetry} onClick={() => {
                setHistoryOpen(true);
                void loadHistory();
              }} type="button">Try again</button>
            </div>
          ) : history?.historyBasis === "no_observations" || !history?.events?.length ? (
            <div className={styles.historyEmpty}>
              <strong>No dated listing changes recorded</strong>
              <p>{history?.note ?? "The source has not supplied dated snapshots for this listing."}</p>
            </div>
          ) : (
            <>
              <ol className={styles.timeline}>
                {history.events.map((event, index) => {
                  const previousAmount = formatHistoryAmount(event.previousAskingAmount, event.currency);
                  const currentAmount = formatHistoryAmount(event.askingAmount, event.currency);
                  return (
                    <li key={event.occurredAt + "-" + event.eventType + "-" + index}>
                      <span className={styles.timelineDate}>{formatEvidenceDate(event.occurredAt) ?? event.occurredAt}</span>
                      <strong>{event.description}</strong>
                      {event.eventType === "asking_price_changed" && currentAmount ? (
                        <span className={styles.timelineAmount}>
                          {currentAmount}{previousAmount ? " · previously " + previousAmount : ""}
                        </span>
                      ) : currentAmount ? (
                        <span className={styles.timelineAmount}>Asking price: {currentAmount}</span>
                      ) : null}
                      <small>Source-reported · {event.listingStatus.replaceAll("_", " ")}</small>
                    </li>
                  );
                })}
              </ol>
              <p className={styles.historyNote}>
                {history.note ?? "These are source observations, not registered sale or ownership-transfer records."}
              </p>
            </>
          )}
        </div>
      ) : null}

      {listingUrl ? (
        <a className={styles.sourceLink} href={listingUrl} rel="noreferrer" target="_blank">Open original listing ↗</a>
      ) : null}
    </section>
  );
}
