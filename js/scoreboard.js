// scoreboard.js — the global scoreboard: read the top 10, submit one entry, get its place
// Live: talks to footprintz's data API at /api/scores (same site, so no CORS).
// Locally (127.0.0.1 or localhost) the API can't be reached from the page, so a mock
// store with the same rules and answers stands in. Add ?mock=busy or ?mock=offline to
// the local URL to test those paths.

import { SCOREBOARD } from "./config.js"; // API path, timeout, score cap, board size

// ── Checks the API makes too ─────────────────────────────────────────────────────

// validInitials: exactly 3 letters A–Z, as the API requires
export function validInitials(s) {
  return typeof s === "string" && /^[A-Z]{3}$/.test(s); // anything else would get a 400
}

// validScore: a whole number from 0 to the API's cap
export function validScore(n) {
  return Number.isInteger(n) && n >= 0 && n <= SCOREBOARD.maxScore; // anything else would get a 400
}

// scoreFromBank: the bank as a whole-dollar score, rounded up when there are cents
export function scoreFromBank(bank) {
  const cents = Math.round(bank * 100); // to whole cents first, so float noise (47.000000001) doesn't round up
  return Math.max(0, Math.ceil(cents / 100)); // up to the next dollar; never below 0
}

// ── Where answers come from ──────────────────────────────────────────────────────

// isLocal: true when the game runs on the local test server
function isLocal() {
  const host = globalThis.location?.hostname; // undefined outside a browser
  return host === "127.0.0.1" || host === "localhost"; // the two local names
}

// mockMode: "ok", "busy" or "offline", from ?mock=… in the local URL
function mockMode() {
  const mode = new URLSearchParams(globalThis.location?.search ?? "").get(
    "mock",
  ); // e.g. ?mock=busy
  return mode === "busy" || mode === "offline" ? mode : "ok"; // anything else behaves normally
}

export const usingMock = isLocal(); // decided once, when the page loads

// ── Live API ─────────────────────────────────────────────────────────────────────

// sha256Hex: the hex SHA-256 of a string's UTF-8 bytes (what x-amz-content-sha256 must carry)
async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text); // the exact bytes fetch will send
  const digest = await crypto.subtle.digest("SHA-256", bytes); // 32-byte hash
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(""); // as 64 hex digits
}

// request: one call to the API with a timeout; null if it never got an answer
async function request(method, body) {
  const ctrl = new AbortController(); // lets the timeout cancel the call
  const timer = setTimeout(() => ctrl.abort(), SCOREBOARD.timeoutMs); // give up after the timeout
  try {
    const init = {
      method,
      signal: ctrl.signal,
      cache: "no-store",
      headers: {},
    }; // never use a cached answer
    if (body !== undefined) {
      // a POST: send the body with its type and hash
      init.headers["content-type"] = "application/json"; // the API takes only JSON
      init.headers["x-amz-content-sha256"] = await sha256Hex(body); // CloudFront signs with it; Lambda refuses a body without it
      init.body = body; // the exact string that was hashed
    }
    const res = await fetch(SCOREBOARD.api, init); // same-site call: /api/scores
    const json = (res.headers.get("content-type") ?? "").startsWith(
      "application/json",
    ); // the site's HTML 404 page is not
    const data = json ? await res.json().catch(() => null) : null; // parse only JSON answers
    return { status: res.status, json, data }; // what came back
  } catch {
    return null; // network error, or the timeout fired
  } finally {
    clearTimeout(timer); // the call is over either way
  }
}

// cleanList: keep only well-formed rows from a board answer
function cleanList(list) {
  if (!Array.isArray(list)) return null; // not a board at all
  return list
    .filter((r) => validInitials(r?.initials) && Number.isInteger(r?.score)) // drop anything odd
    .map((r) => ({ initials: r.initials, score: r.score })) // only the two fields
    .slice(0, SCOREBOARD.topN); // at most 10
}

// liveTop: GET the top 10 from the API
async function liveTop() {
  const r = await request("GET"); // read the board
  if (!r || r.status !== 200 || !r.json) return null; // offline, refused, or not JSON
  return cleanList(r.data); // the rows, or null if the answer was malformed
}

// liveSubmit: POST one entry to the API
async function liveSubmit(initials, score) {
  const body = JSON.stringify({ initials, score }); // built once: these bytes are hashed and sent
  const r = await request("POST", body); // send it
  if (!r || !r.json) return { status: "unavailable" }; // offline, timed out, or a 403 shown as the HTML 404 page
  if (r.status === 201) {
    // stored
    const rank = Number.isInteger(r.data?.rank) ? r.data.rank : null; // its place, if the API could count it
    return { status: "ok", rank }; // success
  }
  if (r.status === 503) return { status: "busy" }; // the table's capacity was hit: try again
  if (r.status === 400 || r.status === 413 || r.status === 415)
    return { status: "rejected" }; // the API refused the entry
  return { status: "unavailable" }; // anything else
}

// ── Mock store (local testing only) ──────────────────────────────────────────────

const mockRows = []; // entries this page has "stored": { initials, score, at }
let mockClock = 0; // order of arrival, so ties rank the earlier entry first

// mockSorted: the mock board in scoreboard order, like the API's sort key
function mockSorted() {
  return [...mockRows].sort((a, b) => b.score - a.score || a.at - b.at); // higher score first; on a tie, earlier first
}

// mockAnswer: wait a moment like a network call would, then answer
function mockAnswer(value) {
  return new Promise((resolve) => setTimeout(() => resolve(value), 150)); // 150 ms
}

// mockTop: the mock's top 10
async function mockTop() {
  if (mockMode() === "offline") return mockAnswer(null); // pretend the API is down
  return mockAnswer(
    mockSorted()
      .slice(0, SCOREBOARD.topN)
      .map(({ initials, score }) => ({ initials, score })),
  ); // top 10
}

// mockSubmit: store one entry in the mock and report its place
async function mockSubmit(initials, score) {
  const mode = mockMode(); // ok, busy or offline
  if (mode === "offline") return mockAnswer({ status: "unavailable" }); // pretend the API is down
  if (mode === "busy") return mockAnswer({ status: "busy" }); // pretend the table is over capacity
  const row = { initials, score, at: mockClock++ }; // a new entry
  mockRows.push(row); // "store" it
  return mockAnswer({ status: "ok", rank: mockSorted().indexOf(row) + 1 }); // its place, 1 = top
}

// ── What the game calls ──────────────────────────────────────────────────────────

// fetchTop: the top 10 as [{ initials, score }], highest first; null if it couldn't be loaded
export function fetchTop() {
  return usingMock ? mockTop() : liveTop(); // the mock locally, the API live
}

// submit: store one entry. Resolves to { status: "ok", rank } (rank null if unknown),
// or { status: "busy" | "rejected" | "unavailable" }
export function submit(initials, score) {
  if (!validInitials(initials) || !validScore(score))
    return Promise.resolve({ status: "rejected" }); // the API would refuse it anyway
  return usingMock ? mockSubmit(initials, score) : liveSubmit(initials, score); // the mock locally, the API live
}
