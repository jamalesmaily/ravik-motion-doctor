#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const motionDoctor = require("../src/ravik-motion-doctor.js");

const USAGE = `Ravik Motion Doctor — sampled 3D animation QA

Usage:
  ravik-motion-doctor check <animation.json> [options]

Options:
  --format <text|json>              Output format (default: text)
  --max-foot-slide-speed <number>   World units per second (default: 0.05)
  --max-joint-speed <number>        World units per second (default: 7)
  --max-camera-jerk <number>        World units per second cubed (default: 50)
  --help                            Show this help
`;

function parseArguments(argv) {
  const args = argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) return { help: true };
  if (args[0] !== "check" || !args[1]) return { error: "Expected: check <animation.json>" };

  const result = { file: args[1], format: "text", thresholds: {} };
  const optionMap = {
    "--max-foot-slide-speed": "maxFootSlideSpeed",
    "--max-joint-speed": "maxJointSpeed",
    "--max-camera-jerk": "maxCameraJerk"
  };
  for (let index = 2; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--format") {
      result.format = args[index + 1];
      index += 1;
    } else if (Object.hasOwn(optionMap, argument)) {
      const value = Number(args[index + 1]);
      if (!Number.isFinite(value) || value < 0) return { error: `${argument} must be a non-negative number` };
      result.thresholds[optionMap[argument]] = value;
      index += 1;
    } else {
      return { error: `Unknown option: ${argument}` };
    }
  }
  if (result.format !== "text" && result.format !== "json") return { error: "--format must be text or json" };
  return result;
}

function run(argv) {
  const parsed = parseArguments(argv);
  if (parsed.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (parsed.error) {
    process.stderr.write(`Error: ${parsed.error}\n\n${USAGE}`);
    return 2;
  }

  let sample;
  try {
    sample = JSON.parse(fs.readFileSync(path.resolve(parsed.file), "utf8"));
  } catch (error) {
    process.stderr.write(`Error: cannot read valid JSON from ${parsed.file}: ${error.message}\n`);
    return 2;
  }
  const report = motionDoctor.analyze(sample, parsed.thresholds);
  process.stdout.write(parsed.format === "json" ? `${JSON.stringify(report, null, 2)}\n` : `${motionDoctor.formatReport(report)}\n`);
  return report.valid ? 0 : 1;
}

if (require.main === module) process.exitCode = run(process.argv);

module.exports = { parseArguments, run };
