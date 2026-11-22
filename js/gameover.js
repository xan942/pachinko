// gameover.js — the end-of-run dialog: final score, initials entry, then the top 10 plus the player's own line
//
// showGameOver({ score, reason }) opens the dialog and resolves once the player presses "New run".
// It never waits for the dialog's own "close" event: it resolves from its own buttons, so a
// browser that skips that event can't leave the game stuck.

import { fetchTop, submit } from "./scoreboard.js"; // the global scoreboard (mock store locally)
import { pickInitials } from "./arcade.js"; // the 3-slot initials picker

// boardRows: the rows to show, as [{ place, initials, score, me, own }]
// top = the top 10 (or null if it didn't load); mine = { initials, score, rank } (rank null if unknown)
export function boardRows(top, mine) {
  const rows = (top ?? []).map((r, i) => ({
    place: `${i + 1}.`, // 1. to 10.
    initials: r.initials, // e.g. ABC
    score: r.score, // whole dollars
    me: mine.rank === i + 1, // this row is the player's own entry
    own: false, // not the extra line
  }));
  rows.push({
    place: mine.rank ? `${mine.rank}.` : "—", // the player's place, or a dash when it isn't known
    initials: mine.initials, // their initials, or --- when they skipped
    score: mine.score, // their score
    me: true, // highlighted
    own: true, // the extra line, set apart from the top 10
  });
  return rows; // ready for the table
}

// el: a new element with a class and optional text (text only, never HTML)
function el(tag, cls, text = "") {
  const e = document.createElement(tag); // the element
  if (cls) e.className = cls; // its class, for style.css
  e.textContent = text; // plain text
  return e; // ready to add
}

// button: a new button that runs onClick
function button(text, onClick) {
  const b = el("button", "arcade-btn", text); // the button
  b.type = "button"; // a plain button, not a form submit
  b.addEventListener("click", onClick); // what a click does
  return b; // ready to add
}

// scoreTable: one table for the top 10 and the player's line, so every column lines up
function scoreTable(rows) {
  const table = el("table", "scores"); // the table
  const body = el("tbody"); // its rows
  for (const r of rows) {
    const tr = el("tr"); // one row
    if (r.me) tr.classList.add("me"); // the player's entry: highlighted
    if (r.own) tr.classList.add("own"); // the extra line: a rule above it
    tr.append(
      el("td", "place", r.place),
      el("td", "initials", r.initials),
      el("td", "score", String(r.score)),
    ); // place · initials · score
    body.append(tr); // into the table
  }
  table.append(body); // body into the table
  return table; // ready to add
}

// showGameOver: the end-of-run dialog; resolves when the player starts a new run
export function showGameOver({ score, reason }) {
  const dialog = document.getElementById("game-over"); // the <dialog> in index.html
  return new Promise((resolve) => {
    let stage = "pick"; // pick → sending → board

    const title = el("h2", "", "Run over"); // heading
    title.id = "go-title"; // the dialog's name (aria-labelledby in index.html)
    const result = el("p", "", `${reason} · Score ${score}`); // how it ended and the score
    const main = el("div", "go-main"); // the part that changes: picker, then the board
    const status = el("p", "status"); // short messages: sending, busy, offline
    status.setAttribute("aria-live", "polite"); // read out when it changes
    const actions = el("div", "actions"); // the buttons along the bottom
    dialog.replaceChildren(title, result, main, status, actions); // replace the last run's contents

    // onCancel: Escape skips the entry while picking, and starts a new run from the board
    function onCancel(e) {
      e.preventDefault(); // the dialog stays open; this code decides what happens
      if (stage === "pick")
        skip(); // no entry
      else if (stage === "board") newRun(); // same as the New run button
    }
    dialog.addEventListener("cancel", onCancel); // Escape fires "cancel" on a modal dialog

    // newRun: close the dialog and hand control back to the game
    function newRun() {
      dialog.removeEventListener("cancel", onCancel); // this run's handler is done
      dialog.close(); // hide it
      resolve(); // main.js starts the new run
    }

    // skip: no entry; show the board with the player's line unplaced
    function skip() {
      showBoard({ initials: "---", score, rank: null }); // dashes for initials, no place
    }

    // send: submit the entry once; only "busy" offers a retry
    async function send(initials) {
      stage = "sending"; // Escape does nothing while sending
      main.replaceChildren(); // the picker is done
      actions.replaceChildren(); // no buttons while sending
      status.textContent = "Sending…"; // let the player know
      const r = await submit(initials, score); // POST /api/scores (or the mock)
      if (r.status === "ok")
        return showBoard({ initials, score, rank: r.rank }); // stored: rank, or null if not counted
      if (r.status === "busy") {
        // the table's capacity was hit: let the player try again or give up
        stage = "pick"; // Escape skips, as before the entry
        status.textContent = "Scoreboard busy."; // why
        const again = button("Try again", () => send(initials)); // same initials, one more try
        actions.replaceChildren(again, button("Skip", skip)); // the two choices
        again.focus(); // Enter retries
        return;
      }
      showBoard(
        { initials, score, rank: null },
        r.status === "rejected" ? "Entry refused." : "Scoreboard offline.",
      ); // not stored
    }

    // showBoard: the top 10 and the player's line, then the New run button
    async function showBoard(mine, note = "") {
      stage = "sending"; // still loading; Escape waits
      main.replaceChildren(); // clear the picker or the retry
      actions.replaceChildren(); // and its buttons
      status.textContent = "Loading scoreboard…"; // let the player know
      const top = await fetchTop(); // GET /api/scores (or the mock); null if it failed
      stage = "board"; // Escape now starts a new run
      main.replaceChildren(scoreTable(boardRows(top, mine))); // the table
      status.textContent = [
        ...new Set([note, top ? "" : "Scoreboard offline."]),
      ]
        .filter(Boolean)
        .join(" "); // anything that went wrong, each message once
      const again = button("New run", newRun); // start over
      actions.replaceChildren(again); // the only button
      again.focus(); // Enter starts the new run
    }

    const picker = el("div"); // the picker's own box; removed once it's done, so its keys stop
    main.replaceChildren(picker); // into the changing part
    actions.replaceChildren(button("Skip", skip)); // skip without an entry
    dialog.showModal(); // open it over the board; the page behind can't be clicked
    pickInitials(picker).then((initials) => {
      if (stage === "pick" && picker.isConnected) send(initials); // ignore it after Skip
    });
    picker.querySelector("button")?.focus(); // start on the first slot, so the keys work at once
  });
}
