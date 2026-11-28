/*
 * Ravik Motion Doctor
 * A tiny UMD module: require it in Node or load it directly in a browser.
 */
(function attachRavikMotionDoctor(globalScope, factory) {
  const api = factory();

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.RavikMotionDoctor = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function buildApi() {
  "use strict";

  const DEFAULT_THRESHOLDS = Object.freeze({
    footJoints: ["leftFoot", "rightFoot"],
    maxFootSlideSpeed: 0.05,
    maxJointSpeed: 7,
    maxCameraJerk: 50
  });

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function isVector3(value) {
    return Array.isArray(value) && value.length === 3 && value.every(isFiniteNumber);
  }

  function problem(path, message) {
    return { path, message };
  }

  function validateSample(sample) {
    const errors = [];
    if (!isObject(sample)) {
      return { valid: false, errors: [problem("$", "must be an object")] };
    }
    if (!isFiniteNumber(sample.fps) || sample.fps <= 0) {
      errors.push(problem("$.fps", "must be a positive number"));
    }
    if (!Array.isArray(sample.frames) || sample.frames.length === 0) {
      errors.push(problem("$.frames", "must be a non-empty array"));
      return { valid: false, errors };
    }

    let framesWithTime = 0;
    let lastTime = -Infinity;
    sample.frames.forEach((frame, frameIndex) => {
      const base = `$.frames[${frameIndex}]`;
      if (!isObject(frame)) {
        errors.push(problem(base, "must be an object"));
        return;
      }
      if (Object.hasOwn(frame, "time")) {
        framesWithTime += 1;
        if (!isFiniteNumber(frame.time) || frame.time < 0) {
          errors.push(problem(`${base}.time`, "must be a non-negative number"));
        } else if (frameIndex > 0 && frame.time <= lastTime) {
          errors.push(problem(`${base}.time`, "must be greater than the preceding frame time"));
        }
        lastTime = frame.time;
      }
      if (!isObject(frame.joints)) {
        errors.push(problem(`${base}.joints`, "must be an object mapping joint names to [x, y, z]"));
      } else {
        Object.entries(frame.joints).forEach(([jointName, position]) => {
          if (!isVector3(position)) {
            errors.push(problem(`${base}.joints.${jointName}`, "must be a three-number [x, y, z] vector"));
          }
        });
      }
      if (Object.hasOwn(frame, "contacts")) {
        const contacts = frame.contacts;
        const validContacts = Array.isArray(contacts)
          ? contacts.every((name) => typeof name === "string")
          : isObject(contacts) && Object.values(contacts).every((value) => typeof value === "boolean");
        if (!validContacts) {
          errors.push(problem(`${base}.contacts`, "must be a string array or an object of boolean joint contacts"));
        }
      }
      if (Object.hasOwn(frame, "camera")) {
        if (!isObject(frame.camera)) {
          errors.push(problem(`${base}.camera`, "must be an object"));
        } else {
          ["position", "target"].forEach((property) => {
            if (Object.hasOwn(frame.camera, property) && !isVector3(frame.camera[property])) {
              errors.push(problem(`${base}.camera.${property}`, "must be a three-number [x, y, z] vector"));
            }
          });
        }
      }
    });

    if (framesWithTime !== 0 && framesWithTime !== sample.frames.length) {
      errors.push(problem("$.frames", "must either give time for every frame or for no frames"));
    }
    return { valid: errors.length === 0, errors };
  }

  function subtract(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }

  function magnitude(vector) {
    return Math.hypot(vector[0], vector[1], vector[2]);
  }

  function divide(vector, scalar) {
    return [vector[0] / scalar, vector[1] / scalar, vector[2] / scalar];
  }

  function timeAt(sample, index) {
    return Object.hasOwn(sample.frames[index], "time")
      ? sample.frames[index].time
      : index / sample.fps;
  }

  function deltaTime(sample, olderIndex, newerIndex) {
    return timeAt(sample, newerIndex) - timeAt(sample, olderIndex);
  }

  function isContact(frame, jointName) {
    if (!Object.hasOwn(frame, "contacts")) return false;
    return Array.isArray(frame.contacts)
      ? frame.contacts.includes(jointName)
      : frame.contacts[jointName] === true;
  }

  function makeFinding(code, frame, time, subject, measured, threshold, message) {
    return {
      code,
      severity: "warning",
      frame,
      time,
      subject,
      measured,
      threshold,
      message
    };
  }

  function normalizeThresholds(options) {
    const optionsObject = isObject(options) ? options : {};
    const thresholds = {
      ...DEFAULT_THRESHOLDS,
      ...optionsObject
    };
    thresholds.footJoints = Array.isArray(thresholds.footJoints)
      ? thresholds.footJoints.filter((name) => typeof name === "string")
      : DEFAULT_THRESHOLDS.footJoints;
    ["maxFootSlideSpeed", "maxJointSpeed", "maxCameraJerk"].forEach((name) => {
      if (!isFiniteNumber(thresholds[name]) || thresholds[name] < 0) {
        thresholds[name] = DEFAULT_THRESHOLDS[name];
      }
    });
    return thresholds;
  }

  function analyze(sample, options) {
    const validation = validateSample(sample);
    if (!validation.valid) {
      return {
        valid: false,
        errors: validation.errors,
        findings: [],
        summary: { frames: 0, durationSeconds: 0, findings: 0 }
      };
    }

    const thresholds = normalizeThresholds(options);
    const findings = [];
    const { frames } = sample;

    for (let index = 1; index < frames.length; index += 1) {
      const previous = frames[index - 1];
      const current = frames[index];
      const dt = deltaTime(sample, index - 1, index);
      const time = timeAt(sample, index);

      thresholds.footJoints.forEach((jointName) => {
        const previousPosition = previous.joints[jointName];
        const currentPosition = current.joints[jointName];
        if (isContact(previous, jointName) && isContact(current, jointName) && previousPosition && currentPosition) {
          const speed = magnitude(subtract(currentPosition, previousPosition)) / dt;
          if (speed > thresholds.maxFootSlideSpeed) {
            findings.push(makeFinding(
              "FOOT_SLIDE",
              index,
              time,
              jointName,
              speed,
              thresholds.maxFootSlideSpeed,
              `${jointName} moved while explicitly marked as planted.`
            ));
          }
        }
      });

      Object.keys(current.joints).forEach((jointName) => {
        const previousPosition = previous.joints[jointName];
        const currentPosition = current.joints[jointName];
        if (previousPosition && currentPosition) {
          const speed = magnitude(subtract(currentPosition, previousPosition)) / dt;
          if (speed > thresholds.maxJointSpeed) {
            findings.push(makeFinding(
              "JOINT_DISCONTINUITY",
              index,
              time,
              jointName,
              speed,
              thresholds.maxJointSpeed,
              `${jointName} changed position too quickly between samples.`
            ));
          }
        }
      });
    }

    for (let index = 3; index < frames.length; index += 1) {
      const window = frames.slice(index - 3, index + 1);
      if (!window.every((frame) => frame.camera && isVector3(frame.camera.position))) continue;
      const dt1 = deltaTime(sample, index - 3, index - 2);
      const dt2 = deltaTime(sample, index - 2, index - 1);
      const dt3 = deltaTime(sample, index - 1, index);
      const velocity1 = divide(subtract(window[1].camera.position, window[0].camera.position), dt1);
      const velocity2 = divide(subtract(window[2].camera.position, window[1].camera.position), dt2);
      const velocity3 = divide(subtract(window[3].camera.position, window[2].camera.position), dt3);
      const acceleration1 = divide(subtract(velocity2, velocity1), (dt1 + dt2) / 2);
      const acceleration2 = divide(subtract(velocity3, velocity2), (dt2 + dt3) / 2);
      const jerk = magnitude(divide(subtract(acceleration2, acceleration1), (dt2 + dt3) / 2));
      if (jerk > thresholds.maxCameraJerk) {
        findings.push(makeFinding(
          "CAMERA_JERK",
          index,
          timeAt(sample, index),
          "camera.position",
          jerk,
          thresholds.maxCameraJerk,
          "Camera translation has a sharp change in acceleration."
        ));
      }
    }

    findings.sort((left, right) => left.frame - right.frame || left.code.localeCompare(right.code));
    const durationSeconds = timeAt(sample, frames.length - 1) - timeAt(sample, 0);
    return {
      valid: true,
      errors: [],
      findings,
      thresholds,
      summary: {
        frames: frames.length,
        durationSeconds,
        findings: findings.length,
        footSlide: findings.filter((finding) => finding.code === "FOOT_SLIDE").length,
        jointDiscontinuities: findings.filter((finding) => finding.code === "JOINT_DISCONTINUITY").length,
        cameraJerks: findings.filter((finding) => finding.code === "CAMERA_JERK").length
      }
    };
  }

  function formatNumber(value) {
    return Number(value.toFixed(3)).toString();
  }

  function formatReport(report) {
    if (!report.valid) {
      return ["Input is invalid:", ...report.errors.map((error) => `- ${error.path}: ${error.message}`)].join("\n");
    }
    const lines = [
      "Ravik Motion Doctor",
      `Frames: ${report.summary.frames} | Duration: ${formatNumber(report.summary.durationSeconds)}s | Findings: ${report.summary.findings}`
    ];
    if (report.findings.length === 0) {
      lines.push("No checked motion defects found.");
      return lines.join("\n");
    }
    report.findings.forEach((finding) => {
      lines.push(`[${finding.code}] frame ${finding.frame} (${formatNumber(finding.time)}s) · ${finding.subject} · ${formatNumber(finding.measured)} > ${formatNumber(finding.threshold)} — ${finding.message}`);
    });
    return lines.join("\n");
  }

  return Object.freeze({
    DEFAULT_THRESHOLDS,
    analyze,
    formatReport,
    validateSample
  });
});
