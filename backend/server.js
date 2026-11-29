require("dotenv").config();

const express = require("express");
const cors = require("cors");
const axios = require("axios");

const PORT = Number(process.env.PORT) || 5000;
const RAG_API_URL = (process.env.RAG_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://localhost:3001")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const MAX_QUERY_LENGTH = 300;

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / server-to-server requests (no Origin header)
      if (!origin || ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
      return callback(new Error(`Origin ${origin} is not allowed`));
    },
  })
);
app.use(express.json({ limit: "10kb" }));

// ---------- cache ----------

const cache = new Map(); // key -> { data, expires }

function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.data;
}

function cacheSet(key, data) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    // Map keeps insertion order, so the first key is the oldest
    cache.delete(cache.keys().next().value);
  }
  cache.set(key, { data, expires: Date.now() + CACHE_TTL_MS });
}

// ---------- validation ----------

const TYPES = ["", "central", "state"];

function cleanString(value, max = 100) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  return value.trim().slice(0, max);
}

function validate(body) {
  if (!body || typeof body !== "object") return { error: "Send a JSON body." };

  const query = cleanString(body.query, MAX_QUERY_LENGTH);
  const category = cleanString(body.category);
  const state = cleanString(body.state);
  const type = cleanString(body.type);

  if (query === null || !query) return { error: "Tell us what you need in `query`." };
  if (category === null || state === null || type === null) {
    return { error: "`category`, `state` and `type` must be text." };
  }
  if (!TYPES.includes(type.toLowerCase())) {
    return { error: "`type` must be central, state, or empty." };
  }

  const params = {
    query,
    category: category.toLowerCase(),
    state: state.toLowerCase(),
    type: type.toLowerCase(),
  };

  // Optional profile for the ML prediction: only forwarded when complete
  const { age, income, occupation } = body;
  if (Number.isFinite(age) && Number.isFinite(income) && typeof occupation === "string") {
    Object.assign(params, { age, income, occupation: occupation.trim().slice(0, 50) });
  }

  return { params };
}

// ---------- routes ----------

app.get("/", (req, res) => {
  res.send("SchemeSaathi backend is running");
});

app.get("/health", async (req, res) => {
  try {
    await axios.get(`${RAG_API_URL}/docs`, { timeout: 3000 });
    res.json({ backend: "ok", search_engine: "ok" });
  } catch {
    res.status(503).json({ backend: "ok", search_engine: "unreachable", url: RAG_API_URL });
  }
});

app.post("/recommend", async (req, res) => {
  const { params, error } = validate(req.body);
  if (error) return res.status(400).json({ error });

  const cacheKey = JSON.stringify(params).toLowerCase();
  const cached = cacheGet(cacheKey);
  if (cached) return res.json(cached);

  try {
    const response = await axios.post(`${RAG_API_URL}/recommend`, params, {
      timeout: 20000,
    });
    cacheSet(cacheKey, response.data);
    return res.json(response.data);
  } catch (err) {
    const unreachable = !err.response;
    console.error("Search engine request failed:", err.response?.data || err.message);
    return res.status(unreachable ? 503 : 502).json({
      error: unreachable
        ? "The search engine isn't running. Start the FastAPI service and try again."
        : "The search engine returned an error.",
    });
  }
});

// CORS rejections and bad JSON land here instead of Express's HTML page
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "The request body isn't valid JSON." });
  }
  if (err.message?.startsWith("Origin ")) {
    return res.status(403).json({ error: err.message });
  }
  console.error(err);
  return res.status(500).json({ error: "Something went wrong on the server." });
});

app.listen(PORT, () => {
  console.log(`SchemeSaathi backend on http://localhost:${PORT} -> search engine at ${RAG_API_URL}`);
});
