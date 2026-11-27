# Product steering: Evidence Ghost

Evidence Ghost is a local-first, deterministic evidence-readiness checker.
- Input: a claim file, either a structured file or real public documents (PDF, text, photos) added on the device. Local intake reads each document and assigns an evidence type and date by plain deterministic rules; the user can correct any assignment.
- Output: gaps (missing), stale items, contradictions, and what would make the file ready.
- Never states eligibility or approval. Never gives legal advice. Never stores data server-side.
- All rules live in editable rule packs (JSON or YAML), labelled "not official" and tied to a cited public source line (see docs/rulepack-sources).
- Demo and fixtures use real PUBLIC documents and real public rule sources, each cited with its URL. Never commit documents containing private individuals' personal data. Users' own documents stay on their device.
- Languages: Ukrainian and English; strings live in separate files.
- Tone: dignified. Visual metaphor: ghost layer (faint outlines for what is missing). No jokes about victims; small playful touches only in micro-interactions.
- No official logos and no claims of affiliation with any registry or institution.

- Lead rule pack: FEMA Individual Assistance document requirements (docs/rulepack-sources/fema-individual-assistance.md). Second pack: Register of Damage for Ukraine category A3.1 (docs/rulepack-sources/rd4u-a3-1.md), which proves reuse and carries the Ukraine story. The RD4U pack must state that the Register mandates no specific document types.
