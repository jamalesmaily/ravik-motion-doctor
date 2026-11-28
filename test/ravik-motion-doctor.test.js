"use strict";

const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const motionDoctor = require("../src/ravik-motion-doctor.js");

const root = path.resolve(__dirname, "..");
const fixture = (name) => JSON.parse(fs.readFileSync(path.join(root, "fixtures", name), "utf8"));

test("healthy fixture has no findings", () => {
  const report = motionDoctor.analyze(fixture("healthy-walk.json"));
  assert.equal(report.valid, true);
  assert.equal(report.summary.findings, 0);
});

test("foot sliding is reported only during explicit continuous contact", () => {
  const report = motionDoctor.analyze(fixture("foot-slide.json"));
  const slides = report.findings.filter((finding) => finding.code === "FOOT_SLIDE");
  assert.equal(slides.length, 3);
  assert.equal(slides.every((finding) => finding.subject === "leftFoot"), true);
  assert.equal(slides.every((finding) => finding.measured > finding.threshold), true);
});

test("joint discontinuities are reported", () => {
  const report = motionDoctor.analyze(fixture("joint-discontinuity.json"));
  assert.equal(report.findings.some((finding) => finding.code === "JOINT_DISCONTINUITY" && finding.subject === "spine"), true);
});

test("camera jerk is reported from four position samples", () => {
  const report = motionDoctor.analyze(fixture("camera-jerk.json"));
  assert.equal(report.findings.some((finding) => finding.code === "CAMERA_JERK"), true);
});

test("invalid samples return understandable validation errors", () => {
  const report = motionDoctor.analyze(fixture("invalid-sample.json"));
  assert.equal(report.valid, false);
  assert.equal(report.errors.some((error) => error.path === "$.fps"), true);
  assert.equal(report.errors.some((error) => error.path.includes("leftFoot")), true);
});

test("CLI prints a machine-readable report", () => {
  const output = execFileSync(process.execPath, ["bin/ravik-motion-doctor.js", "check", "fixtures/foot-slide.json", "--format", "json"], {
    cwd: root,
    encoding: "utf8"
  });
  const report = JSON.parse(output);
  assert.equal(report.valid, true);
  assert.equal(report.summary.footSlide, 3);
});

test("CLI returns an error status for an invalid sample", () => {
  const result = spawnSync(process.execPath, ["bin/ravik-motion-doctor.js", "check", "fixtures/invalid-sample.json"], {
    cwd: root,
    encoding: "utf8"
  });
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Input is invalid/);
});

test("the same library exposes a browser global without a bundler", () => {
  const browserContext = {};
  browserContext.globalThis = browserContext;
  const source = fs.readFileSync(path.join(root, "src", "ravik-motion-doctor.js"), "utf8");
  vm.runInNewContext(source, browserContext);
  const report = browserContext.RavikMotionDoctor.analyze(fixture("healthy-walk.json"));
  assert.equal(report.valid, true);
  assert.equal(report.summary.findings, 0);
});
