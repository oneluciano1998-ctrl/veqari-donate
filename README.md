# VEQARI Donate V.1

Starter foundation for LUMINA TECHNOLOGIES CO., LTD.

## Current scope

- Next.js App Router + TypeScript foundation
- Responsive UI shell using the approved VEQARI dark premium palette
- Clearly labeled preview content only
- No database, authentication, payment provider, real donation records, or OBS event processing yet

## Requirements

- Node.js version compatible with Next.js 16 (use a current supported LTS release)
- npm

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Validation

```bash
npm run lint
npm run typecheck
npm run build
```

## Important

- This is a foundation/UI preview, not a production donation system.
- Do not add real credentials to source control. Use `.env.local`, which is ignored by Git.
- Do not treat preview values as real payments, revenue, verified donations, or package entitlements.
- PostgreSQL/Prisma and the final backend architecture remain proposed pending explicit architecture review.
