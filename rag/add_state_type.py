"""Tag every scheme with `state` and `type` (central | state).

Pipeline order:
    convert.py        -> data/schemes_raw.json
    add_state_type.py -> data/schemes.json   (this script)
    build_index.py    -> rag/scheme_index.faiss + rag/schemes.pkl

If schemes_raw.json is missing, the existing schemes.json is re-tagged in place
(tagging only depends on the text fields, so this is safe to re-run).
"""

import json
import os
import pickle
import re

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "..", "data")
RAW_PATH = os.path.join(DATA_DIR, "schemes_raw.json")
OUT_PATH = os.path.join(DATA_DIR, "schemes.json")
PKL_PATH = os.path.join(BASE_DIR, "schemes.pkl")

# States + union territories
STATES = [
    "andhra pradesh", "arunachal pradesh", "assam", "bihar",
    "chhattisgarh", "goa", "gujarat", "haryana", "himachal pradesh",
    "jharkhand", "karnataka", "kerala", "madhya pradesh",
    "maharashtra", "manipur", "meghalaya", "mizoram", "nagaland",
    "odisha", "punjab", "rajasthan", "sikkim", "tamil nadu",
    "telangana", "tripura", "uttar pradesh", "uttarakhand",
    "west bengal", "delhi", "jammu and kashmir", "ladakh",
    "puducherry", "chandigarh", "andaman and nicobar islands",
    "dadra and nagar haveli and daman and diu", "lakshadweep",
]

# Alternate spellings -> canonical state name
ALIASES = {
    "jammu & kashmir": "jammu and kashmir",
    "j&k": "jammu and kashmir",
    "pondicherry": "puducherry",
    "orissa": "odisha",
    "andaman & nicobar": "andaman and nicobar islands",
    "andaman and nicobar": "andaman and nicobar islands",
    "daman and diu": "dadra and nagar haveli and daman and diu",
    "dadra and nagar haveli": "dadra and nagar haveli and daman and diu",
    "nct of delhi": "delhi",
}

# A scheme *name* containing one of these is central, whatever its text mentions
CENTRAL_NAME_KEYWORDS = [
    "pradhan mantri", "pm", "pmay", "central sector", "aicte", "ugc",
]


def _word_regex(phrases):
    # \b..\b so "goa" no longer matches "goat" / "goals"
    alts = sorted((re.escape(p) for p in phrases), key=len, reverse=True)
    return re.compile(r"\b(" + "|".join(alts) + r")\b")


STATE_RE = _word_regex(STATES + list(ALIASES))
CENTRAL_NAME_RE = re.compile(
    r"(^|\W)(" + "|".join(re.escape(k.strip()) for k in CENTRAL_NAME_KEYWORDS) + r")(\W|$)"
)


STATE_ONLY_NAME_RE = re.compile(r"chief minister|mukhya ?mantri|\bcm\b", re.I)


def detect_state(text):
    """Return the most-mentioned state in the text, or None."""
    counts = {}
    for m in STATE_RE.finditer(text.lower()):
        name = ALIASES.get(m.group(1), m.group(1))
        # "New Delhi" is usually a ministry address, not a Delhi state scheme
        if name == "delhi" and text.lower()[max(0, m.start() - 4):m.start()] == "new ":
            continue
        counts[name] = counts.get(name, 0) + 1
    if not counts:
        return None
    return max(counts, key=counts.get)


def tag(scheme):
    name = str(scheme.get("scheme_name", ""))
    text = " ".join(
        str(scheme.get(k, "")) for k in ("scheme_name", "description", "eligibility")
    )

    if CENTRAL_NAME_RE.search(name.lower()) and not STATE_RE.search(name.lower()):
        return "India", "central"

    state = detect_state(text)
    if state:
        return state.title().replace(" And ", " and "), "state"

    # Chief Minister schemes are always state schemes, even when the text
    # never names the state. Leave the state blank rather than guess.
    if STATE_ONLY_NAME_RE.search(name):
        return "", "state"

    # No state mentioned anywhere -> applies India-wide -> central
    return "India", "central"


def main():
    src = RAW_PATH if os.path.exists(RAW_PATH) else OUT_PATH
    with open(src, "r", encoding="utf-8") as f:
        data = json.load(f)

    for scheme in data:
        scheme["state"], scheme["type"] = tag(scheme)

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

    # Metadata only: same order/count as before, so the existing FAISS index
    # stays aligned. Run build_index.py to also refresh the embeddings.
    with open(PKL_PATH, "wb") as f:
        pickle.dump(data, f)

    central = sum(1 for s in data if s["type"] == "central")
    print(f"Tagged {len(data)} schemes from {os.path.basename(src)}: "
          f"{central} central, {len(data) - central} state")


if __name__ == "__main__":
    main()
