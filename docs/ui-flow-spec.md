# UI Flow Spec

## Product Overview

This product is a subscription membership platform, not a one-time checkout store.

The core journey is:

1. User selects a subscription plan
2. User enters subscriber information
3. User confirms add-ons and recipient information
4. User completes ECPay logistics flow in a popup window
5. User reviews the order summary
6. User completes ECPay payment in a popup window
7. User sees payment result and waits for fulfillment

The system also includes an admin backend for operations:

- members
- subscriptions
- plans
- orders
- shipments
- test tools

---

## Frontstage Page Map

- `/`
  - Homepage
  - Entry point to subscription flow
  - Entry point to admin backend

- `/subscribe`
  - Plan selection page
  - Step 1 of frontstage journey
  - User selects a plan and enters subscriber info

- `/subscription/confirm`
  - Main subscription confirmation page
  - This page contains multiple states:
    - Step 2: add-ons and recipient info
    - logistics waiting / logistics result
    - Step 3: final order review before payment
    - completion state after payment

- `/payment/result`
  - Payment result page
  - Shows paid / failed / syncing state

- `/admin`
  - Admin backend entry
  - Redirects to subscriptions list

---

## Frontstage User Journey

### 1. Homepage

Route: `/`

Purpose:

- Introduce the subscription product
- Provide entry points into the flow

Primary actions:

- Go to subscription plans
- Open confirmation demo
- Open admin backend

---

### 2. Subscription Plan Page

Route: `/subscribe`

Purpose:

- Let the user browse plans
- Let the user choose one plan
- Collect subscriber information

Main content:

- plan cards
- selected plan summary
- plan benefits
- subscriber form

User inputs:

- name
- phone
- email

Primary CTA:

- `Next`

System action after submit:

- create subscription
- redirect to `/subscription/confirm?subscriptionId=...`

This is Step 1 of the journey.

---

### 3. Subscription Confirm Page: Step 2

Route: `/subscription/confirm?subscriptionId=...`

Purpose:

- Let the user confirm this cycle’s purchase details
- Let the user choose add-ons
- Let the user apply credits
- Let the user enter recipient info

Main content:

- selected subscription plan
- available credits
- add-on product list
- add-on quantities
- order amount preview
- subscriber info
- recipient info

Important behavior:

- recipient may be same as subscriber
- this page is still inside the main site
- user has not entered ECPay logistics yet

Primary CTA:

- next step to logistics

System action after submit:

- create order
- open ECPay logistics in a popup window

Important note:

- ECPay logistics is not an in-page step
- it is a popup flow
- the main site remains on the current journey

---

### 4. ECPay Logistics Popup

External popup window

Purpose:

- complete logistics selection outside the main page

Two branches exist:

#### A. CVS

Main logistics type: `CVS`
Meaning:

- convenience store pickup

Typical subtypes:

- `UNIMARTC2C`
- `FAMIC2C`
- `HILIFEC2C`
- `OKMARTC2C`

User task:

- select store

Completion result:

- store id
- store name
- store address
- recipient info
- logistics type and subtype

#### B. HOME

Main logistics type: `HOME`
Meaning:

- home delivery

Typical subtypes:

- `TCAT`
- `POST`

User task:

- complete home delivery data

Completion result:

- address
- recipient info
- logistics type and subtype

Important UX rule:

- logistics flow happens in a popup
- after completion, popup returns control back to the main window
- main window continues the confirmation flow

---

### 5. Subscription Confirm Page: Step 3

Route: `/subscription/confirm?orderId=...&subscriptionId=...`

Purpose:

- show final review after logistics is complete
- let the user verify order details before payment

Main content:

- order summary
- plan amount
- add-ons
- applied credits
- total amount
- subscriber information
- recipient information
- delivery information

Delivery information must include:

- main logistics type
- logistics subtype
- user-facing shipping label
- store info if CVS
- address if HOME

Primary CTA:

- `Next: go to payment`

System action:

- open ECPay payment in a popup window

Important note:

- payment is also a popup flow
- the main page remains in the site flow

---

### 6. ECPay Payment Popup

External popup window

Purpose:

- complete online payment

User task:

- pay through ECPay

Completion behavior:

- ECPay server callback updates payment status
- popup redirects main window back into the site flow
- popup closes itself if possible

Possible outcomes:

- paid
- failed
- pending/syncing

---

### 7. Payment Result

Route: `/payment/result?orderId=...`

Purpose:

- communicate final payment state
- reassure user what happens next

Possible states:

- payment success
- payment failed
- payment syncing / pending
- order not found

Main content:

- order number
- total amount
- payment status
- trade info
- item summary
- next step reminder

Actions:

- retry payment if unpaid/failed
- return home
- view other plans

---

## Frontstage State Model

The frontstage flow should be understood as:

1. plan selection
2. subscriber info
3. add-ons and recipient info
4. logistics popup
5. order review
6. payment popup
7. payment result

Important:

- logistics and payment are both popup-based external flows
- they are not standard page-to-page navigation inside the app
- the main app must clearly support “waiting for popup result” states

---

## Frontstage UX Constraints

### Popup behavior

Both of the following must be treated as popup flows:

- ECPay logistics
- ECPay payment

The main page should:

- remain visible
- show that a new window has been opened
- instruct the user to complete the action in the popup
- recover gracefully if popup is blocked or closed

### Logistics modeling

Shipping must always be modeled with:

- `logistics_type`
- `logistics_subtype`

Do not treat “shipping method” as a single flat concept.

Required distinction:

- `CVS` = convenience store pickup
- `HOME` = home delivery

This distinction must stay consistent across:

- frontstage UI
- admin UI
- order summary
- email notifications
- logistics callbacks
- internal data model

---

## Backstage Page Map

- `/admin/subscriptions`
  - subscriptions list
  - next billing date
  - subscription search/filter

- `/admin/subscriptions/[id]`
  - subscription detail
  - email status
  - resend email

- `/admin/members`
  - member management
  - edit member profile
  - grant credits
  - jump to subscriptions

- `/admin/plans`
  - create/edit subscription plans
  - manage pricing, billing interval, active status, homepage display

- `/admin/orders`
  - orders list

- `/admin/orders/[id]`
  - order detail
  - payment info
  - shipping info
  - item lines
  - retry payment
  - print logistics slip when applicable

- `/admin/shipments`
  - pending shipment list
  - fill shipment/tracking info
  - mark as shipped

- additional utility pages
  - test email
  - test payment
  - test billing
  - test logistics

---

## Backstage User Journey

### Members

Admin can:

- search members
- edit profile
- send credits
- inspect related subscriptions

### Subscriptions

Admin can:

- browse all subscriptions
- inspect subscription detail
- view cycle timing
- inspect add-on summary
- resend notification email

### Plans

Admin can:

- create plan
- edit plan
- manage pricing
- manage billing interval
- manage monthly pack quantity
- manage active/inactive state
- manage homepage presentation

### Orders

Admin can:

- inspect payment state
- inspect logistics state
- inspect recipient info
- retry ECPay payment
- print ECPay logistics slip when available

### Shipments

Admin can:

- process pending shipments
- choose shipping carrier
- enter tracking number
- mark shipped
- support manual / HCT / ECPay CVS flows

---

## High-Level Flow Summary

### Frontstage

`Homepage -> Subscribe -> Step 1 Subscriber Info -> Step 2 Add-ons and Recipient -> ECPay Logistics Popup -> Step 3 Order Review -> ECPay Payment Popup -> Payment Result`

### Backstage

`Admin -> Members / Subscriptions / Plans / Orders / Shipments`

---

## Implementation Notes For Cursor

When implementing or refactoring this flow:

- treat logistics and payment as popup-based external flows
- keep the user on the main site flow while popup actions happen externally
- preserve the distinction between:
  - `logistics_type`
  - `logistics_subtype`
- keep shipping labels and display naming consistent across:
  - frontstage
  - backstage
  - emails
  - callbacks
- do not flatten logistics into a single ambiguous “shipping method”
- do not convert the popup steps into ordinary full-page redirects unless explicitly requested
