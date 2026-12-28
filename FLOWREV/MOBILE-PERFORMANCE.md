# Mobile performance

Auto mode starts with a conservative mobile profile and adjusts the render scale and detail budget using measured frame rate. The graphics panel also offers manual presets. Grass is enabled by default and can be switched off in settings.

The world uses instanced scenery and traffic, distance-based vegetation detail, shared facade textures and a limited number of night lights. Mobile grass tiles are generated incrementally. The mobile fast rendering path skips the full post-processing pass when the selected effects permit it.

## Device validation

On a 4 GB phone, enable the FPS counter in Graphics and drive through Neon City at night, the village, forest and mountain routes. Check frame pacing during fast travel and repeated region transitions. Test with the device warm as well as cold. Record memory use and sustained frame times using the device's profiling tools. Auto mode targets approximately 30 FPS on mobile.

Run the geometry and traffic checks with `node tests/world-visual.test.mjs` using Node.js 22.15 or newer.

## References

- [Android graphics optimization](https://developer.android.com/games/optimize/optimization-tips)
- [Android texture optimization](https://developer.android.com/games/optimize/textures)

Actual frame rate and memory use depend on the GPU, browser and device. Dynamic resolution and detail adjustments can affect image sharpness.
