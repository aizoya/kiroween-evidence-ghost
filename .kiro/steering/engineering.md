# Engineering steering

- TypeScript, small dependency set. Engine = pure functions, no I/O.
- Status is derived from validated evidence on every evaluation; no stored status flags. Free text never resolves a gap.
- Property-based tests (fast-check): determinism, order independence, idempotence, adding valid evidence never creates new gaps, removing evidence never removes gaps.
- Rule packs validated against a schema on save.
- Accessibility: keyboard use, contrast, reduced motion.
- Fixtures must be synthetic; block commits containing real-looking names with ID numbers.
