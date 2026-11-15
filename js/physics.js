// physics.js — everything that talks to Matter.js: the world, walls, pegs, balls and collisions

import { BOARD, BALL, PEG, DROP, PHYSICS } from "./config.js"; // tuning values

const { Engine, Bodies, Body, Composite, Events } = window.Matter; // Matter.js parts (loaded by vendor/matter.min.js)

// createWorld: a physics engine with gravity and the two side walls
export function createWorld() {
  const engine = Engine.create(); // new empty physics world
  engine.gravity.y = PHYSICS.gravityY; // pull everything downward
  const { width, height, wall } = BOARD; // board size, for placing the walls
  const opts = { isStatic: true, label: "wall" }; // walls never move
  Composite.add(engine.world, [
    // put both walls into the world
    Bodies.rectangle(wall / 2, height / 2, wall, height * 2, opts), // left wall
    Bodies.rectangle(width - wall / 2, height / 2, wall, height * 2, opts), // right wall
  ]);
  return engine; // hand the world back to main.js
}

// stepWorld: move the simulation forward by one fixed step
export function stepWorld(engine) {
  Engine.update(engine, PHYSICS.stepMs); // same step size every time, on every computer
}

// addPegs: give every peg on the board a solid, fixed circle body
export function addPegs(engine, pegs) {
  for (const peg of pegs) {
    // one body per peg
    peg.body = Bodies.circle(peg.x, peg.y, PEG.radius, {
      isStatic: true,
      label: "peg",
    }); // fixed circle
    peg.body.peg = peg; // link the body back to its peg data
    Composite.add(engine.world, peg.body); // put it in the world
  }
}

// removePeg: take one peg's body out of the world
export function removePeg(engine, peg) {
  Composite.remove(engine.world, peg.body); // the peg stops existing physically
}

// launchBall: create a ball at the drop point, moving in the aimed direction
// angleDeg: 0 = straight down, negative = left, positive = right; power: 0..1
export function launchBall(engine, angleDeg, power) {
  const ball = Bodies.circle(DROP.x, DROP.y, BALL.radius, {
    // round body at the drop point
    restitution: BALL.restitution, // bounciness
    friction: BALL.friction, // grip against pegs
    label: "ball", // lets collisions tell balls apart
  });
  const rad = (angleDeg * Math.PI) / 180; // degrees → radians for sin/cos
  const speed = DROP.maxSpeed * power; // 0% power = no starting speed
  Body.setVelocity(ball, {
    x: Math.sin(rad) * speed,
    y: Math.cos(rad) * speed,
  }); // push along the aim
  ball.pot = 0; // money collected from pegs so far
  ball.touches = 0; // pegs claimed so far (for playtesting)
  Composite.add(engine.world, ball); // drop it into the world
  return ball; // main.js keeps track of it
}

// removeBall: take a ball out of the world
export function removeBall(engine, ball) {
  Composite.remove(engine.world, ball); // the ball stops existing physically
}

// onPegTouch: call handler(ball, peg) whenever a ball starts touching a peg
export function onPegTouch(engine, handler) {
  Events.on(engine, "collisionStart", (event) => {
    // Matter reports new contacts each step
    for (const { bodyA, bodyB } of event.pairs) {
      // each pair of bodies that just touched
      const ball =
        bodyA.label === "ball" ? bodyA : bodyB.label === "ball" ? bodyB : null; // the ball, if any
      const peg =
        bodyA.label === "peg" ? bodyA : bodyB.label === "peg" ? bodyB : null; // the peg, if any
      if (ball && peg) handler(ball, peg.peg); // only ball-on-peg contacts matter
    }
  });
}
