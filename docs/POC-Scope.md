# POC Scope

## Goal
Show a working slice of RecoDesk to the client to validate the approach before building the full product.

## In Scope (5 flows)

### 1. Authentication
- Login screen for Admin / Supervisor / Collector
- JWT-based auth
- Role-based routing after login

### 2. Customer & Assignment (Admin)
- Add new customer with basic fields:
  - Customer Name
  - Mobile Number
  - Address
  - Loan Account Number
  - Original Loan Amount
- Assign customer to a Supervisor
- Supervisor can re-assign to a Collector

### 3. Collection Entry (Collector)
- View list of assigned customers
- Tap a customer -> see Loan Amount / Total Collected / Pending
- Add a collection:
  - Amount
  - Payment Mode: Cash OR UPI
  - If UPI -> upload screenshot
  - Optional remark

### 4. Auto-calculation
- Backend computes `pending = original_loan - sum(collections)` on every read
- All 3 roles see the same Pending value

### 5. Admin Dashboard
- Total Customers count
- Total Outstanding amount
- Today's Collection total
- Recent collections list (last 10)

## Out of Scope for POC

- Retention & Salary Deduction module
- All 6 advanced report types (CWC/HDFC/HERO/Daily/Pending/Retention)
- Follow-up dates and reminders
- Push notifications
- Multiple loan providers (POC uses only one hardcoded provider)
- Salary management
- Performance analytics
- Search/Filter beyond simple name search

## Acceptance Criteria for POC Demo

- Admin can create 2 supervisors and 4 collectors via UI
- Admin can add 10+ customers and assign them down the chain
- A Collector can log in on mobile, see their customers, and record both a Cash and a UPI collection (with screenshot)
- The screenshot is viewable by Admin on web
- Pending amount updates immediately and correctly across all 3 roles
- Admin dashboard shows live totals
