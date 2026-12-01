export interface RealDocVariant {
  id: string;
  group: string;
  from: number;
  jpegQuality?: number;
  make: (canvas: unknown, seed: number) => unknown;
}
export const VARIANTS: RealDocVariant[];
export function copyCanvas(src: unknown): unknown;
export function makeVariant(variant: RealDocVariant, render: unknown, seed: number): unknown;
export function makeRealDocImages(outDir: string, options?: { force?: boolean }): Promise<unknown[]>;
