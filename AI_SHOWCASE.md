# Building STRATOS REDLINE with IntelliJ IDEA and Junie

> Case study for the Best AI-Powered Workflow Story award.
> Tools: IntelliJ IDEA, Junie, Node.js tests, and Chrome DevTools.

## Start with the booth experience

I wanted a game people could understand while waiting in line. The core choice is simple: collect points, build a multiplier, then decide when to save them before a wipeout takes the points at risk. That became STRATOS REDLINE, a three-lane highway racer with a 75-second run across three 25-second stages and two vehicle choices. The full run stays within Category 3's guidance of ideally under three minutes.

I used Junie in IntelliJ IDEA to explore and implement ideas, but kept the product decisions in my hands. I started by testing the scoring loop, then built the highway, vehicle controls, and visuals around it. The game does not depend on a framework, a server, or an internet connection to run at the booth.

## Decisions that changed the game

- **Make it feel like an arcade cabinet.** Early screens looked too much like a dashboard. I removed unnecessary boxes and generic-looking readouts, then focused the layout on the road, the cars, and showing which points were still at risk. The cabinet now has an attract driver, a five-light start sequence, and a compact racing HUD.
- **Make collisions match what players see.** Pickups and hazards once registered near the rear of the vehicle. I moved projection and vehicle bounds into `src/highwayGeometry.ts`, then used that shared geometry for drawing and swept collision checks. The GT car and the superbike keep different hitbox widths and handling trade-offs.
- **Make the road easier to read.** A friend said hazards seemed to appear too late and lane changes felt abrupt. I adjusted the road perspective to show more of the approach, balanced the road taper, made distant hazards easier to see, and changed lane movement so it accelerates and settles instead of snapping. The car now steers into turns, and the bike leans with its movement.
- **Keep the booth usable offline.** The fonts, logos, and music are bundled locally. Road sounds are synthesized with Web Audio. The `?board=1` monitor reads the current heat from local storage and shows the driver, vehicle, stage, points at risk, saved points, and remaining time without requiring a server.
- **Make the pace build throughout the race.** After feedback that the pace needed to rise more noticeably, I kept the starting speed at `480` and tuned a continuous curve up to `1220` over 75 seconds: `480 + 740 × (elapsed / 75)^1.7`. The increase is gentler early and stronger later, while the stage markers at 25 and 50 seconds remain smooth.
- **Leave out features that distract from the race.** I considered a replay ghost and a head-to-head challenge, then removed them. They would add systems to explain and maintain without improving the main decision: when to save points.

## Check the less obvious booth problems

I also reviewed the game as if visitors were arriving one after another, not as if one person were testing it at a desk. That review led to separate daily-run storage so a seeded leaderboard cannot hide a new player's score, a fresh callsign for the next visitor, and a clear final-eight-second warning before points at risk are lost. The highway waves keep a safe lane, and adjacent waves avoid forcing a jump from the far-left lane to the far-right lane or back.

The monitor has a live heat view while someone is racing, then returns to the standings after the run. The same-browser storage design keeps the two screens in sync offline. I have checked the flow in a browser, but a real booth test with unfamiliar players is still needed to confirm that the controls and risk display are obvious from a distance.

## Test and review

I used the Node test suite to check collision timing, lane fairness, vehicle differences, audio routing, card sharing, leaderboard updates, and the kiosk handoff. I also checked the cabinet and monitor at desktop and mobile sizes with Chrome DevTools.

The project checks are:

- `npm test`
- `npm run typecheck`
- `npm run build`
