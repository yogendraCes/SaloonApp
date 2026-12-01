# Zenyme — System Architecture & ER Diagrams

## System Architecture

```mermaid
flowchart LR
  Client["Next.js Client (Storefront / Booking / Portals)"] --> MW["Next.js Middleware (Session Refresh & Route Guard)"]
  MW --> App["App Router Pages & API Route Handlers"]
  App --> Auth["Supabase Auth (Email/Password + PKCE)"]
  App --> DB["PostgreSQL 15+ (RLS + GiST Exclusion + Ledger Triggers)"]
  App --> RZP["Razorpay Orders / Webhooks"]
  App --> Email["Resend Email Adapter"]
```

## Core Entity-Relationship Diagram

```mermaid
erDiagram
  salons ||--o{ salon_working_hours : has
  salons ||--o{ salon_holidays : has
  salons ||--o{ salon_members : has
  salons ||--o{ services : offers
  salons ||--o{ staff : employs
  salons ||--o{ customers : serves
  salons ||--o{ appointments : schedules

  profiles ||--o{ salon_members : joins
  profiles ||--o{ customers : claims
  profiles ||--o| staff : links

  staff ||--o{ staff_working_hours : works
  staff ||--o{ staff_availability_exceptions : takes
  staff ||--o{ staff_compensation_configs : configured_by
  staff ||--o{ appointments : fulfills
  staff ||--o{ stylist_earnings_ledger : earns
  staff ||--o{ payouts : receives

  customers ||--o{ appointments : books
  appointments ||--|{ appointment_services : contains
  appointments ||--o{ guest_booking_tokens : scoped_by
  appointments ||--o{ payments : paid_via
  appointments ||--o{ notifications : triggers
```
