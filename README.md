# Beacon HomeSafe

**Late-Night Winter Travel & Student Safety Timer**  
Built for **Winter Hacks (WeMakeDevs × AWS Builder Center — Bharat Builds Tour)**.

---

## What It Is

**Beacon HomeSafe** is a lightweight, offline-first web app that lets students, night commuters, and solo travelers set a **safe-return countdown timer** for winter nights and share it with one trusted buddy—without invasive continuous GPS tracking.

---

## Why It Exists

During Indian winter nights:
- **Dense fog** delays buses, trains, and cabs, making routine commutes unpredictable.
- **Early campus/hostel curfews & 2 AM library walks** leave students walking alone in low visibility.
- **Patchy mobile networks** cause live-location apps to fail right when you need reassurance most.

Instead of draining battery with constant GPS tracking, Beacon HomeSafe uses a **simple timer + 1-tap check-in** that works offline and syncs to AWS as soon as signal returns.

---

## What Is the Use (Who Uses It & Scenarios)

- **Hostel & PG Students:** Walking back from late library/lab sessions in winter fog.
- **Late-Night Commuters:** Taking a foggy bus, train, or solo cab/auto home.
- **Trusted Buddies / Parents / Roommates:** Monitoring arrival status cleanly via a shared **Buddy Code** without spying.

---

## Workflow Diagram

```mermaid
flowchart TD
    A["Traveler opens Beacon HomeSafe"] --> B["Pick scenario, timer, Buddy Code & optional Buddy Phone"]
    B --> C["Start HomeSafe Beacon (Saved locally + synced to AWS)"]
    C --> D{"During Trip / Countdown"}

    D -->|"Tap: I'm Home Safe"| E["Status = safe in AWS DynamoDB"]
    D -->|"Tap: +10 Min (Fog Delay)"| F["Extends dueAt by 10 min (no false alarm)"]
    D -->|"Timer hits 00:00"| G["Buddy View flags OVERDUE"]
    D -->|"Tap: Need Help (SOS)"| H["Status = sos in AWS DynamoDB"]

    H --> I["1. Buddy Live View shows SOS Alert"]
    H --> J["2. Traveler gets 1-tap Call 112, Call Buddy, WhatsApp & SMS SOS"]

    G --> K["Buddy logs action: Called Traveler / Contacted Hostel / Called 112"]
    I --> K
```

---

## Workflow Steps (Including What Happens on SOS)

1. **Start a Beacon (`My Beacon` tab):**
   - Enter your name, pick a scenario (*Walk to Hostel*, *Foggy Bus/Train*, *Late Library*, *Solo Cab*), choose a timer (`15–60 min` or `1 min Demo`), and set your **Buddy Code** (plus optional **Buddy Phone**).
2. **Live Countdown & 1-Tap Actions:**
   - **I'm Home Safe:** Marks you safe and logs arrival to AWS DynamoDB.
   - **+10 Min (Fog Delay):** Extends your timer without triggering false alarms.
   - **Need Help (SOS):**
     - **To Your Buddy:** Immediately sets `status = "sos"` in **AWS DynamoDB**, which highlights an **SOS Alert** in your buddy's **Buddy View** (`GET /buddies/{buddyId}/beacons`).
     - **Direct Emergency Actions on Your Screen:** Surfaces 1-tap buttons to **Call 112** (India Emergency Helpline), **Call Buddy** (if phone provided), **WhatsApp SOS**, and **SMS SOS** pre-filled with your trip note and Buddy Code (or **I'm Safe Now** to cancel).
3. **Offline-First AWS Sync:**
   - If you lose signal (or toggle **Offline Mode**), actions queue locally and automatically sync to AWS API Gateway + Lambda + DynamoDB with `Idempotency-Key` deduplication (`409 IDEMPOTENT_REPLAY`) when online.
4. **Buddy Live View (`Buddy View` tab):**
   - Your buddy enters the Buddy Code, sees active countdowns / overdue timers / SOS flags, and logs actions taken (*Called Traveler*, *Sent Message*, *Contacted Hostel*, *Called 112*).

---

## AWS Architecture

| AWS Service | Role in Beacon HomeSafe |
| --- | --- |
| **Amazon S3** | Static website hosting for the React + Vite frontend. |
| **Amazon API Gateway** | REST API (`POST /beacons`, `POST /beacons/{id}/checkin`, `GET /buddies/{id}/beacons`, `POST /beacons/{id}/acknowledge`). |
| **AWS Lambda (`nodejs22.x`)** | Handles idempotent check-ins, timer extensions, SOS flags, and buddy overdue status. |
| **Amazon DynamoDB** | `BeaconsTable` (with `BuddyBeaconsIndex` GSI) & `BeaconEventsTable` (`PAY_PER_REQUEST`). |

---

## Running Steps

### 1. Run Locally
```bash
npm install
npm test      # Run unit tests
npm run lint  # TypeScript check
npm run dev   # Start local dev server at http://localhost:3000
```

### 2. Deploy Backend to AWS (SAM)
```bash
cd aws/src && npm install && cd ..
sam build
sam deploy --stack-name beacon-homesafe-backend --resolve-s3 --capabilities CAPABILITY_IAM --region ap-south-1
```

### 3. Deploy Frontend to S3
Set `VITE_API_BASE_URL` in `.env.local` to your SAM `ApiBaseUrl` output, then:
```bash
npm run build
aws s3 sync dist/ s3://<your-frontend-bucket> --delete
```
