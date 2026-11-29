"""Structured filtering + ranking of FAISS hits. Pure Python, no model needed."""

# Frontend category value -> substring of the dataset's `category` field
CATEGORY_MAP = {
    "education": "education",
    "agriculture": "agriculture",
    "women": "women",
    "startup": "entrepreneurship",
    "health": "health",
}

# When someone picks a state, their own state's schemes get this much
# head start (in L2 distance between unit-length embeddings, range 0-4).
# Central schemes are far more numerous and usually phrased more generally,
# so without it they crowd state schemes out of the top results.
STATE_BOOST = 0.15


def _norm(value):
    value = (value or "").strip().lower()
    return "" if value in ("", "all", "all india") else value


def matches(scheme, state="", type_="", category=""):
    state, type_, category = _norm(state), _norm(type_), _norm(category)
    s_type = str(scheme.get("type", "")).lower()
    s_state = str(scheme.get("state", "")).lower()
    s_cat = str(scheme.get("category", "")).lower()

    if type_ and s_type != type_:
        return False

    # Picking a state keeps that state's schemes plus central schemes,
    # since central schemes apply in every state.
    if state and not (s_state == state or s_type == "central"):
        return False

    if category:
        needle = CATEGORY_MAP.get(category, category)
        if needle not in s_cat:
            return False

    return True


def filter_and_rank(distances, ids, schemes, state="", type_="", category="", limit=20):
    """distances/ids: one row from index.search, sorted nearest-first.

    Returns (scheme, distance) pairs, best first.
    """
    state_norm = _norm(state)
    boost = STATE_BOOST if state_norm and _norm(type_) != "central" else 0.0

    out = []
    for dist, i in zip(distances, ids):
        if i < 0 or i >= len(schemes):
            continue
        scheme = schemes[i]
        if not matches(scheme, state, type_, category):
            continue
        is_home = str(scheme.get("state", "")).lower() == state_norm
        score = float(dist) - (boost if is_home else 0.0)
        out.append((score, scheme, float(dist)))

    # At most a few thousand schemes, so one sort is cheap
    out.sort(key=lambda o: o[0])
    return [(scheme, dist) for _, scheme, dist in out[:limit]]
