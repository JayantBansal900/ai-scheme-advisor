# SchemeSaathi

[![CI](https://github.com/JayantBansal900/ai-scheme-advisor/actions/workflows/ci.yml/badge.svg)](https://github.com/JayantBansal900/ai-scheme-advisor/actions/workflows/ci.yml)

SchemeSaathi is a chat-style assistant that helps people in India find central and state government schemes they can apply for. You tell Saathi what you need ("scholarship for college", "loan to start a business"), pick your state, and it returns the closest matching schemes from about 3,400 listings, with eligibility and benefits for each.

## How it works

```
React chat UI  ──►  Node/Express gateway  ──►  FastAPI search engine
 (frontend/)          (backend/)                  (rag/)
                      validation, CORS,           sentence embeddings (all-MiniLM-L6-v2)
                      10-minute cache             + FAISS vector search
                                                  + state / category / type filters
```

1. Saathi asks what you need and where you live.
2. The backend validates the request and checks its cache.
3. The search engine embeds your words, ranks every scheme by meaning (not just keywords), then keeps only schemes that match your filters:
   - **State:** your state's schemes plus central schemes, which apply everywhere. Your own state's schemes get a small ranking boost so they aren't buried under the much larger set of central schemes.
   - **Type:** central only, state only, or both.
   - **Category:** education, farming, women and children, business, health.
4. The top 20 come back to the chat. Tap one to read who can apply and what you get.

There is also a small scikit-learn model (`rag/ml_model.py`) that maps age, income and occupation to a scheme. It is a demo trained on 8 rows, so the UI doesn't collect a profile and the prediction only runs if a request includes all three fields.

## Tech stack

- **Frontend:** React 19 (Create React App), plain CSS
- **Backend:** Node.js, Express 5
- **Search engine:** Python 3.12, FastAPI, sentence-transformers, FAISS, scikit-learn

## Project structure

```
ai-scheme-advisor/
├── frontend/        React chat UI
├── backend/         Express gateway (server.js)
├── rag/             FastAPI app, data pipeline, index and model files
│   ├── rag_api.py         search API
│   ├── filters.py         state / type / category filtering and ranking
│   ├── convert.py         CSV -> data/schemes_raw.json
│   ├── add_state_type.py  tags each scheme with state and central/state
│   ├── build_index.py     builds scheme_index.faiss + schemes.pkl
│   └── ml_model.py        trains the demo profile model
└── data/            scheme dataset (CSV and JSON)
```

## Run it locally

You need Node.js 18+ and Python 3.12. Start the three parts in three terminals, in this order.

**1. Search engine (port 8000)**

```bash
cd rag
python -m venv venv
venv\Scripts\activate        # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
uvicorn rag_api:app --port 8000
```

The first start downloads the embedding model (about 90 MB). A warning about `HF_TOKEN` is harmless; no API key is needed.

**2. Backend (port 5000)**

```bash
cd backend
npm install
npm start
```

**3. Frontend (port 3001)**

```bash
cd frontend
npm install
npm start
```

Open http://localhost:3001. Copy the `.env.example` files in `backend/` and `frontend/` to `.env` if you need different ports or URLs.

## API

`POST /recommend` on the backend:

```json
{
  "query": "scholarship for college",
  "category": "education",
  "state": "rajasthan",
  "type": ""
}
```

- `query` is required (max 300 characters).
- `category` is one of `education`, `agriculture`, `women`, `startup`, `health`, or empty.
- `state` is a lowercase state or union territory name, or empty for all of India.
- `type` is `central`, `state`, or empty for both.

The response has `best_match`, `predicted_scheme` (null unless a profile was sent) and `recommendations`, a list of up to 20 schemes with name, state, type, category, description, eligibility and benefits.

`GET /health` reports whether the backend can reach the search engine.

## Rebuilding the data

Only needed if you change the dataset:

```bash
cd rag
python convert.py          # data/updated_data.csv -> data/schemes_raw.json
python add_state_type.py   # -> data/schemes.json and schemes.pkl
python build_index.py      # -> scheme_index.faiss
```

## Limitations

- Scheme details come from a public dataset and can be out of date. Always confirm on [myScheme](https://www.myscheme.gov.in) or at a Common Service Centre before applying.
- State tagging is rule-based (it looks for state names in the text), so a few schemes may be tagged wrongly. Chief Minister schemes whose text doesn't name a state show as "State not named".
- Search is semantic retrieval only; there's no language model writing answers.
- English only for now.

## Ideas for later

- Hindi and other Indian languages
- Collect age, income and occupation in the chat, with a properly trained model
- Voice input
- Links to each scheme's official page

## Author

**Jayant Bansal**
