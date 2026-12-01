# Zenyme — Full-Stack SaaS Implementation Plan

## Project Overview

**Project:** Zenyme  
**Repository:** https://github.com/yogendraCes/SaloonApp  
**Live Application:** https://saloon-app-teal.vercel.app/

**Objective:** Transform the existing Zenyme application into a production-ready, full-stack salon management and appointment-booking SaaS platform.

The application should support three primary user types:

1. Customers — discover salons, explore services, choose stylists and book appointments.
2. Salon Owners — manage salons, services, staff, appointments, customers and revenue.
3. Independent Stylists/Freelancers — manage profiles, availability, appointments, earnings and commissions.

The objective is to build a genuinely functional application with a reliable backend, database, authentication, business logic and production-ready architecture.

This is not a request to create a new application from scratch. Improve and extend the existing project.

---

# 1. Instructions for the AI Agent

You are acting as a Senior Full-Stack Engineer, Software Architect, QA Engineer and Security Reviewer.

You are responsible for analysing, implementing, testing and improving the existing Zenyme application.

Follow these rules throughout development:

- Inspect the existing repository before making changes.
- Understand the existing architecture, components, routes, state management and business logic.
- Preserve existing functionality and good UI components.
- Avoid unnecessary rewrites.
- Do not introduce unnecessary dependencies.
- Do not use mock data for features intended to work in production.
- Do not simulate successful backend operations.
- Never expose secret keys or sensitive credentials in frontend code.
- Implement proper server-side validation and authorization.
- Keep the application responsive across desktop, tablet and mobile.
- Maintain clean, reusable and maintainable code.
- Follow TypeScript best practices.
- Handle loading, empty, success and error states.
- Test every major feature before considering it complete.
- Keep the existing application deployable throughout development.
- Update documentation as architecture and functionality evolve.

**Important working rule:**

Do not attempt to implement the entire application in one operation.

Work phase by phase, breaking each phase into small tasks. After completing a task, run relevant tests, review the implementation and report the result before moving forward.

If a requirement is unclear, inspect the existing implementation and document the ambiguity rather than inventing business rules.

---

# 2. Technology Stack

First inspect the existing dependencies and compatibility. Retain working technologies unless there is a clear technical reason to change them.

Recommended target stack:

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| UI | React |
| Language | TypeScript |
| Styling | Tailwind CSS |
| State management | Zustand |
| Database | PostgreSQL |
| Backend services | Supabase |
| Authentication | Supabase Auth |
| Database access | Supabase server-side client |
| Validation | Zod |
| Unit testing | Vitest |
| E2E testing | Playwright |
| Hosting | Vercel |
| Error monitoring | Sentry |

Use the existing Next.js App Router architecture if applicable.

Use server-side operations for sensitive business logic and database writes.

Do not assume that Zustand is a backend or a source of truth. It should only manage appropriate client-side application state.

---

# 3. Phase 1 — Repository Audit and Architecture Review

Before implementing anything, conduct a complete source-code audit.

### Tasks

1. Inspect the complete folder structure.
2. Review package.json and dependencies.
3. Inspect all pages, layouts and route handlers.
4. Review shared components and UI architecture.
5. Review Zustand stores and localStorage usage.
6. Identify all mock data and hardcoded values.
7. Inspect authentication and authorization, if implemented.
8. Review booking and availability logic.
9. Inspect salon owner dashboard.
10. Inspect customer booking experience.
11. Inspect freelancer/stylist dashboard.
12. Review responsive behaviour.
13. Inspect build configuration and deployment setup.
14. Identify TypeScript, linting and runtime issues.
15. Identify security and data-integrity problems.

### Required deliverables

Create:

- `docs/AUDIT_REPORT.md`
- `docs/CURRENT_ARCHITECTURE.md`
- `docs/FEATURE_INVENTORY.md`
- `docs/IMPLEMENTATION_ROADMAP.md`

For every existing feature, classify it as:

- Fully implemented
- Partially implemented
- UI only
- Mock data
- Not implemented
- Broken

Identify issues using:

- Critical
- High
- Medium
- Low

### Completion criteria

The complete existing application is understood and there is a prioritised implementation backlog.

Do not start a major rewrite before completing this phase.

---

# 4. Phase 2 — Backend and Database Foundation

Set up the backend using Supabase and PostgreSQL.

### Tasks

1. Create Supabase project configuration.
2. Configure local and production environments.
3. Install and configure Supabase clients.
4. Separate browser and server clients.
5. Configure database migrations.
6. Create initial database schema.
7. Configure Row Level Security (RLS).
8. Implement reusable database access patterns.
9. Add server-side error handling.
10. Configure environment variables.

### Initial database entities

Create and document the following entities:

- profiles
- salons
- salon_members
- salon_branches (only if multiple branches are supported)
- customers
- staff
- services
- staff_services
- working_hours
- staff_availability_exceptions
- appointments
- appointment_services (if multiple services per appointment are supported)
- payments
- notifications

Additional entities can be introduced when required:

- commissions
- payouts
- reviews
- subscriptions
- audit_logs

### Database requirements

- Use UUID primary keys.
- Define proper foreign keys.
- Add appropriate indexes.
- Use timestamps.
- Define database constraints.
- Prevent invalid relationships.
- Support multiple salons.
- Ensure salon-level data isolation.
- Use migrations for schema changes.

### Completion criteria

The application can securely read and write database records through server-side operations.

---

# 5. Phase 3 — Authentication and Authorization

Implement complete authentication.

### Features

- Customer registration
- Salon owner registration
- Freelancer/stylist registration
- Login
- Logout
- Forgot password
- Password reset
- Session management
- Profile management
- Protected routes

### Roles

- Customer
- Salon Owner
- Salon Staff
- Independent Stylist
- Platform Administrator

Define permissions for each role.

### Security requirements

- Never trust frontend role values.
- Enforce authorization on the server.
- Implement RLS policies.
- Ensure users cannot access other salons' private data.
- Prevent customers from modifying other customers' bookings.
- Restrict sensitive financial information.
- Validate all incoming requests.

### Completion criteria

Authentication works reliably and every protected operation verifies the user's actual permissions.

---

# 6. Phase 4 — Salon Management

Implement the complete salon management functionality.

### Salon profile

- Create salon
- Edit salon
- Upload salon logo
- Upload salon images
- Manage description
- Manage address and location
- Manage contact information
- Manage business hours

### Services management

- Add services
- Edit services
- Delete/deactivate services
- Set pricing
- Set service duration
- Assign categories
- Assign services to stylists

### Staff management

- Add staff
- Edit staff profiles
- Activate/deactivate staff
- Assign services
- Configure working hours
- Configure breaks and days off
- Manage stylist availability

### Completion criteria

Salon owners can configure and manage their salon through the application.

---

# 7. Phase 5 — Core Booking Engine

This is the most important business module.

Implement the booking engine before advanced dashboards and analytics.

### Customer booking flow

1. Select salon.
2. Select service.
3. Select stylist or choose any available stylist.
4. Select appointment date.
5. Fetch available time slots.
6. Select available slot.
7. Confirm booking.
8. Save appointment in the database.
9. Display confirmation.

### Availability logic

Consider:

- Salon business hours
- Stylist working hours
- Stylist breaks
- Holidays
- Time off
- Service duration
- Existing appointments
- Appointment buffer time, if configured
- Salon timezone
- Booking lead time
- Booking cancellation rules

### Booking requirements

- Prevent overlapping appointments.
- Prevent double booking.
- Validate availability on the server.
- Use database transactions or appropriate database constraints.
- Handle simultaneous booking requests safely.
- Generate unique booking references.
- Maintain appointment history.
- Support cancellation.
- Support rescheduling.
- Track appointment status.

### Appointment statuses

- Pending
- Confirmed
- Completed
- Cancelled
- No-show

Define valid status transitions and who can perform them.

### Important

The frontend availability check is only for user experience.

The final availability check and booking operation must happen server-side and be concurrency-safe.

### Completion criteria

Multiple customers cannot reserve overlapping slots for the same stylist, even when booking simultaneously.

---

# 8. Phase 6 — Customer Application

Complete the customer-facing experience.

### Features

- Customer registration/login
- Salon discovery
- Salon search
- Salon details
- Service listing
- Stylist profiles
- Stylist selection
- Available slots
- Appointment booking
- Booking confirmation
- Upcoming appointments
- Booking history
- Cancellation
- Rescheduling
- Customer profile
- Notification preferences

### UI requirements

- Maintain the existing design language.
- Improve navigation where necessary.
- Ensure mobile-first responsiveness.
- Add loading states.
- Add empty states.
- Add meaningful error messages.
- Add form validation.
- Avoid unnecessary page reloads.

### Completion criteria

A customer can complete the entire booking journey without manual database intervention.

---

# 9. Phase 7 — Salon Owner Dashboard

Implement a functional salon management dashboard.

### Dashboard

- Total appointments
- Today's appointments
- Upcoming appointments
- Completed appointments
- Cancelled appointments
- Revenue overview

### Appointment management

- View appointments
- Calendar view
- Filter appointments
- Confirm appointments
- Cancel appointments
- Reschedule appointments
- Mark appointments completed
- Manage no-shows

### Staff management

- Add/edit staff
- Assign services
- Manage availability
- View staff appointments

### Customer management

- Customer list
- Customer profiles
- Appointment history
- Contact information

### Business management

- Manage services
- Manage pricing
- Manage salon settings
- Manage business hours

### Reports

- Daily revenue
- Weekly revenue
- Monthly revenue
- Appointment statistics
- Service performance
- Staff performance

### Completion criteria

A salon owner can operate daily salon activities without needing direct database access.

---

# 10. Phase 8 — Independent Stylist Dashboard

Implement a separate stylist experience.

### Features

- Stylist registration/profile
- Profile management
- Services offered
- Availability management
- Assigned appointments
- Upcoming appointments
- Completed appointments
- Appointment history
- Earnings overview
- Commission breakdown
- Payout history

### Business logic

Support the commission and booth-rent models only after defining their actual rules.

Do not assume all stylists use the same compensation model.

### Completion criteria

Stylists can manage their appointments and view their own financial information without accessing private salon-owner data.

---

# 11. Phase 9 — Payments and Notifications

Implement this after the booking engine is reliable.

### Payments

Evaluate Razorpay for the Indian market.

Features:

- Payment initiation
- Payment status
- Successful payments
- Failed payments
- Refunds
- Transaction history
- Payment reconciliation

### Security requirements

- Verify payment signatures server-side.
- Verify payment status with the payment provider.
- Use webhook verification.
- Handle duplicate webhook events idempotently.
- Never trust frontend payment success callbacks.
- Never store raw card information.

### Notifications

Implement:

- Booking confirmation
- Booking cancellation
- Appointment reminders
- Appointment rescheduling
- Stylist notifications
- Salon owner notifications

Start with email notifications.

Add WhatsApp notifications after evaluating the appropriate official provider and template requirements.

### Completion criteria

Payments and notifications reflect verified backend events rather than frontend assumptions.

---

# 12. Phase 10 — Testing and Security

Implement a proper testing strategy.

### Unit testing

Test:

- Availability calculations
- Booking validation
- Appointment status transitions
- Commission calculations
- Revenue calculations
- Date and timezone handling

### Integration testing

Test:

- Authentication
- Database operations
- Salon permissions
- Booking creation
- Cancellation
- Rescheduling
- Payment webhooks

### End-to-end testing

Test complete user journeys:

1. Customer registration.
2. Salon setup.
3. Service creation.
4. Staff creation.
5. Customer appointment booking.
6. Owner appointment management.
7. Stylist appointment management.
8. Appointment cancellation.
9. Payment workflow.

### Security testing

- Unauthorized API access
- Cross-salon data access
- RLS policies
- Invalid input
- SQL injection risks
- XSS risks
- Rate limiting
- Session handling
- Sensitive information exposure

### Completion criteria

Core workflows pass automated tests and security review.

---

# 13. Phase 11 — Production Readiness

Prepare the application for actual users.

### Tasks

- Configure production Supabase.
- Configure production environment variables.
- Configure Vercel deployment.
- Configure custom domain.
- Run production database migrations.
- Configure database backups.
- Configure error monitoring.
- Configure analytics.
- Optimise images and assets.
- Optimise database queries.
- Review application performance.
- Add privacy policy.
- Add terms and conditions.
- Add support/contact information.
- Test production workflows.

### Completion criteria

The application can be deployed and operated reliably in a production environment.

---

# 14. Phase 12 — Documentation and Portfolio

Prepare the project for public presentation.

Create:

- Updated README
- Project overview
- Feature documentation
- Technology stack
- System architecture diagram
- Database ER diagram
- Setup instructions
- Environment configuration guide
- API documentation
- Screenshots
- Product demo video

Update the developer portfolio and prepare a LinkedIn case study.

Only claim features that have actually been implemented and verified.

---

# 15. MVP Delivery Priority

Do not build every advanced feature before launching the first working version.

The first MVP must support this workflow:

**Customer books → Database confirms booking → Salon owner manages booking → Stylist views appointment.**

MVP features:

| Feature | Priority |
|---|---|
| Authentication | Must have |
| Salon registration | Must have |
| Service management | Must have |
| Staff management | Must have |
| Working hours | Must have |
| Availability engine | Must have |
| Booking engine | Must have |
| Customer dashboard | Must have |
| Owner dashboard | Must have |
| Stylist dashboard | Must have |
| Cancellation/rescheduling | Must have |
| Online payments | Later |
| Advanced analytics | Later |
| Subscription billing | Later |
| AI features | Later |

---

# 16. Development Workflow and Reporting

Follow this workflow for every phase:

### Step 1 — Analyse
Inspect the existing code and identify affected files.

### Step 2 — Plan
Create small implementation tasks and identify dependencies.

### Step 3 — Implement
Make incremental changes. Avoid unnecessary rewrites.

### Step 4 — Test
Run TypeScript checks, linting, unit tests and relevant integration/E2E tests.

### Step 5 — Review
Inspect code quality, security, responsiveness and business logic.

### Step 6 — Document
Update technical documentation.

### Step 7 — Report
Provide a concise progress report containing:

- Completed tasks
- Files created/modified
- Database changes
- Tests executed
- Test results
- Known issues
- Remaining tasks
- Recommended next action

Maintain a project checklist in:

`docs/PROJECT_PROGRESS.md`

Do not mark a task complete just because code was generated. It must be implemented and verified.

---

# 17. First Assignment to the AI Agent

Start with Phase 1 only.

Do not begin implementing the backend yet.

Your immediate assignment:

1. Clone or inspect the existing public GitHub repository.
2. Audit the complete source code.
3. Inspect all existing application workflows.
4. Identify mock functionality and incomplete features.
5. Review the current architecture.
6. Identify security and business logic issues.
7. Create the four Phase 1 documentation files.
8. Present a prioritised implementation backlog.
9. Recommend the safest migration path from the current architecture to the target full-stack architecture.

After Phase 1, stop and present the audit report.

Wait for approval before beginning Phase 2.

**Final objective:** Deliver a reliable, secure, maintainable, production-ready full-stack salon SaaS application without unnecessarily sacrificing the existing UI and working functionality.
