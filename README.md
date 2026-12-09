# Merugu Global — AURA Hospital Management System (Next-Gen Multi-Platform Monorepo)

> **Completely isolated** from the existing production Django + React AURA HMS in the parent directory.

## Architecture Stack (Merugu Global Standard)
| Layer | Technology | Directory | Status |
|---|---|---|---|
| **Backend API** | Kotlin 2.1 + Spring Boot 3.4 + Flyway | `backend-spring/` | Phases 1–4 Complete (All Core HMS Modules + RLS) |
| **Database** | PostgreSQL 16 + PostGIS + Row-Level Security | `backend-spring/src/main/resources/db/migration/` | `V1`–`V4` Migrations Complete |
| **Web Frontend** | React 19 + Next.js 15 + TypeScript + Tailwind v4 | `web-nextjs/` | 100% 57-Page AURA UI Parity |
| **Cloud Infrastructure** | AWS ECS Fargate + RDS PostgreSQL + S3 + CloudFront (Terraform) | `infra-aws/` | Complete |
| **Desktop** | Tauri 2 + React + Rust | `desktop-tauri/` | Complete (Requires Rust toolchain to compile `.exe`/`.dmg`) |
| **Android + Shared** | Kotlin + Jetpack Compose + KMP (Ktor) | `mobile-kmp/` | Complete (Requires JDK 21 to compile `.apk`/`.aab`) |
| **iOS** | Swift + SwiftUI | `mobile-ios/` | Complete (Requires macOS + Xcode to compile/archive) |

## Quick Start (Local Development)

### 1. Web Frontend (Next.js)
```powershell
cd merugu-hms\web-nextjs
npm install
npm run dev
# Opens at http://localhost:3000
```

### 2. Backend (Kotlin + Spring Boot + PostgreSQL)
Requires **JDK 21** (`winget install EclipseAdoptium.Temurin.21.JDK`) and Docker Desktop (or local PostgreSQL 16):
```powershell
cd merugu-hms
docker compose up --build
# Spring Boot API: http://localhost:8080/api/v1/health
# Swagger UI:      http://localhost:8080/swagger-ui.html
```

### Seeded Local Dev Credentials
- **Platform Super Admin:** `platform.admin@meruguglobal.com` / `MeruguAdmin@123`
- **AURA Hospital Super Admin:** `admin@aurahospital.com` / `HospitalDemo@123`

## Phased 27-Module Rollout Plan
- **Phase 1 (Done):** Multi-tenant PostgreSQL + RLS, 22-role RBAC, JWT Auth & Hospital Switching, SaaS Plans & Demo Requests, Next.js Web Shell, AWS Terraform.
- **Phase 2:** Patients (MRN/UHID), Appointments, OPD/IPD, Doctor & Nurse EMR, Wards/Beds, OT/ICU.
- **Phase 3:** Laboratory, Radiology, Pharmacy (Batch/Expiry), Inventory & Procurement (PO/GRN).
- **Phase 4:** Billing & Cashier, TPA/Insurance & PM-JAY ₹5L, General Ledger/Finance, HR & Payroll, OPD Analytics, ABHA/ABDM v3 & DHIS2.
- **Phase 5:** Tauri 2 Desktop, KMP + Jetpack Compose Android, SwiftUI iOS.
