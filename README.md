# ShiftShield

**Your Winter Shift Safety Agent.**  
Built for **Winter Hacks (WeMakeDevs × AWS Builder Center — Bharat Builds Tour)**.

An installable, offline-first Progressive Web App designed for India's outdoor winter shift workers — delivery riders, security guards, construction workers, and sanitation crews — and their consented buddies or supervisors.

---

## Winter Hacks Theme & Problem Statement

Winter cold waves and dense fog put outdoor night and early-morning workers at risk of prolonged wind chill, damp clothing, limited warm shelter, and unreliable mobile networks.

**How ShiftShield makes winter easier:**
- **Zero-network readiness:** Workers get practical, rule-based cold-wave preparation and gear-gap checks that work **100% offline** in IndexedDB.
- **Honest offline check-ins:** Workers log feeling, clothing dampness, shelter access, and symptoms offline; queued check-ins sync automatically to AWS when signal returns without duplicate writes.
- **Calm, consent-first buddy support:** Overdue check-ins follow a staged 1 → 2 → 3 follow-up flow (buffer → direct call/text → supervisor verification) instead of false alarms, while respecting 4 granular worker consent flags.

---

## Core Safety Principles

- **Deterministic offline agent:** 10 standalone JavaScript modules under `src/agent/` execute locally and on AWS Lambda without external LLM calls or paid third-party APIs.
- **No medical diagnosis:** Urgent symptoms produce cautious shelter/medical-care instructions and surface India's emergency number **112**.
- **No false safety claims:** Recording a check-in logs worker-reported status only and never declares a worker "safe".
- **Consent first:** Workers control whether shift status, check-in details, personal notes, and overdue follow-ups are shared (enforced both client-side and server-side in AWS Lambda).
- **Honest sync state:** Offline records remain clearly marked as awaiting sync until confirmed by AWS API Gateway/Lambda.

---

## AWS Architecture (Purpose-Built, No Service Bloat)

```text
[ Worker / Buddy PWA (React 19 + Vite 8 + Tailwind + Service Worker) ]
       │
       ├── Offline-First Store: IndexedDB (workers, shifts, checkins, followups, syncQueue)
       ├── Shared Agent: src/agent/*.js (10 pure deterministic JS modules)
       └── Bundled Guidance: src/data/playbooks.json (7 official Indian guidance playbooks)
       │
       ▼ (When VITE_API_BASE_URL is configured)
[ AWS Amplify ] ──▶ [ Amazon API Gateway ] ──▶ [ AWS Lambda (aws/src/handler.mjs) ]
                                                       ├── [ Amazon DynamoDB (5 PAY_PER_REQUEST tables + GSIs) ]
                                                       └── [ Amazon S3 (private, versioned playbooks.json) ]
```

### Why Each AWS Service Was Chosen

| AWS Service | Role in ShiftShield | How It Directly Helps This Project |
| --- | --- | --- |
| **AWS Amplify** | Static HTTPS PWA hosting (`aws/amplify.yml`) | Delivers the installable PWA over HTTPS (required for Service Workers and offline caching) with zero-config CI/CD. |
| **Amazon API Gateway** | REST API (`prod` stage) | Exposes clean REST endpoints with CORS (`Idempotency-Key`, `Authorization`) for reliable mobile sync on flaky networks. |
| **AWS Lambda** | Serverless compute (`nodejs22.x`, `aws/src/handler.mjs`) | Runs the **exact same deterministic `src/agent/*.js` modules** server-side to adapt plans, enforce all 4 consent flags, and handle `409 IDEMPOTENT_REPLAY` deduplication. |
| **Amazon DynamoDB** | 5 on-demand tables + GSIs (`aws/template.yaml`) | `WorkersTable` (`BuddyWorkersIndex`), `ShiftsTable` (`WorkerShiftsIndex`), `CheckinsTable` (`ShiftCheckinsIndex`), `FollowupsTable` (`BuddyFollowupsIndex`), and `AuditTable` — scales to zero cost between shifts (`PAY_PER_REQUEST`) and supports conditional puts to prevent duplicate check-ins. |
| **Amazon S3** | Private versioned bucket (`PlaybooksBucket`) | Stores `playbooks.json` centrally so safety guidance can be updated and versioned without redeploying the frontend or Lambda code. |

---

## Running Locally (Without AWS)

No AWS account or API keys are required to run or test the app locally. Leaving `VITE_API_BASE_URL` empty keeps ShiftShield in local-first IndexedDB mode.

```bash
npm install
npm run dev
```

Run tests, type-check, and production build:

```bash
npm test      # 27 unit tests (agent, validation, consent, sync queue)
npm run lint  # TypeScript check
npm run build # Production PWA bundle + Service Worker into dist/
npm run preview
```

---

## Deploying to AWS (SAM + S3 + Amplify)

### Prerequisites
- AWS CLI configured (`aws configure`)
- AWS SAM CLI installed
- Node.js 22+

### 1. Install Lambda Dependencies & Deploy Backend (SAM)

```bash
cd aws/src
npm install
cd ..
sam build
sam deploy --guided
```

Note the CloudFormation outputs after deployment:
- `ApiBaseUrl` (e.g. `https://<api-id>.execute-api.<region>.amazonaws.com/prod`)
- `PlaybooksBucketName`

### 2. Upload Playbooks to S3

```bash
aws s3 cp src/data/playbooks.json s3://<PlaybooksBucketName>/playbooks.json
```

### 3. Deploy Frontend to AWS Amplify
1. Connect this repository in **AWS Amplify** using [`aws/amplify.yml`](aws/amplify.yml).
2. Add the environment variable in Amplify Console:
   - `VITE_API_BASE_URL` = `<ApiBaseUrl>` (no trailing slash).
3. Deploy at site root `/` (so `/src/assets/images/*.jpg` resolve cleanly).
4. Once live, restrict CORS in SAM to your Amplify URL:
   ```bash
   sam deploy --parameter-overrides AllowedOrigin=https://<your-app>.amplifyapp.com
   ```

---

## Winter Hacks Submission Checklist

- [x] **AWS Integration:** Serverless backend defined as IaC in [`aws/template.yaml`](aws/template.yaml) (API Gateway, Lambda, DynamoDB + GSIs, S3) and frontend hosting in [`aws/amplify.yml`](aws/amplify.yml).
- [x] **Clear Documentation:** Setup, architecture, and API contract in `README.md`, [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md), and [`docs/FRONTEND_HANDOFF.md`](docs/FRONTEND_HANDOFF.md).
- [ ] **Public Repository:** Ensure your GitHub repo is public with clean commit history during the hackathon window.
- [ ] **Demo Video (< 3 minutes):** Upload a concise YouTube walkthrough (unlisted/public) showing offline check-in → AWS sync → consent-filtered buddy dashboard.
- [ ] **AWS Builder Center Verification:** Verify student status on AWS Builder Center & WeMakeDevs profile.

---

## Known Limitations

- **Auth UI:** `src/services/syncClient.ts` supports `Authorization: Bearer <token>`, but `src/App.tsx` does not yet include a login UI (add Cognito / API Gateway Authorizer before production launch).
- **Direct Read/Compute Helpers:** `fetchBuddyDashboard`, `fetchPlaybooks`, `postAssessShift`, and `postAdaptPlan` are exported and unit-tested in `src/services/syncClient.ts`, ready to be wired into `src/App.tsx`.
- **No Paid Push/SMS:** Push notifications and SMS are intentionally omitted to keep the solution free of third-party paid APIs.
- **Partial Localization:** `src/services/i18n.ts` translates core navigation and offline labels in English, Hindi, and Telugu; full checklists and playbooks remain in English.
