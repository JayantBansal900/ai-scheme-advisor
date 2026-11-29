import os
import pickle
from typing import Optional

import faiss
import joblib
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer

from filters import filter_and_rank

app = FastAPI()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

print("🔥 Loading models...")

model = SentenceTransformer("all-MiniLM-L6-v2")
index = faiss.read_index(os.path.join(BASE_DIR, "scheme_index.faiss"))

with open(os.path.join(BASE_DIR, "schemes.pkl"), "rb") as f:
    schemes = pickle.load(f)

if index.ntotal != len(schemes):
    raise RuntimeError(
        f"scheme_index.faiss has {index.ntotal} vectors but schemes.pkl has "
        f"{len(schemes)} schemes. Re-run build_index.py."
    )

ml_model = joblib.load(os.path.join(BASE_DIR, "model.pkl"))
occ_encoder = joblib.load(os.path.join(BASE_DIR, "occ_encoder.pkl"))
scheme_encoder = joblib.load(os.path.join(BASE_DIR, "scheme_encoder.pkl"))

print("✅ FastAPI Ready 🚀")


class RecommendRequest(BaseModel):
    query: str
    category: str = ""
    state: str = ""
    type: str = ""
    # Optional user profile. The ML prediction only runs when all three are sent.
    age: Optional[int] = None
    income: Optional[int] = None
    occupation: Optional[str] = None


# =========================
# 🔍 SEARCH + FILTERS
# =========================

def search(query, state="", type_="", category="", limit=20):
    query_embedding = model.encode([query], convert_to_numpy=True)

    # The index is small (a few thousand vectors), so rank everything and let
    # the structured filters pick the top matches.
    D, I = index.search(query_embedding, k=index.ntotal)

    hits = filter_and_rank(D[0], I[0], schemes, state, type_, category, limit)

    return [
        {
            "scheme_name": s.get("scheme_name", ""),
            "state": s.get("state", ""),
            "type": s.get("type", ""),
            "category": s.get("category", ""),
            "description": s.get("description", ""),
            "eligibility": s.get("eligibility", ""),
            "benefits": s.get("benefits", ""),
            "tags": s.get("tags", ""),
            "distance": dist,
        }
        for s, dist in hits
    ]


# =========================
# 🧠 ML PREDICT
# =========================

def predict(age, income, occupation):
    """Return a scheme name, or None when the profile is incomplete/unknown."""
    if age is None or income is None or not occupation:
        return None

    occupation = occupation.strip().lower()
    if occupation not in occ_encoder.classes_:
        return None

    occ = occ_encoder.transform([occupation])[0]
    pred = ml_model.predict(np.array([[age, income, occ]]))
    return str(scheme_encoder.inverse_transform(pred)[0])


# =========================
# 🚀 MAIN API
# =========================

@app.post("/recommend")
def recommend(req: RecommendRequest):
    query = req.query.strip()
    if not query:
        return {"best_match": None, "predicted_scheme": None, "recommendations": []}

    results = search(query, req.state, req.type, req.category)

    return {
        # Top semantic match after filters
        "best_match": results[0]["scheme_name"] if results else None,
        # ML output; null unless a full profile was provided
        "predicted_scheme": predict(req.age, req.income, req.occupation),
        "recommendations": results,
    }
