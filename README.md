# FLOWREV by FC

An open-world driving game built with JavaScript and Three.js. Explore a connected world, drive through distinct regions, take on timed challenges, and tune graphics settings for desktop or mobile.

## Features

- **Free roam** across a road network with circuits, mountain passes, forest roads, city streets, coastal routes, desert roads, and industrial areas.
- **Driving physics** with acceleration, braking, automatic shifting, tyre grip, suspension, surface-dependent handling, handbrake drifting, nitro, and collision response.
- **Vehicles** including the primary sports car and a BMW M3 E46 GTR garage vehicle. Vehicle models and handling are managed separately.
- **Walking and vehicle entry** to move around on foot and enter or exit parked cars.
- **Driving events** including speed runs, time attacks, drift challenges, speed traps, speed zones, and rival duels.
- **Skill chains** for speed, drifting, airtime, and near misses. Banked points contribute to a locally saved level.
- **Ambient traffic** with road-following vehicles and distance-based vehicle detail.
- **Weather and lighting** with selectable climate presets, wet surfaces, day and night lighting, headlights, haze, and reflections.
- **Driving HUD** with speed, gear, RPM, distance, nitro, location, and a minimap. Clear controls keep the world visible behind the HUD.
- **World map** with interactive navigation, destination selection, zoom, and drag or pinch gestures.
- **Camera modes** with adjustable camera shake and a rear view.
- **Audio** with synthesized engine and environmental sound and a mute option.
- **Mobile controls** with touch driving and walking layouts, adjustable button positions and sizes, and fullscreen support.
- **Graphics settings** with automatic quality adjustment, manual presets, render scale, scenery distance, shadows, reflections, anti-aliasing, glow, haze, motion blur, wind, grass, and an FPS counter.

## Run locally

Open a terminal in the repository root. Serve the **Vale** directory through a local HTTP server so the browser can load JavaScript modules and assets.

With Python installed

~~~powershell
cd FLOWREV
py -m http.server 8000
~~~

If your Python installation uses the `python` command, use `python -m http.server 8000` instead. Open [http://localhost:8000](http://localhost:8000) in a WebGL-capable browser, then select **Free Roam**. The game requires a modern browser with JavaScript modules and WebGL support. The included assets and libraries are served locally.

## Controls

| Input | Action |
| --- | --- |
| W / Up arrow | Accelerate or move forward |
| S / Down arrow | Brake or reverse, or move backward on foot |
| A / D or Left / Right arrows | Steer or move sideways |
| Space | Handbrake / drift |
| Shift | Nitro or faster walking |
| C | Cycle camera |
| B | Rear view |
| F | Enter or exit a vehicle |
| E | Start or stop the engine when applicable |
| Q / E on foot | Turn the walking view |
| G | Start a nearby driving event |
| R | Reset the car to the nearest road |
| L | Toggle headlights |
| H | Toggle HUD |
| V | Toggle sound |
| M / P / Escape | Open or close the pause and map menu |

On touch devices, use the on-screen controls. Open **Graphics → Touch control layout** to reposition and resize controls for each orientation and movement mode.

## Technology

| Component | Implementation |
| --- | --- |
| Rendering | Three.js, WebGL, perspective cameras, physically based materials, shadows, post-processing |
| Physics | Rapier 3D with a fixed-step driving simulation, tyre and suspension models, terrain contact queries |
| World | Procedural terrain, spline-based road graph, spatial queries, biome and scenery placement |
| Performance | Instancing, level of detail, adaptive resolution and detail budgets, frame monitoring |
| Audio | Browser audio synthesis and engine models |
| Interface | HTML, CSS, SVG icons, JavaScript, responsive touch layouts |
| Persistence | Browser local storage for selected settings, touch layouts, and skill progression |
| Distribution | Local JavaScript modules, bundled libraries, web app manifest and icons |

## Project structure

The game lives in `FLOWREV/`.

~~~text
Vale/
  index.html                 Game entry point and interface
  app.js                     Game loop, settings and input coordination
  world.js                   Road graph, terrain and world queries
  ground.js                  Terrain rendering and textures
  biomes.js                  Regional scenery
  forest.js                  Vegetation and forest detail
  valley.js                  Buildings and valley scenery
  climate.js                 Weather, lighting and film effects
  alderwick-drive.js         Driving simulation adapter
  alderwick-physics/          Rapier, tyres and suspension
  drive.js                   Additional vehicle dynamics
  porsche.js, bmw-m3.js       Vehicle models
  traffic.js                 Traffic systems
  ambient-traffic.js         Ambient traffic updates
  vehicle-lod.js             Vehicle detail reduction
  driving-events.js          Event logic and rival driving
  event-routes.js            Event routes and objectives
  skills.js                  Skill chains and progression
  map.js, navfx.js            Map and navigation display
  audio.js                   Engine and environmental audio
  effects.js, boost.js        Driving effects and nitro
  mobile-controls.js         Touch controls and layout editor
  style.css, race-ui.css      Base and session interface styles
  theme.css, world-ui.css     Theme and world interface styles
  clean-ui.css               Transparent HUD and neutral styling
  assets/                    Models, textures, fonts and menu art
  vendor/                    Bundled Three.js files
  tests/                     Automated world and traffic checks
  scripts/                   Project utilities
~~~

## Testing

Use Node.js 22.15 or newer. From the repository root

~~~powershell
cd Vale
node tests/world-visual.test.mjs
~~~

The checks cover terrain foundations, scenery instance transforms, road reservations, vehicle detail reduction, and ambient traffic. For device testing, enable the FPS counter and drive through the city, village, forest, and mountain routes. Check sustained performance and transitions between regions.

## Assets and credits

See [CREDITS.txt](Vale/CREDITS.txt) for project attribution. Bundled Three.js licensing is in [vendor/LICENSE](Vale/vendor/LICENSE), the physics license is in [alderwick-physics/Apache-2.0.txt](Vale/alderwick-physics/Apache-2.0.txt), and font licensing is in [assets/fonts/OFL.txt](Vale/assets/fonts/OFL.txt).

See [Mobile performance notes](Vale/MOBILE-PERFORMANCE.md) for device validation guidance.
