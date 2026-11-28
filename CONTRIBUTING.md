# Contributing to Ravik Motion Doctor

Thanks for helping improve a small, transparent motion-QA tool.

## Before opening a pull request

1. Create a focused issue or describe the behavior you want to improve.
2. Keep changes dependency-free unless a maintainer agrees that a dependency is necessary.
3. Use Node.js 18 or newer and run `npm test`.
4. Add or update a JSON fixture in `fixtures/` and a test in `test/` for every detector change or bug fix.
5. Update the README or schema if the public input/output contract changes.

## Design principles

- Prefer explicit source data over hidden guesses. Foot contact is supplied by the caller; it is not inferred.
- Return structured reports and clear validation errors.
- Keep thresholds configurable and document units.
- Do not add telemetry, analytics, private media, or copyrighted test assets.
- Preserve the browser-compatible, dependency-free library entry point.

## Pull request checklist

- [ ] `npm test` passes.
- [ ] New behavior has a small fixture and automated coverage.
- [ ] Generated files and private animation assets are not included.
- [ ] Documentation reflects user-visible behavior.

By contributing, you agree that your contribution is licensed under the repository's [MIT License](LICENSE).
