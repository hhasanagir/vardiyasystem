# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

_No unreleased changes yet._

## [1.0.1] - 2026-12-17

### Added

- **Scheduling grid UX (Faz 3)**: quick assign, filter/view controls, undo, bulk edit,
  multi-day range assignment, approved-leave overlay, empty-slot highlight with a visible
  count, and drag-and-drop moves between empty cells (PRs #169–#176)
- **Release policy** (`docs/release-policy.md`): validation-only pushes to `main`, explicit
  release gates, PR label taxonomy, and dependency-update rules

### Changed

- **Release pipeline**: a `main` push no longer publishes images or a GitHub Release.
  Publishing requires a `v<version>` tag or `workflow_dispatch` with `release: true`, the
  released commit must be an ancestor of `main`, and a version tag must match
  `backend/package.json` (#177)
- **Dependencies**: frontend patch batch — Angular 22.3.3, Capacitor 8.6.3, primeicons
  8.1.0, eslint 10.17.0, prettier 3.10.2, vitest 5.1.2 (#178); backend vitest 5.1.2 plus
  `actions/setup-node@v7` and `actions/upload-artifact@v7` (#179); backend patch batch —
  typescript-eslint 8.75.0, eslint-config-prettier 10.2.0, bullmq 6.7.14 (#198);
  frontend patch batch — typescript-eslint 8.75.0, chart.js 4.6.3, zone.js 0.16.4 (#199);
  OpenTelemetry family unified on 0.302 — sdk-node/exporter/instrumentations, resources
  3.1.2, auto-instrumentations 0.84.1 (#210); backend patch batch — firebase-admin 14.6.0,
  prettier 3.10.3 (#211); frontend jsdom 31.3.0 (#212); backend `@types/node` 22.20.8 (#215);
  backend ESLint 10 migration — eslint 10.17.0, `@eslint/js` 10.0.1, globals 17.15.0, lint
  gate baseline tightened from 4075 to 4048 errors (#217); backend runtime data-path majors —
  ioredis 6.1.1 with RESP2 pinned at every client (queues, throttler, locks) while RESP3
  verification stays separate (#219), cache-manager 7.2.9 where the only break is `get()`
  returning `undefined` on a miss and no call site consumes it (#220); backend web-push 4.0.0 —
  ESM-only package loaded through Node 22's `require(esm)`, same named exports so no service
  code changed (#222); backend pdfkit 0.21.0 — `require` condition preserved, generated
  report content stream byte-identical to 0.20.2 (#224); backend uuid 14.0.3 — ESM-only
  package loaded through Node 22's `require(esm)`, same `v4` named export, `uuid` override
  kept exceljs on the same resolved version (#226); backend helmet 9.0.0 — existing CSP/HSTS/
  referrer config already compatible with stricter validation, no app code changed (#229);
  backend bcrypt 6.0.0 — prebuildify binaries (node-pre-gyp tree removed), hash/compare API
  unchanged, real roundtrip smoke verified (#231); frontend Capacitor 9.2.0 — native projects
  migrated to AGP 9.4.1 / Gradle 9.8.2 / API 37 (Android) and iOS 16 with a SwiftUI entry
  point and Swift Package Manager; Android and iOS builds validated in CI, no signing or
  publishing (#228)
- **CI reliability**: base and service images now resolve through AWS Public ECR's official
  `docker/library/*` mirror and BuildKit through `public.ecr.aws/vend/moby/buildkit` after
  Docker Hub auth/rate-limit failures; the release preflight recognizes mirrored Node base
  images and allows Node 24 in the tooling-only native validation workflow (#233)
- **Dependabot**: patch/minor updates are grouped per workspace (vitest, eslint tooling,
  Capacitor, PrimeNG); Node base-image majors are ignored until a planned LTS move

## [1.0.0] - 2026-06-29

### Added
- **Production infrastructure**: Helm umbrella chart (49 files, 7 subcharts), Istio service mesh (gateway, VirtualService, DestinationRules, STRICT mTLS), ArgoCD GitOps (6 Applications), Argo Rollouts (blue-green/canary), cert-manager (3 ClusterIssuers, ECDSA P256), Unsealed Secrets (90-day rotation), Prometheus Operator (6 ServiceMonitors), OpenTelemetry Collector (HPA 2-6), NetworkPolicy + PodSecurityAdmission
- **Monitoring**: Prometheus + Grafana + Loki + Tempo + AlertManager (Docker Compose + Helm), alert rules (15+ across 4 groups), auto-provisioned datasources, health dashboard (dark mode, per-endpoint P95/P99)
- **Performance engineering**: k6 load test suite (4 scenarios + smoke + helpers), 5-tier load testing (100-5000 users), 10 composite database indexes, PgBouncer transaction pooling
- **Performance documentation**: Performance report (4 test types, 5 tiers), capacity report (10K user projection, $485-$8,200/mo cost model), optimization report (4-phase roadmap, 67-95% latency improvement target)
- **Healthcare compliance (33 modules)**:
  - **Encryption**: AES-256-GCM service with HKDF key derivation, key rotation, masking/pseudonymization
  - **Consent management**: 10 consent templates, give/withdraw/check lifecycle, auto-expiry via cron
  - **Data subject rights**: Access, erasure, rectification, restriction, portability — all automated via REST APIs
  - **Data retention**: 11 policies, 4 daily cron jobs (retention + consent expiry + DSR expiry + session cleanup)
  - **Emergency access**: Break-glass mechanism (60min default, approval/revocation, full audit trail)
  - **Breach notification**: Record/contain/notify-authority/notify-subjects/resolve workflow
  - **Processing activity register**: 8 GDPR Art. 30 activities, DPIA workflow, 6 data classifications
  - **Audit logging**: `@Log()` decorator on 28 write endpoints, AuditInterceptor (before/after capture, failure logging, response time), data classification on audit records
  - **Inactivity tracking**: 30-minute session timeout interceptor
- **Compliance documentation**: 4 reports (compliance report 6.8/10, gap analysis 33 gaps, risk matrix 28 risks, implementation roadmap 6-week plan)
- **Frontend enterprise UI**: 11 design system components + main layout rewrite + 3 feature components (dashboard, KPI overview, smart recommendations)
- **Mobile**: Capacitor 8 conversion roadmap (7-phase, 10-week plan)
- **Security**: CSRF double-submit, Helmet CSP/HSTS, rate limiting (progressive lockout 5→15min→24h), bcrypt 13 rounds, JWT short expiry + refresh rotation + blacklisting, OpenTelemetry tracing
- **CI/CD**: GitHub Actions (PR validation, deploy, weekly security scan), Dependabot (npm, Actions, Docker)
- **Documentation**: 53 files across 16 docs/ subdirectories (enterprise: SLOs, IR, on-call, DR, capacity; compliance: KVKK/GDPR/HIPAA; devops: deployment, rollback, release; performance: testing, results)

### Changed
- Prisma schema: 36 original models + 11 new compliance models + 6 new enums + 10 composite indexes
- Backend: 32 controllers → 44 controllers (12 new), 200+ endpoints → ~250 endpoints
- NestJS modules: 33 feature modules → 44 modules (7 compliance + 4 infrastructure)

### Security
- ASVS Level 2 compliant (OWASP Application Security Verification Standard)
- All 5 critical + 5 high findings from security review remediated
- Gitleaks + TruffleHog + CodeQL scanning (weekly + per-PR)
- `.nsprc` advisory suppressions for non-exploitable vulnerabilities

## [0.1.0] - 2026-05-16

### Added
- Initial release: NestJS backend, Angular frontend, PostgreSQL database
- Core features: authentication, schedule management, personnel management, shift tracking
- Basic DevOps: Docker Compose, PostgreSQL, Redis, simple CI/CD
