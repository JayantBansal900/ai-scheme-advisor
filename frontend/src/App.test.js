import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";

const scheme = (n, extra = {}) => ({
  scheme_name: `Scheme ${n}`,
  state: "Rajasthan",
  type: "state",
  category: "Education & Learning",
  description: `About scheme ${n}`,
  eligibility: `Eligibility for scheme ${n}`,
  benefits: `Benefits of scheme ${n}`,
  ...extra,
});

const mockApi = (recommendations, ok = true) => {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 503,
    json: async () => ({
      best_match: recommendations[0]?.scheme_name ?? null,
      predicted_scheme: null,
      recommendations,
    }),
  });
};

const sentBodies = () => global.fetch.mock.calls.map(([, opts]) => JSON.parse(opts.body));
const composer = () => screen.getByRole("textbox");
const send = (text) => {
  fireEvent.change(composer(), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};
// Only the newest group of quick replies is clickable
const liveButton = (name) =>
  screen.getAllByRole("button", { name }).find((b) => !b.disabled);

afterEach(() => {
  jest.restoreAllMocks();
  delete global.fetch;
});

test("welcome screen greets the user and lists starting needs", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: /namaste, i’m saathi/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /scholarship for studies/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /old age pension/i })).toBeInTheDocument();
});

test("picking a need asks for the state, then searches with both", async () => {
  mockApi([scheme(1), scheme(2, { type: "central", state: "India" })]);
  render(<App />);

  fireEvent.click(screen.getByRole("button", { name: /scholarship for studies/i }));
  expect(screen.getByText(/which state do you live in/i)).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();

  fireEvent.click(liveButton("Rajasthan"));

  expect(await screen.findByText("Scheme 1")).toBeInTheDocument();
  expect(screen.getByText(/here are 2 schemes/i)).toBeInTheDocument();
  expect(sentBodies()[0]).toEqual({
    query: "scholarship for students",
    category: "education",
    state: "rajasthan",
    type: "",
  });
});

test("opening a scheme shows full details and Escape closes them", async () => {
  mockApi([scheme(1)]);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /scholarship for studies/i }));
  fireEvent.click(liveButton("Show all of India"));

  fireEvent.click(await screen.findByRole("button", { name: /scheme 1/i }));
  const panel = screen.getByRole("dialog");
  expect(within(panel).getByText("Eligibility for scheme 1")).toBeInTheDocument();
  expect(within(panel).getByText("About scheme 1")).toBeInTheDocument();

  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("only five results show until the user asks for more", async () => {
  mockApi(Array.from({ length: 8 }, (_, i) => scheme(i + 1)));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /help for farmers/i }));
  fireEvent.click(liveButton("Show all of India"));

  await screen.findByText("Scheme 1");
  expect(screen.queryByText("Scheme 6")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Show 3 more" }));
  expect(screen.getByText("Scheme 8")).toBeInTheDocument();
});

test("an ambiguous typed state gets a follow-up question", () => {
  mockApi([]);
  render(<App />);
  send("fees for nursing course");
  send("utt");
  expect(screen.getByText("Do you mean Uttar Pradesh or Uttarakhand?")).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

test("Saathi remembers the state for the next question and can narrow to central", async () => {
  mockApi([scheme(1)]);
  render(<App />);
  send("pension");
  send("Haryana");
  await screen.findByText("Scheme 1");

  send("free hospital treatment");
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
  expect(sentBodies()[1]).toMatchObject({ query: "free hospital treatment", state: "haryana" });

  await screen.findAllByText("Scheme 1");
  fireEvent.click(liveButton("Only central schemes"));
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3));
  expect(sentBodies()[2]).toMatchObject({ type: "central", state: "haryana" });
});

test("a failed request shows an error with a retry, and the next message is a new need", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  mockApi([], false);
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /loan to start a business/i }));
  fireEvent.click(liveButton("Show all of India"));

  expect(await screen.findByText(/can’t reach the scheme service/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  expect(composer()).toHaveAttribute("placeholder", expect.stringMatching(/what you need/i));
});

test("Start over returns to the welcome screen", async () => {
  mockApi([scheme(1)]);
  render(<App />);
  send("pension");
  send("all india");
  await screen.findByText("Scheme 1");

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  });
  expect(screen.getByRole("heading", { name: /namaste, i’m saathi/i })).toBeInTheDocument();
});
