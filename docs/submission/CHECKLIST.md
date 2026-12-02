# Kiroween 2026 submission checklist (Evidence Ghost)

Official rules read Dec 1, 2026 at https://kiroween.devpost.com/rules. Deadline **Fri Dec 4, 2026, 2:00 PM Pacific**. No extensions.
Owner key: **F** = Franklyn, **C** = Claudia (Claude), **G** = Grace (Codex).

| Requirement (rules) | Status | Owner |
|---|---|---|
| Entrant eligible (individual, age of majority, not in an excluded country). AIZOYA, Inc. is not incorporated, so enter as an individual. | Confirm on the Devpost form | F |
| Project newly created after Oct 30, 2026 | Repo created Nov 26, 2026 | done |
| Built with Kiro (insufficient use = disqualification) | `/.kiro` specs, steering, hooks; README disclosure | done, keep claims exact |
| Public GitHub repo with all source, assets, setup instructions | Public; README has Run it | done |
| Open-source license visible in the repo's About section | Apache-2.0 detected by GitHub | done |
| `/.kiro` at repo root and not in `.gitignore` | Present; `.gitignore` does not list it | done |
| Working app URL | ghost.aizoya.com serves main `2f9064f` (sw.js build `68e742273ead`, checked signed out Dec 1, 17:20 UTC). Merging this branch adds the judges page and its two images to the offline precache, so the build id will change. Recheck after the merge. | F merges; C/G check signed out |
| Text description | `DEVPOST_DRAFT.md` | C drafted, F approves |
| Kiro usage write-up | `docs/KIRO_USE.md` and the draft's "How we built it" | C drafted, F approves |
| Demo video under 3 min, public on YouTube, running on intended device | Public on YouTube, 1:56: https://www.youtube.com/watch?v=6qv0A_3ac48 | Done (Dec 1) |
| Category chosen | Costume Contest | F confirms |
| Best Startup Project: founder confirmation, LinkedIn, startup website | aizoya.com; LinkedIn needed | F |
| Exact candidate SHA with clean-checkout `npm ci`, `npm test`, `npm run build` | PR #7 head `613bb0f`: tsc 0, vitest 1046/1046, build OK on Node 24 (evidence in PR #7). The final SHA is main after both merges; rerun there. Node 22 fails 3 tests (no `Promise.try`). | F merges; G reruns on final main |
| Judges page | Merged earlier as `public/judges/`; now part of the landing page below (`/judges/` redirects to `/#judges`) | done |
| Landing page | `site/index.html` on branch `claude/landing-page`: landing page at `/`, app moved to `/app/`, judges section in one marked block (`CONTEST:START`/`CONTEST:END`). After the merge and deploy, check signed out: `/`, `/app/`, `/app/sw.js` build id, `/judges/` redirect, and that an old install of the app at `/` drops its root worker. | F merges and deploys; C/G check signed out |
| Submission receipt (Devpost confirmation email) | Not yet | F |

## Optional, needs Franklyn's yes (public posts)
- Social Blitz: a public post starting with `#KiroweenHackathon26` about his favorite thing in Kiro, linked in the form.
- Bonus blog: a public blog post about Kiro that mentions the hackathon.
