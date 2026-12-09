"use client";

import styles from "./buyer-listing-evidence.module.css";
import type { BuyerListingRecord, BuyerVerifiedParcelLink } from "@/components/map/BuyerListingLookup";

type Props = {
  linkedListing: BuyerListingRecord | null;
  listingParcelLink: BuyerVerifiedParcelLink | null;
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

export function BuyerListingEvidence({ linkedListing, listingParcelLink }: Props) {
  if (!linkedListing || !listingParcelLink) return null;

  const sourceName = linkedListing.sourcePublisher ?? linkedListing.sourceTitle ?? linkedListing.sourceKey;
  const reviewedDate = formatEvidenceDate(listingParcelLink.reviewedAt);
  const listingUrl = linkedListing.listingUrl ?? linkedListing.sourceUrl;
  const firstSeen = formatEvidenceDate(linkedListing.firstSeenAt);
  const lastSeen = formatEvidenceDate(linkedListing.lastSeenAt);
  const advertisedPlotArea = Number(linkedListing.plotAreaSqm ?? "");
  const advertisedPropertyArea = Number(linkedListing.propertyAreaSqm ?? "");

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
        This confirms the source listing was linked to this UPI. Feed observation dates are not proof of a completed sale or lease, and the reported amount is not independently validated as market value or current availability.
      </p>
      {linkedListing.attributionRequired ? (
        <p className={styles.caveat}>Source attribution is required for this listing record.</p>
      ) : null}
      {listingUrl ? (
        <a className={styles.sourceLink} href={listingUrl} rel="noreferrer" target="_blank">Open original listing ↗</a>
      ) : null}
    </section>
  );
}
