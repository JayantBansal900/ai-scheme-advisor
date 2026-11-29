import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL =
  process.env.REACT_APP_API_URL || "http://localhost:5000";

const FIRST_BATCH = 5;

const STATES = [
  "andhra pradesh", "arunachal pradesh", "assam", "bihar", "chhattisgarh",
  "goa", "gujarat", "haryana", "himachal pradesh", "jharkhand", "karnataka",
  "kerala", "madhya pradesh", "maharashtra", "manipur", "meghalaya",
  "mizoram", "nagaland", "odisha", "punjab", "rajasthan", "sikkim",
  "tamil nadu", "telangana", "tripura", "uttar pradesh", "uttarakhand",
  "west bengal", "delhi", "jammu and kashmir", "ladakh", "puducherry",
  "chandigarh", "andaman and nicobar islands",
  "dadra and nagar haveli and daman and diu", "lakshadweep",
];

// Starting needs. `category` matches the backend's filter values.
const NEEDS = [
  { label: "Scholarship for studies", hint: "Fees, hostel and coaching support", query: "scholarship for students", category: "education" },
  { label: "Help for farmers", hint: "Seeds, equipment, crop insurance", query: "support for farmers and crops", category: "agriculture" },
  { label: "Loan to start a business", hint: "Subsidies and low-interest loans", query: "loan to start a business", category: "startup" },
  { label: "Support for women", hint: "Marriage, maternity and self-help aid", query: "financial support for women", category: "women" },
  { label: "Free medical treatment", hint: "Hospital costs and health cover", query: "free medical treatment", category: "health" },
  { label: "Old age pension", hint: "Monthly pension for seniors and widows", query: "old age pension", category: "" },
];

const titleCase = (text) =>
  text
    .split(" ")
    .map((w) => (w === "and" ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");

// Returns every state the text could mean, best guesses first.
const findStates = (text) => {
  const t = text.trim().toLowerCase();
  if (!t) return [];
  const exact = STATES.filter((s) => s === t || t.includes(s));
  if (exact.length) return exact.slice(0, 1);
  return STATES.filter((s) => s.startsWith(t));
};

const placeText = (state) =>
  state ? titleCase(state) : "all of India";

const scopeText = (type) =>
  type === "central" ? " (central only)" : type === "state" ? " (state only)" : "";

// Where a scheme applies. A few state schemes don't name their state.
const schemePlace = (scheme) => {
  if (scheme.state && scheme.state !== "India") return scheme.state;
  return scheme.type === "state" ? "State not named" : "All of India";
};

let nextId = 1;
const msg = (from, kind, data = {}) => ({ id: nextId++, from, kind, ...data });

const GREETING = msg("saathi", "text", {
  text: "Namaste! I’m Saathi. I help you find government schemes you can apply for. What do you need help with?",
});
const NEED_CHIPS = msg("saathi", "needs");

/* ---------- small pieces ---------- */

function SaathiMark({ size = 32 }) {
  // Two overlapping circles: you and your saathi
  return (
    <svg
      className="mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <circle cx="12" cy="16" r="9" fill="var(--peacock)" />
      <circle cx="20" cy="16" r="9" fill="var(--plum)" style={{ mixBlendMode: "multiply" }} />
      <circle cx="20" cy="16" r="9" fill="none" stroke="var(--surface)" strokeWidth="1.5" />
    </svg>
  );
}

function SchemeCard({ scheme, onOpen }) {
  const central = scheme.type === "central";
  return (
    <button className="scheme" onClick={(e) => onOpen(scheme, e.currentTarget)}>
      <span className={`scheme__kind scheme__kind--${central ? "central" : "state"}`}>
        {central ? "Central" : "State"}
        <span className="scheme__place">
          {schemePlace(scheme)}
        </span>
      </span>
      <span className="scheme__name">{scheme.scheme_name}</span>
      <span className="scheme__gist">{scheme.benefits || scheme.eligibility}</span>
      <span className="scheme__more">Read details</span>
    </button>
  );
}

function ResultsMessage({ message, onOpen, onExpand }) {
  const shown = message.expanded
    ? message.results
    : message.results.slice(0, FIRST_BATCH);
  const hidden = message.results.length - shown.length;

  return (
    <div className="results">
      <div className="results__list">
        {shown.map((s, i) => (
          <SchemeCard key={`${s.scheme_name}-${i}`} scheme={s} onOpen={onOpen} />
        ))}
      </div>
      {hidden > 0 && (
        <button className="link-button" onClick={() => onExpand(message.id)}>
          Show {hidden} more
        </button>
      )}
    </div>
  );
}

function DetailPanel({ scheme, onClose, closeRef }) {
  const central = scheme.type === "central";
  return (
    <aside className="panel" role="dialog" aria-modal="false" aria-labelledby="panel-title">
      <div className="panel__bar">
        <span className={`pill pill--${central ? "central" : "state"}`}>
          {central ? "Central scheme" : "State scheme"}
        </span>
        <button ref={closeRef} className="icon-button" onClick={onClose} aria-label="Close details">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="panel__body">
        <h2 id="panel-title" className="panel__title">{scheme.scheme_name}</h2>
        <p className="panel__where">
          {scheme.state && scheme.state !== "India"
            ? `For residents of ${scheme.state}`
            : scheme.type === "state"
              ? "A state scheme; the listing doesn’t name the state"
              : "Available across India"}
          {scheme.category ? `. ${scheme.category}` : ""}
        </p>

        <section className="panel__section">
          <h3>Who can apply</h3>
          <p>{scheme.eligibility || "Eligibility isn’t listed for this scheme."}</p>
        </section>

        <section className="panel__section">
          <h3>What you get</h3>
          <p>{scheme.benefits || "Benefits aren’t listed for this scheme."}</p>
        </section>

        {scheme.description && (
          <section className="panel__section">
            <h3>About the scheme</h3>
            <p>{scheme.description}</p>
          </section>
        )}

        <div className="panel__apply">
          <p>
            To apply, check the latest rules on myScheme or visit your nearest
            Common Service Centre (CSC) with your Aadhaar and documents.
          </p>
          <a
            className="button button--primary"
            href="https://www.myscheme.gov.in/search"
            target="_blank"
            rel="noreferrer"
          >
            Open myScheme
          </a>
        </div>
      </div>
    </aside>
  );
}

/* ---------- app ---------- */

function App() {
  const [messages, setMessages] = useState([GREETING, NEED_CHIPS]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);

  // What Saathi knows so far
  const [stage, setStage] = useState("need"); // need | state | done
  const [pending, setPending] = useState(null); // { query, category }
  const [place, setPlace] = useState(null); // null = not asked yet, "" = all of India
  const [lastSearch, setLastSearch] = useState(null);

  const [openScheme, setOpenScheme] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const closeRef = useRef(null);
  const triggerRef = useRef(null);

  const push = useCallback(
    (...items) => setMessages((m) => [...m, ...items]),
    []
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const search = useCallback(async (params) => {
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/recommend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const results = data.recommendations || [];
      setLastSearch(params);
      setStage("done");

      const where = `${placeText(params.state)}${scopeText(params.type)}`;
      if (results.length === 0) {
        push(
          msg("saathi", "text", {
            text: `I couldn’t find schemes for “${params.query}” in ${where}. Try other words, or search all of India.`,
          }),
          msg("saathi", "refine")
        );
      } else {
        push(
          msg("saathi", "text", {
            text:
              results.length === 1
                ? `I found one scheme for “${params.query}” in ${where}.`
                : `Here are ${results.length} schemes for “${params.query}” in ${where}. The closest matches come first.`,
          }),
          msg("saathi", "results", { results, expanded: false }),
          msg("saathi", "refine")
        );
      }
    } catch (err) {
      console.error(err);
      push(
        msg("saathi", "error", {
          text: "I can’t reach the scheme service right now. Make sure the backend is running on port 5000, then try again.",
          retry: params,
        })
      );
    } finally {
      // Whatever happened, the next typed message is a new need, not a state
      setStage("done");
      setBusy(false);
    }
  }, [push]);

  const askOrSearch = (need) => {
    if (place === null) {
      setPending(need);
      setStage("state");
      push(
        msg("saathi", "text", {
          text: "Which state do you live in? I’ll include your state’s schemes along with central ones.",
        }),
        msg("saathi", "states")
      );
    } else {
      search({ query: need.query, category: need.category, state: place, type: "" });
    }
  };

  const chooseNeed = (need) => {
    if (busy) return;
    push(msg("user", "text", { text: need.label }));
    askOrSearch({ query: need.query, category: need.category });
  };

  const chooseState = (state) => {
    if (busy) return;
    push(msg("user", "text", { text: state ? titleCase(state) : "Show all of India" }));
    setPlace(state);
    search({ query: pending.query, category: pending.category, state, type: "" });
  };

  const refine = (changes, label) => {
    if (busy || !lastSearch) return;
    push(msg("user", "text", { text: label }));
    search({ ...lastSearch, ...changes });
  };

  const changeState = () => {
    if (busy || !lastSearch) return;
    push(
      msg("user", "text", { text: "Change my state" }),
      msg("saathi", "text", { text: "Sure. Which state should I look in?" }),
      msg("saathi", "states")
    );
    setPending({ query: lastSearch.query, category: lastSearch.category });
    setStage("state");
  };

  const startOver = () => {
    setMessages([GREETING, NEED_CHIPS]);
    setStage("need");
    setPending(null);
    setPlace(null);
    setLastSearch(null);
    setOpenScheme(null);
    setInput("");
    inputRef.current?.focus();
  };

  const send = (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");

    if (stage === "state") {
      push(msg("user", "text", { text }));
      const options = findStates(text);
      if (options.length > 1) {
        push(
          msg("saathi", "text", {
            text: `Do you mean ${options.map(titleCase).join(" or ")}?`,
          }),
          msg("saathi", "states", { only: options })
        );
      } else if (options.length === 1 || /\b(all|india|any)\b/i.test(text)) {
        const value = options[0] || "";
        setPlace(value);
        search({ query: pending.query, category: pending.category, state: value, type: "" });
      } else {
        push(
          msg("saathi", "text", {
            text: `I don’t know a state called “${text}”. Pick one from the list, or choose all of India.`,
          }),
          msg("saathi", "states")
        );
      }
      return;
    }

    push(msg("user", "text", { text }));
    askOrSearch({ query: text, category: "" });
  };

  const expand = (id) =>
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, expanded: true } : x)));

  const openDetails = (scheme, trigger) => {
    triggerRef.current = trigger;
    setOpenScheme(scheme);
  };

  const closeDetails = useCallback(() => {
    setOpenScheme(null);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!openScheme) return undefined;
    closeRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && closeDetails();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openScheme, closeDetails]);

  // Only the latest chip group stays clickable, so old choices can't
  // fire out of order.
  const lastInteractiveId = [...messages]
    .reverse()
    .find((m) => ["needs", "states", "refine"].includes(m.kind))?.id;

  const renderMessage = (m) => {
    const live = m.id === lastInteractiveId && !busy;

    switch (m.kind) {
      case "needs":
        return (
          <div className="chips" role="group" aria-label="What you need help with">
            {NEEDS.map((n) => (
              <button key={n.label} className="chip" disabled={!live} onClick={() => chooseNeed(n)}>
                {n.label}
              </button>
            ))}
          </div>
        );

      case "states":
        return (
          <div className="states">
            <div className="chips chips--dense" role="group" aria-label="Your state">
              {(m.only || STATES).map((s) => (
                <button key={s} className="chip chip--small" disabled={!live} onClick={() => chooseState(s)}>
                  {titleCase(s)}
                </button>
              ))}
            </div>
            <button className="chip chip--strong" disabled={!live} onClick={() => chooseState("")}>
              Show all of India
            </button>
          </div>
        );

      case "results":
        return <ResultsMessage message={m} onOpen={openDetails} onExpand={expand} />;

      case "refine":
        return (
          <div className="chips" role="group" aria-label="Narrow down">
            {lastSearch?.type !== "central" && (
              <button className="chip" disabled={!live} onClick={() => refine({ type: "central" }, "Only central schemes")}>
                Only central schemes
              </button>
            )}
            {lastSearch?.type !== "state" && lastSearch?.state && (
              <button className="chip" disabled={!live} onClick={() => refine({ type: "state" }, "Only my state’s schemes")}>
                Only {titleCase(lastSearch.state)} schemes
              </button>
            )}
            {lastSearch?.type && (
              <button className="chip" disabled={!live} onClick={() => refine({ type: "" }, "Show central and state")}>
                Central and state
              </button>
            )}
            <button className="chip" disabled={!live} onClick={changeState}>
              Change state
            </button>
          </div>
        );

      case "error":
        return (
          <div className="bubble bubble--error">
            <p>{m.text}</p>
            <button
              className="link-button"
              disabled={busy}
              onClick={() => search(m.retry)}
            >
              Try again
            </button>
          </div>
        );

      default:
        return (
          <div className={`bubble bubble--${m.from}`}>
            <p>{m.text}</p>
          </div>
        );
    }
  };

  const fresh = messages.length === 2 && stage === "need";

  // Group consecutive messages from the same sender into one turn
  const turns = [];
  messages.forEach((m) => {
    const last = turns[turns.length - 1];
    if (last && last.from === m.from) last.items.push(m);
    else turns.push({ from: m.from, key: m.id, items: [m] });
  });

  return (
    <div className={`app${openScheme ? " app--panel" : ""}`}>
      <header className="top">
        <div className="brand">
          <SaathiMark />
          <span className="brand__name">SchemeSaathi</span>
        </div>
        <button className="button button--quiet" onClick={startOver}>
          Start over
        </button>
      </header>

      <div className="stage">
        <main className="chat">
          <div className="log" role="log" aria-live="polite" aria-label="Conversation with Saathi">
            {fresh ? (
              <div className="welcome">
                <SaathiMark size={56} />
                <h1 className="welcome__title">Namaste, I’m Saathi.</h1>
                <p className="welcome__lead">
                  Tell me what you need, and I’ll find central and state
                  government schemes you can apply for.
                </p>
                <div className="welcome__grid" role="group" aria-label="What you need help with">
                  {NEEDS.map((n) => (
                    <button key={n.label} className="need" onClick={() => chooseNeed(n)}>
                      <span className="need__label">{n.label}</span>
                      <span className="need__hint">{n.hint}</span>
                    </button>
                  ))}
                </div>
                <p className="welcome__or">Or type it in your own words below.</p>
              </div>
            ) : (
            <div className="log__inner">
              {turns.map((t) => (
                <div key={t.key} className={`turn turn--${t.from}`}>
                  {t.from === "saathi" && (
                    <div className="turn__avatar"><SaathiMark size={28} /></div>
                  )}
                  <div className="turn__items">
                    {t.items.map((m) => (
                      <div key={m.id} className="turn__item">{renderMessage(m)}</div>
                    ))}
                  </div>
                </div>
              ))}

              {busy && (
                <div className="turn turn--saathi">
                  <div className="turn__avatar"><SaathiMark size={28} /></div>
                  <div className="bubble bubble--saathi typing" aria-label="Saathi is looking">
                    <span /><span /><span />
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
            )}
          </div>

          <form className="composer" onSubmit={send}>
            <label htmlFor="composer-input" className="sr-only">
              {stage === "state" ? "Type your state" : "Describe what you need"}
            </label>
            <input
              id="composer-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                stage === "state"
                  ? "Type your state"
                  : "Type what you need, in your own words"
              }
              autoComplete="off"
            />
            <button className="send" type="submit" disabled={busy || !input.trim()} aria-label="Send">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 10h12M10 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
          <p className="disclaimer">
            SchemeSaathi isn’t a government website. Always confirm details on the official portal before applying.
          </p>
        </main>

        {openScheme && (
          <>
            <div className="scrim" onClick={closeDetails} aria-hidden="true" />
            <DetailPanel scheme={openScheme} onClose={closeDetails} closeRef={closeRef} />
          </>
        )}
      </div>
    </div>
  );
}

export default App;
