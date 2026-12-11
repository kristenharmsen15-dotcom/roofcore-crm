# RoofCore CRM — starter repository

Multi-company roofing CRM foundation. This is an initial development scaffold, not a production-ready deployed service.

## Architecture
- `apps/web`: Next.js web CRM
- `apps/mobile`: Expo / React Native mobile app
- `supabase/migrations`: PostgreSQL schema, tenant isolation and starter RLS
- `packages/shared`: shared TypeScript domain types

## Core data model
Company → memberships/users; Company → customers → buildings → jobs.
Buildings are durable property records. Jobs are repeatable projects linked to a building.
Documents/photos attach to a building and/or job. Time entries attach to an employee and job.
CompanyCam is represented by external integration IDs; OAuth tokens must be stored server-side only.

## Prerequisites
- Node.js 20+
- npm
- Supabase project
- Expo Go for early mobile testing

## Setup
1. Create a Supabase project.
2. In Supabase SQL Editor, run `supabase/migrations/0001_initial_schema.sql`.
3. Copy `.env.example` to `.env.local` in `apps/web` and set the public Supabase URL and anon key.
4. Run `npm install` from the repository root.
5. Run `npm run dev:web`.

For mobile, configure `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `apps/mobile/.env`, then run `npm run dev:mobile`.

## Important security notes
- Never put a Supabase service-role key, CompanyCam secret, or OAuth refresh token in browser/mobile code.
- The SQL enables Row Level Security and scopes company-owned records through `company_id`.
- Review and extend policies before production. In particular, validate Storage policies, rate limits, audit retention, backups, and role-specific access.
- Geolocation must be transparent and configurable. Do not continuously track staff outside configured work purposes/hours. Obtain appropriate employment/privacy advice for UK GDPR compliance.

## Planned milestones
1. Auth, company onboarding, invitations and role management.
2. Customers, building profiles and job management.
3. Plans/photos and secure storage.
4. CompanyCam OAuth + webhook ingestion.
5. GPS/geofences and time clock.
6. Offline mobile queue, approvals, reporting and deployment.
