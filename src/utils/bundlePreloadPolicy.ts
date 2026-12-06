/**
 * Wave 19A T=0 Eager Bundle & ModulePreload Hygiene Policy.
 *
 * Strictly excludes heavy non-hero chunks (ProjectDocsDrawer, secondary Witschi
 * timegrapher/COSC/isochronism/provenance labs, certificate/checkout VietQR modals,
 * and on-demand 15,000G Magnet Lab / 10x Loupe overlays) from HTML modulepreload
 * so T=0 eager JS remains <= 4 chunks with 0 warnings.
 */
export const MAX_EAGER_T0_CHUNKS = 4;

export const NON_HERO_PRELOAD_EXCLUDES = [
  'project-docs',
  'workbench-',
  'modals-qr',
  'magnet-loupe-lab',
  'timegrapher',
  'certificate',
  'checkout',
] as const;

export function shouldPreloadDependency(dep: string): boolean {
  const normalized = dep.toLowerCase();
  return !NON_HERO_PRELOAD_EXCLUDES.some((token) => normalized.includes(token));
}

export function filterEagerModulePreloadDeps(deps: readonly string[]): string[] {
  return deps.filter((dep) => shouldPreloadDependency(dep));
}
