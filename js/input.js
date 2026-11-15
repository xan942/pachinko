// input.js — aiming and power: the mouse aims, the wheel or slider sets power, a click drops

import { DROP } from "./config.js"; // drop point and aim limit

// setupInput: wire up the controls; onDrop(angleDeg, power) is called on each click
export function setupInput(canvas, slider, label, onDrop) {
  const aim = { angleDeg: 0, power: Number(slider.value) / 100 }; // current aim (0° = straight down) and power (0..1)

  function setPower(percent) {
    // one place that changes the power
    const clamped = Math.max(0, Math.min(100, percent)); // keep it between 0 and 100
    slider.value = clamped; // move the slider to match
    label.textContent = clamped; // update the "Power: N%" text
    aim.power = clamped / 100; // store it as 0..1
  }

  canvas.addEventListener("mousemove", (e) => {
    // aim follows the mouse
    const r = canvas.getBoundingClientRect(); // where the canvas is on screen, and its shown size
    const x = ((e.clientX - r.left) * canvas.width) / r.width; // mouse x in board pixels
    const y = ((e.clientY - r.top) * canvas.height) / r.height; // mouse y in board pixels
    const dy = Math.max(y - DROP.y, 0.001); // distance below the drop point (never ≤ 0)
    const deg = (Math.atan2(x - DROP.x, dy) * 180) / Math.PI; // angle from straight down; + = right
    aim.angleDeg = Math.max(-DROP.coneDeg, Math.min(DROP.coneDeg, deg)); // clamp into the aim cone (DROP.coneDeg each side)
  });

  canvas.addEventListener(
    "wheel",
    (e) => {
      // scroll wheel over the board changes power
      e.preventDefault(); // don't scroll the page as well
      setPower(Number(slider.value) + (e.deltaY < 0 ? 5 : -5)); // wheel up = +5%, wheel down = −5%
    },
    { passive: false },
  ); // needed so preventDefault is allowed

  slider.addEventListener("input", () => setPower(Number(slider.value))); // dragging the slider changes power
  canvas.addEventListener("click", () => onDrop(aim.angleDeg, aim.power)); // click = drop with the current aim

  setPower(Number(slider.value)); // show the starting value
  return aim; // main.js reads this to draw the aim line
}
