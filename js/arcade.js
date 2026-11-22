// arcade.js — the arcade-style initials picker: three letter slots, set with keys or buttons
//
// pickInitials(host) fills an element (the game-over dialog, Step 3) with the picker and
// resolves to the chosen initials, e.g. "ABC", when the player presses Enter or OK.

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; // the only letters the scoreboard accepts

let lastInitials = "AAA"; // the initials entered last on this page; forgotten on reload

// shiftLetter: the letter `step` places along the alphabet, wrapping Z → A and A → Z
export function shiftLetter(ch, step) {
  const i = LETTERS.indexOf(ch); // 0 for A … 25 for Z
  return LETTERS[(i + step + 26) % 26]; // +26 keeps it positive before wrapping
}

// pickerKey: the picker's state after one key press, or the same object if the key does nothing.
// state = { letters: ["A", "B", "C"], slot: 0 to 2, done: true once submitted }
export function pickerKey(state, key) {
  const letters = [...state.letters]; // a copy, so the old state stays as it was
  let slot = state.slot; // the slot being changed
  if (key === "ArrowUp")
    letters[slot] = shiftLetter(letters[slot], 1); // next letter
  else if (key === "ArrowDown")
    letters[slot] = shiftLetter(letters[slot], -1); // previous letter
  else if (key === "ArrowLeft" || key === "Backspace")
    slot = Math.max(0, slot - 1); // one slot left
  else if (key === "ArrowRight")
    slot = Math.min(2, slot + 1); // one slot right
  else if (key === "Enter")
    return { letters, slot, done: true }; // submit
  else if (/^[a-z]$/i.test(key)) {
    // a typed letter: put it in this slot and move right
    letters[slot] = key.toUpperCase(); // a → A
    slot = Math.min(2, slot + 1); // the last slot stays put
  } else return state; // any other key: not ours
  return { letters, slot, done: false }; // the new state
}

// el: a new element with a class and optional text
function el(tag, cls, text = "") {
  const e = document.createElement(tag); // the element
  e.className = cls; // its class, for style.css
  e.textContent = text; // text only, never HTML
  return e; // ready to add
}

// button: a new button with a label for screen readers and a click action
function button(text, label, onClick) {
  const b = el("button", "arcade-btn", text); // the button
  b.type = "button"; // a plain button, not a form submit
  b.setAttribute("aria-label", label); // e.g. "Letter 2 up"
  b.addEventListener("click", onClick); // what a click does
  return b; // ready to add
}

// pickInitials: show the picker inside host and resolve to the initials once submitted
export function pickInitials(host) {
  return new Promise((resolve) => {
    let state = { letters: [...lastInitials], slot: 0, done: false }; // start from the last initials
    const title = el("p", "picker-title", "Enter your initials"); // heading
    const group = el("div", "picker"); // the three slots in a row
    group.setAttribute("role", "group"); // read as one control
    group.setAttribute("aria-label", "Initials"); // its name
    const slots = [0, 1, 2].map((i) => {
      // one column per slot: ▲, the letter, ▼
      const box = el("div", "slot"); // the column
      const letter = el("span", "letter"); // the big letter
      letter.addEventListener("click", () => press(i, null)); // clicking a letter selects its slot
      box.append(
        button("▲", `Letter ${i + 1} up`, () => press(i, "ArrowUp")), // next letter
        letter, // the letter itself
        button("▼", `Letter ${i + 1} down`, () => press(i, "ArrowDown")), // previous letter
      );
      group.append(box); // into the row
      return { box, letter }; // kept for render()
    });
    const ok = button("OK", "Submit initials", () =>
      press(state.slot, "Enter"),
    ); // submit button
    const help = el("p", "help", "↑↓ letter · ←→ slot · type A–Z · Enter"); // the keys
    host.replaceChildren(title, group, ok, help); // replace whatever host showed before

    // render: show the letters and mark the current slot
    function render() {
      slots.forEach(({ box, letter }, i) => {
        letter.textContent = state.letters[i]; // the slot's letter
        box.classList.toggle("current", i === state.slot); // underline the current slot
      });
    }

    // press: a button or letter click, applied to slot i (key null = just select the slot)
    function press(i, key) {
      state = { ...state, slot: i }; // the clicked slot becomes current
      if (key) state = pickerKey(state, key); // then apply the key
      render(); // show the change
      if (state.done) finish(); // OK was pressed
    }

    // onKey: a key pressed anywhere inside host
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return; // leave shortcuts (Ctrl+R …) to the browser
      const next = pickerKey(state, e.key); // what the key does
      if (next === state) return; // not a picker key: Tab, Space and the rest work as usual
      e.preventDefault(); // stop the arrows scrolling, and Enter clicking the focused button too
      state = next; // apply it
      render(); // show it
      if (state.done) finish(); // Enter was pressed
    }

    // finish: remember the initials, stop listening, and hand them back
    function finish() {
      host.removeEventListener("keydown", onKey); // no more key handling
      lastInitials = state.letters.join(""); // the start for the next game over
      resolve(lastInitials); // e.g. "ABC"
    }

    host.addEventListener("keydown", onKey); // keys reach host from any focused button inside it
    render(); // first paint
  });
}
