/**
 * A copy of the FEMA pack as it was before Task 05 and Task 06: every rule required, and
 * `fema-02` (ownership) listing `proof_of_occupancy` under `contradicts`.
 *
 * Older report and appeal tests check how requirements are listed, ordered and counted (seven
 * requirements) and how a conflict between two documents is shown. They use this copy so those
 * assertions stay exactly as written. The conflict link is kept here on purpose, to keep testing
 * how conflicts are reported. The shipped pack no longer has it (a normal file has both
 * documents); that is tested in necessity.test.ts. The shipped necessity values are tested there too.
 */
export function allRequired<T extends { rules: Array<Record<string, unknown>> }>(raw: T): T {
  return {
    ...raw,
    rules: raw.rules.map(rule => {
      const { necessity: _n, appliesWhen: _a, ...rest } = rule;
      return rest.id === 'fema-02' ? { ...rest, contradicts: ['proof_of_occupancy'] } : rest;
    }),
  };
}
