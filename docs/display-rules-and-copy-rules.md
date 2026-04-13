# Display Rules and Copy Rules

## Purpose

This document defines the display and wording rules for:

- frontstage UI
- backstage UI
- emails
- order summaries
- payment status
- logistics status

Goal:

- keep wording consistent across the whole product
- avoid showing raw technical codes to users
- keep operator/admin labels clear and actionable
- ensure payment/logistics terms align with the domain model

---

## General Rules

### Rule 1

Do not show raw provider codes directly to end users.

Examples of raw values that should not appear directly in customer-facing UI:

- `UNIMARTC2C`
- `FAMIC2C`
- `TCAT`
- `POST`
- `CVS`
- `HOME`
- `pending_payment`

These values may appear internally in code or admin debugging views, but not in normal customer-facing UI.

---

### Rule 2

Always distinguish between:

- internal value
- operator-facing label
- customer-facing label
- email-facing label

One internal code may map to different wording depending on context.

---

### Rule 3

Shipping must always be expressed using:

- `logistics_type`
- `logistics_subtype`

Do not compress all shipping behavior into one vague “shipping method” concept.

---

### Rule 4

Payment flow and logistics flow are popup-based external steps.

UI copy should make this explicit:

- a new window has been opened
- the user should complete the action there
- the user will return to the current flow after completion

---

## Logistics Display Rules

## Main Logistics Type Labels

### Internal

- `CVS`
- `HOME`

### Customer-facing

- `CVS` -> `Convenience Store Pickup`
- `HOME` -> `Home Delivery`

### Admin-facing

- `CVS` -> `ECPay CVS`
- `HOME` -> `Home Delivery`

### Email-facing

- `CVS` -> `Convenience Store Pickup`
- `HOME` -> `Home Delivery`

---

## Logistics Subtype Mapping

| Internal Subtype | Customer UI Label         | Admin Label                   | Email Label                                  |
| ---------------- | ------------------------- | ----------------------------- | -------------------------------------------- |
| `UNIMARTC2C`     | `7-ELEVEN Pickup`         | `ECPay CVS / 7-ELEVEN`        | `Convenience Store Pickup (7-ELEVEN)`        |
| `FAMIC2C`        | `FamilyMart Pickup`       | `ECPay CVS / FamilyMart`      | `Convenience Store Pickup (FamilyMart)`      |
| `HILIFEC2C`      | `Hi-Life Pickup`          | `ECPay CVS / Hi-Life`         | `Convenience Store Pickup (Hi-Life)`         |
| `OKMARTC2C`      | `OK Mart Pickup`          | `ECPay CVS / OK Mart`         | `Convenience Store Pickup (OK Mart)`         |
| `UNIMARTFREEZE`  | `7-ELEVEN Frozen Pickup`  | `ECPay CVS / 7-ELEVEN Frozen` | `Convenience Store Pickup (7-ELEVEN Frozen)` |
| `TCAT`           | `Black Cat Home Delivery` | `Home Delivery / Black Cat`   | `Home Delivery (Black Cat)`                  |
| `POST`           | `Postal Delivery`         | `Home Delivery / Post`        | `Home Delivery (Post)`                       |

Important:

- the exact English/Chinese copy can change by brand direction
- the mapping structure itself should remain stable

---

## Shipping Summary Rules

### If logistics_type = CVS

Always display:

- customer-friendly pickup label
- store name
- store id if needed
- store address
- recipient name
- recipient phone

Recommended customer format:

- `Convenience Store Pickup`
- `7-ELEVEN Pickup`
- `Store: {store_name} ({store_id})`
- `Address: {store_address}`
- `Recipient: {recipient_name}`
- `Phone: {recipient_phone}`

Recommended admin format:

- `ECPay CVS / 7-ELEVEN`
- `Store ID: {store_id}`
- `Store Name: {store_name}`
- `Store Address: {store_address}`

Recommended email format:

- `Shipping Method: Convenience Store Pickup (7-ELEVEN)`
- `Store: {store_name} ({store_id})`
- `Address: {store_address}`

---

### If logistics_type = HOME

Always display:

- customer-friendly home delivery label
- address
- recipient name
- recipient phone

Recommended customer format:

- `Home Delivery`
- `Black Cat Home Delivery`
- `Address: {shipping_address}`
- `Recipient: {recipient_name}`
- `Phone: {recipient_phone}`

Recommended admin format:

- `Home Delivery / Black Cat`
- `Address: {shipping_address}`

Recommended email format:

- `Shipping Method: Home Delivery (Black Cat)`
- `Address: {shipping_address}`

---

## Logistics Wording by Surface

## Frontstage Step 2

Purpose:

- prepare user for logistics popup
- not final display of logistics result

Recommended copy:

- `Next, we’ll open an ECPay window for shipping setup.`
- `Please complete store selection or delivery setup in the new window.`

Do not pretend logistics is already complete at this step.

---

## Frontstage Step 3

Purpose:

- show final logistics result after popup completion

Must display:

- shipping type
- subtype display name
- store info or address
- recipient info

Recommended section title:

- `Delivery Information`

Recommended empty state:

- `Shipping setup is not complete yet.`

Recommended CTA when missing:

- `Continue to Shipping Setup`

---

## Payment Result Page

Purpose:

- reassure user after payment
- reflect next operational step

Shipping summary on this page should:

- be concise
- reuse the same labels as confirm page
- not introduce a different wording system

---

## Backstage Order Detail

Purpose:

- let operators understand and act on shipping/payment state

Should display:

- payment state
- shipping state
- shipping type/subtype
- store or address
- tracking/shipment data
- provider ids if needed

Admin copy can be more operational:

- `ECPay CVS / 7-ELEVEN`
- `Home Delivery / Black Cat`

But should still avoid raw technical jargon unless inside debugging sections.

---

## Email Rules

## Order Confirmation Email

Include:

- order number
- item summary
- total amount
- shipping summary
- subscriber info
- recipient info

Shipping wording should use:

- customer-friendly labels
- no raw subtype code

Example:

- `Shipping Method: Convenience Store Pickup (7-ELEVEN)`
- `Shipping Method: Home Delivery (Black Cat)`

---

## Payment Success Email

If separate from order confirmation:

- reuse the same shipping wording
- do not change label style

---

## Shipment Notification Email

Use:

- same shipping label as other emails
- tracking number if available
- store info or address as applicable

---

## Payment Status Display Rules

## Internal Payment Status Mapping

| Internal Value       | Customer UI          | Admin UI             | Email Wording              |
| -------------------- | -------------------- | -------------------- | -------------------------- |
| `unpaid`             | `Not Paid Yet`       | `Unpaid`             | `Payment Pending`          |
| `pending`            | `Processing Payment` | `Pending`            | `Payment Processing`       |
| `paid`               | `Payment Complete`   | `Paid`               | `Payment Successful`       |
| `failed`             | `Payment Failed`     | `Failed`             | `Payment Failed`           |
| `refunded`           | `Refunded`           | `Refunded`           | `Refund Completed`         |
| `partially_refunded` | `Partially Refunded` | `Partially Refunded` | `Partial Refund Completed` |

---

## Payment Copy by Surface

### Frontstage payment success

Recommended:

- `Payment Complete`
- `We’ve received your payment.`

### Frontstage payment failed

Recommended:

- `Payment Failed`
- `You can retry payment without creating a new subscription again.`

### Frontstage payment syncing

Recommended:

- `Payment Processing`
- `If you just completed payment, please wait a moment and refresh this page.`

### Admin order detail

Recommended:

- `Paid`
- `Failed`
- `Pending`
- show provider trade ids and callback details where necessary

---

## Fulfillment Status Display Rules

| Internal Value | Customer UI          | Admin UI      | Email Wording        |
| -------------- | -------------------- | ------------- | -------------------- |
| `unfulfilled`  | `Preparing Shipment` | `Unfulfilled` | `Preparing Shipment` |
| `packing`      | `Preparing Shipment` | `Packing`     | `Preparing Shipment` |
| `shipped`      | `Shipped`            | `Shipped`     | `Shipped`            |
| `delivered`    | `Delivered`          | `Delivered`   | `Delivered`          |
| `returned`     | `Returned`           | `Returned`    | `Returned`           |

Customer-facing wording can be simpler than internal operational labels.

---

## Popup Copy Rules

## Logistics popup launch

Recommended:

- `A new ECPay shipping window has been opened.`
- `Please complete shipping setup in that window.`
- `After completion, this page will continue the order flow.`

## Payment popup launch

Recommended:

- `A new ECPay payment window has been opened.`
- `Please complete payment in that window.`
- `After payment, this page will continue automatically.`

## Popup blocked fallback

Recommended:

- `If the new window did not open, please allow popups and try again.`

## Popup closed but state not updated

Recommended:

- `If you already completed the step but this page has not updated, please refresh.`

---

## Empty State Rules

### Missing logistics result

Use:

- `Shipping setup is not complete yet.`

Do not use:

- raw callback failure language
- provider-specific codes

### Missing payment result

Use:

- `Payment result is not available yet. Please refresh in a moment.`

### Order not found

Use:

- `We could not find this order.`

Admin can see more technical detail, customer UI should remain simple.

---

## Tone Rules

### Customer-facing

Tone should be:

- calm
- clear
- reassuring
- action-oriented

Avoid:

- technical jargon
- provider-specific codes
- alarming system-style error text

### Admin-facing

Tone should be:

- concise
- operational
- scannable

Admin UI can include:

- provider terms
- callback info
- raw ids
  But should still keep main labels human-readable.

---

## Consistency Rules

These mappings must be shared across:

- frontstage UI
- backstage UI
- email templates
- order summary views
- shipment views
- payment result views

Never allow each layer to invent its own label set.

Recommended implementation:

- one shared mapping module for display labels
- one shared formatter for payment status
- one shared formatter for logistics type/subtype
- one shared formatter for fulfillment status

---

## Cursor Implementation Guidance

When implementing UI or email rendering:

- always map internal codes into explicit display labels
- never expose raw logistics subtype in customer-facing UI
- use the same display logic for frontstage, backstage, and email
- keep popup wording explicit and consistent
- keep payment and logistics terminology distinct
- preserve the two-level logistics model:
  - `logistics_type`
  - `logistics_subtype`
