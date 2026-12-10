# Buyer Property Intelligence

## Product promise

A buyer starts with either a parcel's Unique Parcel Identifier (UPI) or a property listing. Taiseel resolves the property identity where the evidence permits, then brings the available land, development and market evidence into one connected property profile.

The profile is a decision-support view. It is not a title certificate, development permit, legal opinion, valuation, or guarantee that a property is available.

The evidence domains below describe the internal data model. They are not buyer-facing labels or a reason to show an architecture explainer in the parcel panel. The buyer interface should be organized around practical purchase questions. Singapore, Dubai and United States platforms are design references, not claims that Rwanda's institutions, laws or datasets are identical to those markets.

## Internal evidence domains

### 01 — Land Intelligence

**Question: is this the correct parcel, and what do the land records and planning layers say about it?**

The layer brings together:
- the exact UPI and the source record that supplied it;
- mapped cadastral boundaries, kept separate from administrative boundaries;
- registered or mapped area, with cadastral and geometry-estimated area labelled differently;
- zoning and land-use designations intersecting the parcel;
- mapped planning constraints, such as wetland overlap, where the source actually supplies them.

A mapped parcel does not prove legal ownership, title, tenure, encumbrances, physical access, buildability or current survey accuracy. A zoning intersection is not itself a building permit. Where a source is missing, contradictory, stale or outside its published coverage, the profile must say so.

### 02 — Development and Regulatory Intelligence

**Question: what development or regulatory context is actually evidenced for this land?**

The layer brings together, when authoritative records are connected:
- projects linked to the parcel;
- developer and project identity;
- project registration where registration is required;
- planning, construction and other relevant approvals;
- applicable development restrictions and recorded compliance evidence;
- source-dated construction or delivery milestones.

A project-directory entry is not proof of project registration, planning approval, construction approval, escrow compliance or regulatory compliance. The system may describe a sourced project record, but it must not call a project approved or registered unless the relevant authority record supports that exact claim.

A missing project link does not prove that no development affects the parcel.

### 03 — Marketplace and Market Intelligence

**Question: who is advertising the property, what alternatives exist, and what transaction evidence supports the market view?**

The layer brings together, when permitted sources are connected:
- advertiser, agent or agency identity;
- active property listings, with source, observation date and reported status;
- asking prices, currency, rental period and property-area basis;
- comparable listings with enough consistent attributes to justify comparison;
- reliable completed-transaction evidence, distinct from asking prices and area-level benchmarks;
- neighbourhood context and market indicators with a disclosed method and observation period.

An advertisement is not a completed transaction. A source-reported status is not an independently verified sale. A district or cell price benchmark is not a parcel-specific comparable or valuation. Do not calculate a parcel asking price by multiplying that benchmark by the parcel area. Listings may be displayed only when source permissions allow the intended use, including commercial display, caching and redistribution where applicable.

## One identity, separate evidence

The UPI is the canonical parcel identity. It does not replace a listing's own source identifier.

There are two entry paths:

1. **UPI entry:** resolve the exact UPI against the cadastral sources available for the selected geography, then open the parcel profile.
2. **Listing entry:** resolve the source and listing identifier first. Attach the listing to a parcel only when an explicit, independently checked listing-to-UPI relationship exists.

Do not link a listing to a parcel using nearest coordinates, matching place names, a shared neighbourhood, or visual proximity alone. If a relationship is pending, conflicting or unverified, keep the listing and parcel as separate records and show the relationship state. Never silently merge them.

A connected profile is composed from separate source records. Each displayed fact should retain, where available:
- source organisation and dataset or register;
- source record ID and the UPI or listing ID it describes;
- observation, publication or last-updated date;
- source URL and attribution requirements;
- reuse permission status;
- evidence state and known limitations.

The absence of a record means **not found in the connected sources**, not that the real-world feature or event does not exist.

## Buyer-facing profile contract

Keep the order stable on every parcel profile:

| Buyer question | What the interface should show | Required honesty check |
|---|---|---|
| **Am I looking at the correct land?** | UPI, parcel boundary, area and separate district, sector, cell and village fields | Distinguish cadastral area from geometry estimates; a mapped parcel is not title proof |
| **What can I build or do here?** | Zoning designation, conditions, prohibited uses, buffers and mapped environmental constraints | Show only restrictions present in source records; a zoning intersection is not a permit |
| **How accessible is this location?** | Nearest mapped road and road-route distances to schools, universities, hospitals, bus stations, malls, town centres and airports | Distinguish road distance from straight-line proximity; road proximity is not legal access |
| **What supports the price?** | Named asking price, dated comparable transactions when available, and separately labelled area benchmarks | Never multiply a district average by parcel area and present it as parcel value |
| **What risks should I verify?** | Title/encumbrance status, planning gaps, access rights and source coverage gaps | Unknown must remain unknown; do not imply a clean legal or planning status |
| **What happened to this parcel over time?** | Dated transaction and listing events when a reliable parcel-linked history is connected | A listing disappearing is not proof of a sale; preserve source, event date and price type |

Each section must support explicit states such as **source record found**, **estimated**, **not connected**, **not covered**, **conflicting**, and **source unavailable**. Do not use a single green “verified” badge for the whole profile. Evidence is assessed fact by fact and source by source.

The profile should not hide incomplete evidence. A buyer should see which purchase questions are answered and which still need independent checking. Keep the evidence domains separate internally, but do not explain them as three product layers in the parcel panel.

## Current implementation boundary

As of the current canonical application:
- **Land:** the map resolves published cadastral parcel records and UPIs for the connected pilot geographies. Area, zoning and constraint evidence varies by source and geography. Ownership and title verification are not provided by the map.
- **Development:** the application has a sourced Rwanda project directory. A subset of projects can be matched to parcels by exact UPI. This directory is not an authoritative development-registration or approvals register.
- **Market:** the application has market-data adapters and area-level price references, but production listing feeds, parcel-linked comparables and parcel-specific completed-transaction history are not connected as a complete live service. Area-level benchmarks may be shown as context, but must not be converted into a parcel total or presented as a valuation.

The buyer UI must reflect these boundaries through decision-focused sections. Do not seed sample records or invent approvals, advertiser names, comparable listings, transaction values, availability or source dates to make empty sections appear complete.

## Acceptance criteria

- A full UPI search opens the exact mapped parcel where the source returns an unambiguous match.
- A listing can enter the same profile only through an explicit verified listing-to-UPI relationship; unlinked listings remain separate.
- The parcel panel presents parcel identity and size, planning restrictions, nearby access, price evidence and purchase risks in a clear order.
- Every displayed fact reports its own evidence state and source context; the UI does not present an internal three-layer architecture explainer.
- Missing, conflicting, stale or unavailable data remains visible as such; it is never converted to zero, “none”, “approved”, “sold” or “not affected”.
- Asking prices, calculated estimates, transaction-price benchmarks, recorded-sale evidence and formal valuations remain distinct.
- The UI explains that mapped information is not proof of ownership or permission to build.
- The profile remains usable on mobile and by keyboard, without hiding the map or clipping the UPI and source details.


## Listing-ID entry path

A buyer can enter a source key and the source's own listing ID. The canonical app resolves that exact current listing only when the source permits commercial use, redistribution and caching. It attaches the listing to a parcel only when the database returns one independently reviewed `primary_site` relationship whose UPI resolves to exactly one parcel in the connected cadastral map. No coordinate, address, district or nearest-feature match is accepted as property identity. Listings without a verified primary-site link remain visible as separate market records. The current lookup supports external source-observed listings; first-party Taiseel Exchange listing IDs need their own relationship contract before they can enter this resolver.


## Parcel history and market evidence requirements

A future parcel timeline should be built from explicit, source-backed events. Each event should retain the UPI, event type, event date, source record ID, source organisation, source URL, amount, currency, amount type, area basis, and evidence state.

Supported event types should include:
- listing created;
- listing price changed;
- listing withdrawn or marked off-market;
- listing relisted;
- transaction registered or recorded;
- formal valuation issued;
- planning or infrastructure decision published.

Do not infer a transaction from a listing being removed. Do not infer a relisting unless a source record links the new listing to the same property. Show price changes only when the same currency, price type and area basis can be compared. Keep asking prices, recorded sale prices and formal valuations as separate event types.

Market signals should be calculated from dated observations, not from a single undated snapshot. Capital appreciation requires comparable prices across time; transaction volume requires dated registered transactions; rental yield requires verified rent and sale-price evidence. Proposed infrastructure should appear as a dated development event with its approval/status and source, not as a guaranteed price increase.


## Land market metrics

- **Transaction volume** is a market-activity and possible liquidity signal. It is not rental income or cash flow. District NISR totals are source-reported; lower-level allocations are modelled and must be labelled as such.
- **Capital appreciation** requires dated, comparable sale prices over time. A district reference price or a single old snapshot cannot prove a parcel's appreciation.
- **Rental yield** requires verified lease income and a comparable market value. Vacant land has no conventional rental yield unless it produces lease or other income.
- **Market supply** and **upcoming residential supply** are hidden in land scope. A future land-supply view must use a separate, verified government land-release or subdivision pipeline, with geometry, parcel counts, authority, status, dates and source evidence.
- High transaction activity may indicate liquidity, but it does not guarantee price growth, cash flow or a future buyer.
