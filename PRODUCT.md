# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Installable PWA (Home Screen on iPhone and Android), used on phones and desktops. Not native.

## Users

Two primary audiences, weighted equally:

- **Small business owners in Kuwait** (a shop, a small brand) who prepare their own seasonal campaign, mostly from a phone, between other daily work.
- **Agencies and event organizers** (events, training and graduations, party planning, marketing activations, fashion/gift collections, awareness campaigns) who run campaigns for several clients, work as a team (owner / editor / viewer), and spend more time on a desktop.

Their job: get ready for an occasion (National Day, Ramadan, Eid, back to school…) on time, and get prices from their suppliers without writing the request from scratch.

## Product Purpose

Mawasem (مواسم) is a seasonal-occasions planner. The user picks an occasion, the app computes a reverse schedule back from the sale start date (design, quote request, order approval, delivery, sale), tracks the items of each campaign, and produces a ready-to-send quote-request message per supplier (copy, or open WhatsApp). Web push reminders arrive 30 and 14 days before the sale date.

**Success = the quote request goes out fast**: from opening a campaign to sending a complete WhatsApp message to the right supplier in minutes. On-time reminders support this, but the ready message is the core value.

## Positioning

A public product (any business can sign up; may become paid later), built around the Kuwait calendar: Gregorian and approximate Hijri occasions, Friday + Saturday weekend skipped in all schedule math, lead times in working days, +965 numbers, KWD with 3 decimals. The output is not a task board but a message suppliers in Kuwait actually receive: WhatsApp text grouped per supplier.

## Operating Context

- Suppliers are not only printers: printing, decor, booths, hospitality, transport/valet, giveaways. Each campaign can have several suppliers; items are assigned to one.
- Quote requests are sent only by copying the message or opening wa.me. No email, no WhatsApp API.
- Campaign types pre-fill a checklist; hints ask about missing categories ("Need valet parking?") with "add" / "don't need". Hints never block saving and stay dismissed per campaign.
- Teams share one organization; viewers see campaigns read-only. The quote signature is the organization name.
- Reminders reach the lock screen, so their text stays generic (occasion + days left), never company names, quantities or suppliers.

## Capabilities and Constraints

- Arabic-first, RTL. UI copy in clear MSA; Gulf tone is fine in conversational hints.
- Sign-in by email code (Google planned). Org-based multi-tenancy with invite links/codes.
- Hijri dates are approximate: always labeled «تقريبي»; reminders recompute when a date is corrected.
- Web Push on iPhone works only after adding to the Home Screen (iOS 16.4+); the product must explain that step.
- Undecided: per-user reminder preferences in v1; pricing/paid tier; final domain.

## Brand Commitments

- Name: مواسم (Mawasem). Logo: dial mark + Mada wordmark (`public/logo/svg/`), never recolored, rotated or stretched; minimum 110px wide.
- Feel committed by the owner: minimal and formal, like an official paper agenda.
- Font: Mada (SIL OFL, self-hosted). OFL license text still to be added before launch.

## Evidence on Hand

- Working legacy prototype `legacy-mvp/index.html` (behavior reference).
- Brand pack: logos and icons in `public/logo/`, `public/icons/`.
- No customers, testimonials, usage numbers or pricing exist yet. Do not fabricate any.

## Product Principles

1. **The message is the product.** Every screen should shorten the path to a correct, sendable quote request.
2. **Kuwait-correct by default.** Calendar, weekend, phone format and currency are right without configuration.
3. **Never block, only nudge.** Hints and suggestions help; saving always works.
4. **Phone and desk are equal.** A shop owner on a phone and an agency team on a desktop both finish the job without compromise.
5. **Discreet by design.** Nothing private leaves the app through notifications or URLs.

## Accessibility & Inclusion

44px touch targets, 16px inputs (no iOS zoom), visible keyboard focus, correct bidi for mixed Arabic/Latin names, reduced-motion respected.
