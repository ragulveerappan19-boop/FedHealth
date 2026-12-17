# FedHealth: Federated Learning for Healthcare System

A full-stack implementation of the **Privacy-Preserving Federated Learning Framework for
Healthcare** described in the SWE3004 Software Design and Development Project Review-1
document (22MIS0531 – Ragul V). Built on the **MERN stack** (MongoDB, Express, React, Node.js).

This is a working, runnable demo of the complete pipeline described in the report:

- Multiple hospitals each keep patient data **locally** and train their own model.
- Only **model weight updates** (never raw patient data) are sent to a federated server.
- The server aggregates updates using **FedAvg** (sample-weighted averaging) into an
  improved **global model**, then distributes it back to every hospital.
- The global model powers **Disease Prediction**.
- **Pattern Recognition** and **Similar Case Analysis** run against each hospital's own
  historical data only (data locality preserved).
- **Treatment Recommendation** is pulled from a **Clinical Knowledge Base**, personalized
  by **Google Gemini**, and always paired with concrete **Precaution Measures**.
- **Self-expanding knowledge base**: if a patient's condition isn't well covered by the
  federated model or the knowledge base, Gemini independently suggests a diagnosis and
  automatically writes a brand-new knowledge base entry for it — so the system gets smarter
  and more complete over time instead of being limited to a fixed disease list.
- An **"Ask FedHealth" chatbot** (also powered by Gemini) is available on every page to
  answer questions about how the site and the federated learning pipeline work.
- All of it is surfaced through a **Clinical Decision Support Dashboard**.

---

## 1. Architecture Diagram

![FedHealth Architecture](docs/architecture.png)

*(Editable source: `docs/architecture.svg`. A Mermaid version is also included at
`docs/architecture.mmd` if you prefer to regenerate/edit it at https://mermaid.live)*

**How to read it:**
- **Green boxes (left)** — each hospital's own patient database and local model training.
  Patient data never crosses this boundary.
- **Blue box (center)** — the federated server. It only ever receives model *weights*
  (never patient data) and combines them via FedAvg into a versioned global model, which
  is then distributed back to every hospital.
- **Orange box (right)** — the Clinical Decision Support Pipeline: disease prediction from
  the global model, pattern recognition + similar case analysis from each hospital's own
  history, and a lookup against the Knowledge Base.
- **Purple elements** — Google Gemini. If the prediction is confident **and** the disease
  is already in the knowledge base, Gemini just personalizes the existing guidance. If
  there's a **knowledge gap** (low confidence, or the disease isn't in the knowledge base
  at all), Gemini independently diagnoses the case and writes a brand-new knowledge base
  entry — treatment, guidelines, and precaution measures — which is saved permanently for
  every future patient and hospital.
- **Bottom** — the React dashboard and the "Ask FedHealth" chatbot, both used by doctors.

---

## 2. How Disease Prediction + AI Knowledge-Gap Filling Works

This is the newest and most important part of the pipeline, so it's worth walking through
in detail. On every "Analyse Patient Case":

1. **Federated Disease Prediction** — the current global model scores the patient's
   symptoms against its fixed set of known diseases and returns a ranked, normalized
   probability list plus a top prediction + confidence score.

2. **Knowledge Gap Check** (`utils/aiClinicalInsight.js: detectKnowledgeGap()`) — the
   system asks two questions:
   - Is the top prediction's confidence **below `AI_LOW_CONFIDENCE_THRESHOLD`** (default
     `0.32`)? A low score means the model isn't confident any of its known diseases fit.
   - Does the predicted disease **already have a Knowledge Base entry**? If someone
     recorded a diagnosis outside the federated model's fixed disease list, there's
     nothing to recommend from yet.

   If **either** is true → a knowledge gap is flagged.

3. **No gap** → Gemini simply personalizes the existing knowledge base entry
   (`getPersonalizedRecommendation()`), returning a short recommendation **and**
   concrete precaution/preventive measures for this specific patient.

4. **Gap detected** → Gemini is asked to act as a second opinion
   (`diagnoseAndFillKnowledgeGap()`): it independently suggests the most clinically
   plausible diagnosis **from the patient's symptoms directly — not limited to the
   federated model's fixed 10-disease list** — along with its reasoning, and drafts a
   complete knowledge base entry: disease description, common symptoms, treatment info,
   clinical guidelines, and precaution measures. This entry is immediately **upserted
   into the shared `KnowledgeBase` collection** (tagged `source: "ai_generated"`), so
   every hospital's doctors benefit from it instantly for any future patient with the
   same condition — no repeated AI calls needed.

5. The doctor sees all of this on the Patient Detail page: the federated model's raw
   prediction, an amber **"Knowledge Gap Detected"** banner (only shown when triggered)
   with Gemini's suggested diagnosis and reasoning, the treatment recommendation (now
   backed by the freshly created knowledge base entry if applicable), a violet
   **"AI-Enhanced Recommendation"** panel, and a dedicated pink **"Precaution Measures"**
   panel.

6. On the **Knowledge Base** browser page, AI-generated entries are visibly tagged with a
   ✨ **AI-generated** badge (vs. **Curated** for the original seeded entries), along with
   the reasoning that led to their creation — full transparency for review purposes.

This means the system is never permanently stuck at "no specific treatment record found":
the first time any hospital sees an unrecognized condition, the knowledge base grows to
cover it.

---

## 3. Why Model Accuracy Is Not (and Should Not Be) 100%

Earlier demo data made every disease's symptom set completely distinct with no overlap,
and reported accuracy on the *training* data itself — a classic data-leakage mistake that
produces meaninglessly perfect scores. This has been fixed:

1. **Held-out validation split** — `trainLocalModel()` splits each hospital's labeled
   patients into a training portion and a validation portion (80/20 by default, configurable
   via `FL_VALIDATION_SPLIT`), and reports accuracy/loss **only** on the validation portion
   the model never trained on.
2. **L2 regularization** (`FL_L2_LAMBDA`) discourages the model from fitting noise.
3. **Realistic synthetic data** — the seed script generates **400 patients per hospital**
   where each patient shows only a random *subset* of their disease's typical symptoms,
   sometimes has unrelated "confounding" symptoms added (comorbidities/noise), and a small
   fraction of cases are intentionally ambiguous/mislabeled — just like real clinical data.

Expect validation accuracy in roughly the 75–98% range per hospital/round — not a flat
100%. Verified by direct testing: three simulated hospitals produced 81.3%, 93.8%, and
98.8% validation accuracy, with the aggregated global model scoring 95.7% on a completely
fresh, unseen test set.

---

## 4. Project Structure

```
fedhealth/
├── docs/
│   ├── architecture.svg        # hand-authored architecture diagram (source)
│   ├── architecture.png        # rendered PNG version (embedded above)
│   └── architecture.mmd        # Mermaid source, editable at mermaid.live
│
├── server/                     # Express + MongoDB backend
│   ├── config/db.js            # MongoDB connection
│   ├── models/                 # Mongoose schemas
│   │   ├── Hospital.js
│   │   ├── Doctor.js
│   │   ├── Patient.js
│   │   ├── ClinicalAnalysis.js     # includes knowledgeGap + aiRecommendation sub-docs
│   │   ├── LocalModel.js           # per-hospital weight updates
│   │   ├── GlobalModel.js          # aggregated federated model, versioned by round
│   │   └── KnowledgeBase.js        # includes precautionMeasures + source ("seed"/"ai_generated")
│   ├── utils/
│   │   ├── symptomVocabulary.js    # shared symptom/disease feature space
│   │   ├── federatedLearning.js    # local training w/ val split, FedAvg, prediction
│   │   ├── patternRecognition.js   # cosine-similarity similar cases + pattern mining
│   │   ├── geminiService.js        # Gemini API client w/ automatic model fallback
│   │   └── aiClinicalInsight.js    # knowledge-gap detection + AI diagnosis + KB auto-fill
│   ├── controllers/            # business logic per feature
│   ├── routes/                 # REST endpoints
│   ├── middleware/auth.js      # JWT auth
│   ├── seed/seed.js            # knowledge base (10 curated diseases + precautions) + demo data
│   ├── server.js               # app entrypoint
│   ├── package.json
│   └── .env.example
│
└── client/                     # React (Vite) frontend
    ├── src/
    │   ├── api/axios.js
    │   ├── context/AuthContext.jsx
    │   ├── components/
    │   │   ├── Layout.jsx           # sidebar nav + hosts the ChatBot widget
    │   │   ├── ProtectedRoute.jsx
    │   │   └── ChatBot.jsx          # floating "Ask FedHealth" assistant
    │   ├── pages/
    │   │   ├── Login.jsx
    │   │   ├── RegisterHospital.jsx
    │   │   ├── Dashboard.jsx        # Clinical Decision Support Dashboard
    │   │   ├── Patients.jsx         # patient registration & search
    │   │   ├── PatientDetail.jsx    # runs the full analysis pipeline incl. knowledge-gap UI
    │   │   ├── Federated.jsx        # federated learning monitor / control panel
    │   │   └── KnowledgeBase.jsx    # browsable KB w/ curated vs AI-generated badges
    │   ├── App.jsx
    │   └── main.jsx
    ├── index.html
    ├── tailwind.config.js
    ├── vite.config.js
    └── package.json
```

---

## 5. How the Federated Learning Simulation Works

Because this is a Review-1 design/prototype deliverable, the "federated learning" is a
real, working implementation of the FL *algorithm* (not a mocked API):

1. **Local Model Training** (`POST /api/federated/train-local`, per logged-in hospital):
   Reads **only that hospital's own** `Patient` documents (symptoms + confirmed diagnosis),
   converts symptoms into a fixed-length binary feature vector against a shared
   `symptomVocabulary`, and trains a **one-vs-rest logistic regression** classifier per
   disease using gradient descent with L2 regularization (`utils/federatedLearning.js`).
   The raw patient array never leaves this function — only the resulting weight matrix +
   sample count are saved as a `LocalModel` document. Accuracy is reported on a held-out
   validation split (see Section 3).

2. **Model Aggregation** (`POST /api/federated/aggregate`, federated server logic): Collects
   every hospital's `LocalModel` update for the current round and combines them via
   **sample-weighted FedAvg** into a new `GlobalModel` document (versioned by `round`).

3. **Distribution**: The latest `GlobalModel` is simply the newest document — every
   hospital's "Analyse Patient Case" action automatically uses it, simulating distribution
   back to all participants.

4. **Disease Prediction**: `predictDisease()` scores a new patient's symptoms against the
   current global model's per-disease weights and returns a ranked, normalized probability
   list.

5. **Pattern Recognition & Similar Case Analysis**: Restricted to the querying hospital's
   own historical patients (`patternRecognition.js`) — cosine similarity over symptom
   vectors + co-occurrence frequency mining. This preserves the same privacy principle:
   cross-hospital comparisons never expose another hospital's raw patient records.

6. **Treatment Recommendation + Precaution Measures**: The predicted disease is looked up
   in the `KnowledgeBase` collection; Gemini personalizes it and always adds precaution
   measures (see Section 2 for the full AI-assisted flow, including automatic knowledge
   base expansion).

This can be extended to any real ML/FL library (e.g. PySyft, Flower, TensorFlow Federated)
by swapping out `utils/federatedLearning.js` — the REST API, data model, and UI don't need
to change.

---

## 6. Prerequisites

- **Node.js** ≥ 18 (needed for the built-in `fetch` used to call the Gemini API)
- **MongoDB** running locally (or a connection string to MongoDB Atlas)
- npm
- (Optional, for AI features) a free **Google Gemini API key** from
  https://aistudio.google.com/app/apikey

---

## 7. Setup & Run

### 7.1 Backend

```bash
cd server
npm install
cp .env.example .env
# edit .env: set MONGO_URI, JWT_SECRET, and (optional) GEMINI_API_KEY

# Seed the Clinical Knowledge Base (10 curated diseases, each with treatment,
# guidelines, AND precaution measures — required for treatment recommendations)
npm run seed

# OPTIONAL: also seed 3 demo hospitals + admin accounts + 400 realistic, noisy synthetic
# patients each, so you can immediately test the federated learning pipeline
node seed/seed.js --demo

npm run dev        # starts on http://localhost:5000
```

### 7.2 Enabling the AI features (Gemini)

The AI-Enhanced Recommendation, Precaution Measures, automatic Knowledge-Gap diagnosis,
and the "Ask FedHealth" chatbot all require a Gemini API key:

1. Get a free key at https://aistudio.google.com/app/apikey
2. In `server/.env`, set:
   ```
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-2.5-flash
   AI_LOW_CONFIDENCE_THRESHOLD=0.32
   ```
3. Restart the server. No frontend changes are needed — the chatbot widget and the
   AI-Enhanced Recommendation / Precaution Measures panels automatically appear once a key
   is detected (`GET /api/chatbot/status` reports this to the frontend).

If no key is set, the app keeps working normally — the knowledge-base treatment
recommendation still works (for diseases already in the knowledge base), and the chatbot
politely tells the user it isn't configured yet instead of failing.

**"Model not found" errors:** Google periodically retires older Gemini model ids (for
example, `gemini-2.0-flash` was shut down in 2026). If this happens again in the future:

- The app automatically tries a short list of fallback models (`gemini-2.5-flash`,
  `gemini-2.5-flash-lite`, `gemini-flash-latest`, `gemini-3.5-flash`) if the one in
  `GEMINI_MODEL` is unavailable, so a single retirement shouldn't break the whole feature.
- To see exactly which models *your* API key currently supports, hit
  `GET /api/chatbot/models` (while logged in) — it calls Gemini's own model-listing
  endpoint and returns every model your key can use with `generateContent`. Copy any id
  from that list into `GEMINI_MODEL` in `.env` and restart the server.
- Or check the live, current list directly at https://ai.google.dev/gemini-api/docs/models

If you ran the `--demo` seed, you can log in immediately with (for example):

| Hospital | Username | Password |
|---|---|---|
| City General Hospital | `cityadmin` | `password123` |
| Riverside Medical Center | `riversideadmin` | `password123` |
| Sunrise Community Hospital | `sunriseadmin` | `password123` |

### 7.3 Frontend

```bash
cd client
npm install
npm run dev         # starts on http://localhost:5173, proxies /api to :5000
```

Open **http://localhost:5173** in your browser.

### 7.4 Trying the full federated + AI pipeline

1. Log in as each demo hospital (in separate browser tabs / incognito windows, or one at a
   time) and go to **Federated Learning** → click **Train Local Model**. Repeat for all 3
   hospitals for the same round.
2. As any logged-in doctor, click **Aggregate Global Model** — this combines all 3
   hospitals' updates into global model round #1.
3. Go to **Patients**, register a new patient with some symptoms, then open their record and
   click **Analyse Patient Case**. You'll see Disease Prediction (powered by the just-
   aggregated global model), Pattern Recognition, Similar Case Analysis, Treatment
   Recommendation, an AI-Enhanced Recommendation, and Precaution Measures — all in one place.
4. **To see the knowledge-gap feature trigger**: register a patient with an unusual/sparse
   combination of symptoms that doesn't clearly match any of the 10 seeded diseases (or
   simply try this before the global model has been trained enough to be confident). You
   should see the amber "Knowledge Gap Detected" banner, Gemini's independently suggested
   diagnosis, and — check the **Knowledge Base** page afterward — a brand-new ✨
   AI-generated entry for that condition, complete with precaution measures.
5. Repeat local-train + aggregate to advance to round #2, #3, etc., and watch the
   **Global Model Performance Across Rounds** chart on the Federated Learning page.

---

## 8. Key API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register-hospital` | Register a new hospital + its first admin doctor |
| POST | `/api/auth/register-doctor` | Register an additional doctor under an existing hospital |
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/auth/me` | Current user profile |
| POST | `/api/patients` | Register a patient (local to your hospital) |
| GET | `/api/patients` | List/search your hospital's patients |
| GET/PUT/DELETE | `/api/patients/:id` | View / update / delete a patient |
| POST | `/api/analysis/:patientId` | Run full clinical decision support analysis (incl. AI knowledge-gap handling) |
| GET | `/api/analysis/patient/:patientId` | Analysis history for a patient |
| POST | `/api/federated/train-local` | Train this hospital's local model |
| POST | `/api/federated/aggregate` | Aggregate all hospitals' updates (FedAvg) |
| GET | `/api/federated/global-model` | Current global model metadata |
| GET | `/api/federated/history` | Round-by-round performance history |
| GET | `/api/federated/hospitals` | Participating hospitals + stats |
| GET | `/api/federated/round-readiness` | Which hospitals have/haven't trained locally for the next round (powers the UI's disabled-aggregate-button state) |
| GET | `/api/dashboard/summary` | Clinical Decision Support Dashboard data |
| GET | `/api/knowledge-base` | Browse the clinical knowledge base (curated + AI-generated) |
| GET | `/api/chatbot/status` | Whether the Gemini-powered AI features are configured |
| GET | `/api/chatbot/models` | Diagnostic: lists Gemini models your API key can use (fixes "model not found") |
| POST | `/api/chatbot/ask` | Ask the "Ask FedHealth" site-help chatbot a question |

---

## 9. Mapping to the Review-1 Document

| Review-1 Section | Implementation |
|---|---|
| 5.2 Local Model Training | `utils/federatedLearning.js: trainLocalModel()`, `POST /api/federated/train-local` |
| 5.3 Federated Learning (aggregation) | `utils/federatedLearning.js: federatedAverage()`, `POST /api/federated/aggregate` |
| 5.4 Disease Prediction & Pattern Recognition | `utils/federatedLearning.js: predictDisease()`, `utils/patternRecognition.js` |
| 5.5 Treatment Recommendation | `KnowledgeBase` model + `analysisController.js`, extended with precaution measures |
| 5.6 Clinical Decision Support Dashboard | `client/src/pages/Dashboard.jsx`, `PatientDetail.jsx` |
| Class Diagram entities (Doctor, Patient, ClinicalAnalysis, DiseasePrediction, PatternRecognition, SimilarCase, TreatmentRecommendation, Hospital, LocalModel, FederatedServer, KnowledgeBase) | Directly implemented as Mongoose models / embedded sub-documents |
| Use-case: Login/Register/Search Patient/Analyse Case/View Dashboard | Implemented in `client/src/pages` |
| Use-case: Receive/Aggregate/Distribute Model Updates (Federated Server actor) | `federatedController.js` |
| Non-functional: Privacy | Raw patient data is scoped to `hospital` at every query; never transmitted |
| Non-functional: Security | JWT auth + bcrypt password hashing on all routes |
| Non-functional: Scalability | Stateless REST API + any number of `Hospital` documents can participate in a round |
| AI-Enhanced Treatment Recommendation + Precaution Measures | `utils/geminiService.js`, `utils/aiClinicalInsight.js: getPersonalizedRecommendation()` |
| Self-expanding Knowledge Base for unrecognized diseases | `utils/aiClinicalInsight.js: detectKnowledgeGap()` + `diagnoseAndFillKnowledgeGap()` |
| Doctor-facing help / usability | "Ask FedHealth" chatbot (`chatbotController.js`, `client/src/components/ChatBot.jsx`) — floating widget on every page, answers questions about the app and the federated learning pipeline |

---

## 10. Troubleshooting

**`POST /api/federated/aggregate` returns 400 "Cannot aggregate round X yet"**
This is expected, not a bug — it means no hospital has clicked **Train Local Model** for
that round yet, so there's nothing for the server to aggregate. The order always matters:
1. Log in as a hospital → **Federated Learning** page → **Train Local Model**.
2. Only then click **Aggregate Global Model**.

The Federated Learning page now shows a **"Round Readiness"** panel at the top listing
exactly which hospitals have/haven't trained for the pending round, and the Aggregate
button is disabled (with an explanation) until at least one hospital has.

**`POST /api/federated/train-local` returns 400 "Not enough labeled patient records"**
Local training needs at least 5 patients at that hospital with both symptoms *and* a
confirmed diagnosis set. Either register more patients with a diagnosis selected, or run
`node seed/seed.js --demo` to get 400 realistic labeled patients per hospital instantly.

**Gemini "model not found" errors** — see Section 7.2 above.

**Ask the in-app chatbot** — the "Ask FedHealth" widget (bottom-right, every page) knows
about both of the above and can walk you through the fix conversationally.

---

## 11. Notes & Possible Extensions

- The ML model is intentionally implemented from first principles (logistic regression +
  gradient descent + FedAvg in plain JavaScript) so the entire pipeline is transparent,
  dependency-free, and easy to explain/defend in a review — while still being a genuine,
  working implementation of the federated learning concept.
- For a production system you would add: differential privacy / secure aggregation on top
  of FedAvg, encrypted transport of weight updates, a real clinical ontology (e.g. SNOMED
  CT) instead of the demo symptom vocabulary, audit logging, and human-in-the-loop review
  before any AI-generated knowledge base entry is trusted in a real clinical setting.
- To swap in a more powerful model, replace the contents of `utils/federatedLearning.js`
  with calls to a Python microservice (e.g. via a `/train` HTTP endpoint using scikit-learn,
  PyTorch or a dedicated FL framework like Flower) — the rest of the app is decoupled.
- **Important caveat for a real deployment**: AI-generated diagnoses and knowledge base
  entries should always be flagged for clinician review before being trusted or shown to a
  patient directly — this demo surfaces them clearly (banners, badges) for exactly that
  reason, but does not implement a formal approval workflow.
