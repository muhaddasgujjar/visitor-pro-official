import { topics } from '~/content/guides';
import { industries } from '~/content/industries';

/** Every page besides the home page. */
export const guides = [...topics, ...industries];

export function guideAt(path: string) {
  const guide = guides.find((g) => g.path === path);
  if (!guide) throw new Error(`No page at ${path}`);
  return guide;
}
