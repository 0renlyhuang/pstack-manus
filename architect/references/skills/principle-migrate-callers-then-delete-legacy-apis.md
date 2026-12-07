# Consolidated upstream files: principle-migrate-callers-then-delete-legacy-apis

Original paths below are labels, not paths in this package.


---

## Original file: skills/principle-migrate-callers-then-delete-legacy-apis/SKILL.md

---
name: principle-migrate-callers-then-delete-legacy-apis
description: "Apply when introducing a new internal API while old callers still exist. Migrate callers and delete the old API in the same wave instead of preserving compatibility layers."
disable-model-invocation: true
---

# Migrate Callers Then Delete Legacy APIs

- Update tests to assert the new contract, and delete tests that only protect pre-refactor implementation details

**When this applies:**
- No external users depend on backward compatibility
- The project can absorb coordinated breaking changes
- The new API is part of a simplification or refactor initiative
