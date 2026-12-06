/**
 * Extracts the TYPES playbooks from the design canvas into src/features/playbooks/data.ts.
 *
 * Usage (from mobile/):
 *   node scripts/extract-playbooks.js ../design/canvas/Main.dc.html src/features/playbooks/data.ts
 *   npx prettier --write src/features/playbooks/data.ts
 *
 * A unit test calls extractPlaybooks() on the canvas and compares it with data.ts, so the app data
 * cannot drift from the design.
 */
const fs = require('fs');

function extractPlaybooks(html) {
  const start = html.indexOf('const TYPES = {');
  const end = html.indexOf('const ROLE = {', start);
  if (start < 0 || end < 0) throw new Error('TYPES block not found in the canvas');
  const literal = html
    .slice(start + 'const TYPES = '.length, end)
    .trim()
    .replace(/;$/, '');
  // The canvas is our own design source; the block is a plain object literal.
  const TYPES = new Function(`return (${literal})`)();
  const playbooks = {};
  for (const [type, v] of Object.entries(TYPES)) {
    playbooks[type] = {
      type,
      label: v.label,
      color: v.color,
      tagline: v.tagline,
      equipmentPasses: !!v.eq,
      equipmentPurposes: v.ep,
      purposes: v.purposes,
      rules: v.rules.map(([label, value]) => ({ label, value })),
      scenarios: v.scen.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.sub,
        equipmentPass: !!s.eq,
        fields: s.f.map(([label, placeholder]) => ({ label, placeholder })),
        checklist: s.c,
      })),
    };
  }
  return playbooks;
}

module.exports = { extractPlaybooks };

if (require.main === module) {
  const [src, out] = process.argv.slice(2);
  const playbooks = extractPlaybooks(fs.readFileSync(src, 'utf8'));
  const header = `/**
 * Playbook data for the eight organization types.
 * GENERATED from TYPES in design/canvas/Main.dc.html (do not edit by hand; edit the canvas and re-run
 * the extraction, or move to server-provided playbooks in Phase 2). PRD section 6.
 */
import type { Playbook, OrgType } from './types';

export const PLAYBOOKS: Readonly<Record<OrgType, Playbook>> = `;
  fs.writeFileSync(out, header + JSON.stringify(playbooks, null, 2) + ';\n');
  console.log(
    Object.keys(playbooks)
      .map((k) => `${k}:${playbooks[k].scenarios.length}`)
      .join(' '),
  );
}
