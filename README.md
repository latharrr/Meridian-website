# Meridian: from the launch pad to the edge of the Solar System

A scroll-driven WebGL flight. A rocket launches at dawn, stages, reaches orbit, releases a spacecraft, and the spacecraft visits the Moon, Mars, Jupiter, Saturn, Uranus and Neptune before looking back at Earth from 40 AU. Planets are placed where they are on the day you open the page.

## Run

```bash
npm install
npm run build     # bundles src/ into dist/index.html
npm run serve     # http://localhost:8080 (textures need http, not file://)
```

`dist/` is a static site: deploy the folder as is (Vercel, Netlify, GitHub Pages).

## How it works

- **Three.js r170**, bundled with esbuild into one inline script (`build.mjs`).
- **Floating origin:** world positions are kept in JS doubles (km) and every object is placed relative to the camera each frame, so a 20 m spacecraft stays steady 4.5 billion km from the Sun. Logarithmic depth buffer, near 0.4 m, far 10^11 km.
- **Scroll timeline:** each section maps a scroll range to a mission parameter `m` (0 to 19). A critically damped spring smooths `m`; everything (camera, staging, smoke, telemetry, copy) is a pure function of `m`, so scrolling backwards replays exactly.
- **Rendering pipeline** (`src/post.js`): HDR scene with MSAA and a depth texture, a full-screen single-scattering atmosphere (Rayleigh, Mie, ozone, Earth shadow) reconstructed from log depth, a depth-occluded lens flare, bloom, then ACES tone mapping, vignette and grain.
- **Dynamic resolution:** the render scale drops or rises with frame time to hold the frame rate.
- **Earth:** real day, night, cloud, normal and ocean maps aligned so the pad sits at 28.5° N 80.6° W; cloud shadows; a high-resolution procedural ground patch around the pad that blends into the globe.
- **Launch:** procedural rocket, tower and pad; shader exhaust plumes that widen with altitude; about 10,000 deterministic smoke particles; stage, fairing and spacecraft separation.
- **Planets:** textured shaders with lighting, limb darkening, haze, oblateness, Saturn ring shadows on the planet and planet shadow on the rings, drifting cloud bands on the giants. Procedural fallbacks if a map fails to load.
- **Ephemeris:** mean orbital elements (J2000) give today's heliocentric longitudes.

## Files

- `src/main.js` chapters, timeline, camera, telemetry, overview map, loop
- `src/mission.js` ephemeris, launch profile, stations, transit paths
- `src/earth.js` globe, clouds, ground patch, launch complex
- `src/rocket.js` rocket, spacecraft, plumes, procedural textures
- `src/planets.js` Moon, Mars, gas and ice giants, rings
- `src/sky.js` stars, Milky Way, Sun, planet dots, speed streaks
- `src/smoke.js` exhaust and steam particles
- `src/post.js` atmosphere, flare, bloom, final grade
- `src/audio.js` procedural sound

## Credits

- Planet, Moon, Earth day, night and cloud maps and the Milky Way panorama: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0.
- Earth normal and ocean maps: [three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/textures/planets).
- The rocket, spacecraft, mission timeline, speeds and mission times are invented and modelled, not flight data.
