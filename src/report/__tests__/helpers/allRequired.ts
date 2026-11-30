/**
 * The FEMA pack as it was before rules could be "recommended" or "conditional": every rule
 * required. Older report and appeal tests check how requirements are listed, ordered and
 * counted, and they say so about seven requirements. They use this copy so those assertions stay
 * exactly as written. The real pack's necessity values are tested in necessity.test.ts.
 */
export function allRequired<T extends { rules: Array<Record<string, unknown>> }>(raw: T): T {
  return {
    ...raw,
    rules: raw.rules.map(rule => {
      const { necessity: _n, appliesWhen: _a, ...rest } = rule;
      return rest;
    }),
  };
}
