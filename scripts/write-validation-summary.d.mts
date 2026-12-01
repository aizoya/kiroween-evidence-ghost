export function summarize(rows: unknown[]): {
  source: string;
  method: string;
  images: number;
  pages: number;
  fieldsScored: number;
  fieldsRight: number;
  wrongUnflagged: number;
};
