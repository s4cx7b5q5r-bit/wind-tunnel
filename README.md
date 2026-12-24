# F1 Wind Tunnel

A 3D wind tunnel with a pretend Formula 1 car. Change the wings and watch live simulated air react, then run timed laps on two circuits, in sun, rain or wind, to find the fastest setup. Or put a rubber duck in the tunnel and blow it away.

It is a plain web page with no build step. It needs a browser with WebGL 2.

## Testing

Add `?test` to the end of the address to show frame rate, detail level, graphics chip and any errors. Screenshot that if something goes wrong.

To run it on a computer, start a small web server in this folder (opening `index.html` directly won't work):

    python3 -m http.server 8000

Then open http://localhost:8000

## Files

- `index.html`, `style.css`: the page
- `app.js`: controls, numbers, the lap board and the main loop
- `sim.js`: the airflow solver, which runs on the graphics chip
- `smoke.js`: the smoke
- `scene.js`: the 3D car, tunnel and camera (uses three.js from jsDelivr)
- `daft.js`, `play.js`: the daft things, their noises and the picture-button mode for little ones
- `jobs.js`: the jobs and their star targets
- `film.js`: the camera look (motion blur, glow, film colours) and the photo skies
- `img/`: skies, trees, road, grass and gravel textures
- `geo.js`: the car's side-on shape, shared by the solver and the 3D car
- `circuits.js`: the two circuits, shared by the lap model and the 3D world
- `laps.js`: the lap model: grip, balance, drag, power and the speed at every point of a lap
- `track.js`: Get on track (scenery, driving, cameras, ghost car and sound)
- `calibration.js`, `start.js`: scaling figures and the airflow it opens with

The air is a flat slice down the middle of the car, so the trends are meaningful but the kilograms are scaled. The page explains the limits.

Lap times are kept in the browser on each device. Each simulation detail level keeps its own.

## Credits

- Sky and workshop photos: Poly Haven (CC0)
- Trees: made with ez-tree by Daniel Greenheck (MIT)
- 3D engine: three.js (MIT)
