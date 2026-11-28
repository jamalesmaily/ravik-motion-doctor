# Ravik Motion Doctor

**Dependency-free QA for frame-sampled 3D animation.** It reviews plain JSON animation samples and flags three common problems:

- foot movement while a foot is explicitly marked as planted;
- implausibly large joint-position jumps between samples; and
- sharp changes in camera translation acceleration (camera jerk).

It is deliberately small: one JavaScript library, a Node.js command-line tool, JSON fixtures, and a browser demo. It has no runtime dependencies, no telemetry, and no bundled assets.

> This is a diagnostics aid, not a motion-quality verdict. See [Limitations](#limitations) before using it in a production pipeline.

## Install and run

Requires Node.js 18 or later. Clone the repository, then run the built-in fixtures:

```bash
node bin/ravik-motion-doctor.js check fixtures/healthy-walk.json
node bin/ravik-motion-doctor.js check fixtures/foot-slide.json
npm test
```

After publishing to npm, the `ravik-motion-doctor` executable can be used normally. Until then, run the included `bin/ravik-motion-doctor.js` file as shown above.

### Command-line usage

```text
ravik-motion-doctor check <animation.json> [options]

--format <text|json>              Output format (default: text)
--max-foot-slide-speed <number>   World units per second (default: 0.05)
--max-joint-speed <number>        World units per second (default: 7)
--max-camera-jerk <number>        World units per second cubed (default: 50)
```

For build tooling, request machine-readable output:

```bash
node bin/ravik-motion-doctor.js check my-animation.json --format json
```

The command exits with `0` for a valid input, even if it reports motion findings; those are QA warnings to review. It exits `1` for invalid animation data and `2` for command-line or file-reading errors.

## Input format

The formal schema is at [`schema/animation.schema.json`](schema/animation.schema.json). Each frame needs a dictionary of named joint positions; a position is `[x, y, z]`. Use one consistent world-unit system throughout a file.

```json
{
  "version": "1.0",
  "fps": 30,
  "frames": [
    {
      "joints": {
        "leftFoot": [0.0, 0.0, 0.0],
        "rightFoot": [0.4, 0.0, 0.0],
        "hips": [0.1, 1.0, 0.0]
      },
      "contacts": { "leftFoot": true, "rightFoot": false },
      "camera": {
        "position": [0.0, 1.8, 4.0],
        "target": [0.1, 1.0, 0.0]
      }
    }
  ]
}
```

`contacts` is optional and may be either an object (`{"leftFoot": true}`) or a string list (`["leftFoot"]`). A foot-slide check happens **only** when the same named foot is explicitly marked as in contact in two consecutive frames. This avoids silently guessing a plant from height or velocity.

`time` may be supplied as a non-negative time in seconds on every frame. Times must increase. If it is omitted from every frame, the analyzer derives timing from `fps`.

## Detectors

| Finding code | What is measured | Default threshold |
| --- | --- | --- |
| `FOOT_SLIDE` | Speed of a named foot during explicit continuous contact | `0.05` world units/second |
| `JOINT_DISCONTINUITY` | Speed of any joint present in two adjacent frames | `7` world units/second |
| `CAMERA_JERK` | Change in translational acceleration across four camera positions | `50` world units/second³ |

Tune thresholds for your scene scale, sample rate, and animation style. The included values are conservative examples, not universal defaults for all rigs.

## Library API

```js
const { analyze, formatReport } = require("ravik-motion-doctor");

const report = analyze(animationData, {
  footJoints: ["leftFoot", "rightFoot"],
  maxFootSlideSpeed: 0.05,
  maxJointSpeed: 7,
  maxCameraJerk: 50
});

console.log(formatReport(report));
```

`analyze()` returns `{ valid, errors, findings, thresholds, summary }`. Invalid data is returned as structured `errors`, not thrown. A valid report contains findings with the frame number, time, subject, measured value, threshold, and a human-readable message.

## Browser demo

Open [`demo/index.html`](demo/index.html) in a modern browser. It loads the same dependency-free analyzer from `src/`, starts with an editable sample, and shows the report locally. No web server, network connection, upload, or data collection is required.

## Development

```bash
npm test
node bin/ravik-motion-doctor.js check fixtures/camera-jerk.json
node bin/ravik-motion-doctor.js check fixtures/foot-slide.json --format json
```

Continuous integration tests Node.js 18, 20, and 22 on pushes and pull requests.

## Limitations

- This tool sees only sampled joint positions and optional camera positions. It does not inspect meshes, inverse kinematics, collision geometry, ground height, bone rotations, occlusion, or physics.
- Contact must come from the animation exporter or author. The tool does not infer a planted foot, which can otherwise create misleading false positives.
- Camera analysis covers translation only. Camera target, rotation, field of view, cuts, and intentional handheld motion require separate rules.
- Thresholds depend on world scale, frame rate, and style. A finding is a prompt for human review, not evidence that an animation is objectively wrong.
- Three.js and Remotion are not runtime dependencies. Export their sampled values into this documented JSON shape before checking them.

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md), add a focused fixture and test when changing detector behavior, and keep the package dependency-free unless there is a strong, documented reason otherwise.

## License

[MIT](LICENSE) © Ravik Motion Doctor contributors.
