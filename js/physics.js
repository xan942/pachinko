// physics.js — everything that talks to Matter.js: the world, walls, pegs, balls and collisions

import { BOARD, BALL, PEG, DROP, PHYSICS, POCKET } from "./config.js"; // tuning values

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

// createBall: a ball at (x, y) moving at (vx, vy), carrying a pot
export function createBall(engine, x, y, vx, vy, tier, pot) {
  const ball = Bodies.circle(x, y, BALL.radius, {
    // round body
    restitution: BALL.restitution, // bounciness
    friction: BALL.friction, // grip against pegs
    label: "ball", // lets collisions tell balls apart
  });
  Body.setVelocity(ball, { x: vx, y: vy }); // starting motion
  ball.pot = pot; // money collected from pegs so far
  ball.tier = tier; // tier multiplier (m)
  ball.adds = 0; // sum of multiplier additives picked up this drop
  ball.touches = 0; // pegs claimed so far (for playtesting)
  ball.portals = 0; // times it has been sent back to the top
  Composite.add(engine.world, ball); // drop it into the world
  return ball; // main.js keeps track of it
}

// launchBall: a new ball at the drop point, moving in the aimed direction
// angleDeg: 0 = straight down, negative = left, positive = right; power: 0..1
export function launchBall(engine, angleDeg, power, tier) {
  const rad = (angleDeg * Math.PI) / 180; // degrees → radians for sin/cos
  const speed = DROP.maxSpeed * power; // 0% power = no starting speed
  return createBall(
    engine,
    DROP.x,
    DROP.y,
    Math.sin(rad) * speed,
    Math.cos(rad) * speed,
    tier,
    0,
  ); // empty pot
}

// pushBall: throw a ball in a random direction, faster than it was going
export function pushBall(ball, rng) {
  const speed = Math.max(ball.speed * PEG.pushSpeed, PEG.pushMinSpeed); // new speed
  const dir = rng() * Math.PI * 2; // random direction, all the way round
  Body.setVelocity(ball, {
    x: Math.cos(dir) * speed,
    y: Math.sin(dir) * speed,
  }); // apply it
}

// portalBall: send a ball back to the drop point, at rest
export function portalBall(ball) {
  Body.setPosition(ball, { x: DROP.x, y: DROP.y }); // back to the top
  Body.setVelocity(ball, { x: 0, y: 0 }); // no speed
}

// addDividers: a thin solid wall between each pair of neighbouring pockets
export function addDividers(engine, pockets) {
  const h = BOARD.height - POCKET.top; // divider height
  const bodies = pockets.slice(1).map((p) =>
    // one divider at the left edge of every pocket except the first
    Bodies.rectangle(p.x0, POCKET.top + h / 2, POCKET.divider, h, {
      isStatic: true,
      label: "divider",
    }),
  );
  Composite.add(engine.world, bodies); // put them in the world
  return bodies; // main.js removes them before the next board
}

// removeBodies: take a list of bodies out of the world
export function removeBodies(engine, bodies) {
  Composite.remove(engine.world, bodies); // remove them all at once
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
