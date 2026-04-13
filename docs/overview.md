# Overview

## Product Summary

This project is a subscription membership platform, not a one-time e-commerce store.

The system is designed for recurring subscription operations, where users subscribe to a plan, confirm each cycle, optionally add products, complete shipping setup, complete payment, and then wait for fulfillment.

This platform also includes an admin backend for internal operations such as:

- member management
- subscription management
- plan management
- order management
- shipment management
- payment and logistics support workflows

---

## Core Product Characteristics

### 1. Subscription-first model

The product is built around subscriptions and recurring cycles.

This means:

- users subscribe to plans
- each subscription generates billing cycles over time
- each cycle may become an order
- each cycle may include add-ons and credits
- payment and fulfillment happen per order/cycle

This is not a standard shopping cart checkout product.

---

### 2. Popup-based ECPay integration

Both logistics and payment are external popup flows.

This means:

- ECPay logistics is completed in a popup window
- ECPay payment is completed in a popup window
- the main app remains in the user journey
- popup completion returns control back to the main app

Do not assume a simple full-page redirect flow.

---

### 3. Two-level logistics model

Shipping must always be modeled with:

- `logistics_type`
- `logistics_subtype`

Main types:

- `CVS` = convenience store pickup
- `HOME` = home delivery

Subtypes define detailed shipping behavior and display labels.

This distinction must remain consistent across:

- UI
- admin
- emails
- callback handling
- internal data model

---

### 4. Shared wording and display rules

The product requires one consistent display model across:

- frontstage pages
- backstage pages
- order summaries
- shipment views
- notifications and emails

Raw technical codes should not be shown directly to normal users.

---

## Frontstage Journey Summary

The typical frontstage journey is:

1. User enters from homepage
2. User selects a subscription plan
3. User enters subscriber information
4. User chooses add-ons and recipient information
5. User completes ECPay logistics in a popup
6. User reviews final order summary
7. User completes ECPay payment in a popup
8. User sees payment result
9. Order enters fulfillment flow

Important:

- logistics and payment are not ordinary in-app pages
- they are external popup steps attached to the main journey

---

## Backstage Summary

The admin backend supports internal operations across:

- members
- subscriptions
- plans
- orders
- shipments
- testing/support utilities

Typical admin tasks include:

- editing member information
- granting credits
- viewing subscription details
- resending notification emails
- inspecting orders and payment states
- processing shipment records
- printing logistics slips where applicable

---

## Core Functional Areas

The system has five major functional areas:

### 1. Subscription Plans

Users browse and choose subscription plans.

### 2. Subscription Cycle Confirmation

Users confirm the contents of a cycle, including add-ons and recipient information.

### 3. Logistics

Users complete shipping setup through ECPay logistics popup flow.

### 4. Payment

Users complete payment through ECPay payment popup flow.

### 5. Fulfillment and Operations

Admins manage orders, shipments, notifications, and operational follow-up.

---

## Design and Implementation Priorities

When designing or implementing this system, prioritize:

- subscription lifecycle clarity
- reliable popup recovery flow
- payment and logistics callback correctness
- logistics type/subtype consistency
- clear operational visibility in admin
- consistent wording across all surfaces
- idempotent handling of external callbacks where possible

---

## Non-goals

The system should not be modeled as:

- a one-time cart checkout only
- a generic marketplace
- a shipping model with only one flat shipping method field
- a payment flow that assumes only full-page redirects

---

## Source of Truth

The detailed product and implementation rules are defined in the docs set, especially:

- domain glossary
- UI flow spec
- ECPay payment spec
- ECPay logistics spec
- display and copy rules

This overview exists to provide high-level framing before implementation details.
