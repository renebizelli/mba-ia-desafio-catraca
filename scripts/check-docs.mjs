import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './compose.mjs';

const read = (path) => readFileSync(join(root, path), 'utf8');
const unique = (values) => [...new Set(values)];

/** Checks the traceability PRD -> contracts -> reports. Returns the list of problems. */
export function checkDocs() {
  const problems = [];
  const prd = read('docs/PRD.md');
  const state = JSON.parse(read('docs/state.json'));

  const criteria = prd.split('\n').filter((line) => /^- \*\*F\d\d-C\d+\*\*|^\| X\d\d \|/.test(line));
  for (let n = 1; n <= 13; n += 1) {
    const rule = `R${String(n).padStart(2, '0')}`;
    if (!criteria.some((line) => line.includes(rule))) problems.push(`${rule} não é citada em nenhum critério do PRD`);
  }

  for (const [, from, to] of prd.matchAll(/^ {2}(F\d\d) --> (F\d\d)$/gm)) {
    if (!criteria.some((line) => line.includes(`| ${from} → ${to} |`))) {
      problems.push(`a dependência ${from} → ${to} não tem critério cross-feature`);
    }
  }

  const contracts = new Map();
  for (const feature of state.features) {
    for (const file of ['spec.md', 'plan.md', 'contract.md']) {
      if (!existsSync(join(root, feature.path, file))) problems.push(`falta ${feature.path}/${file}`);
    }
    const [items, mapping = ''] = read(`${feature.path}/contract.md`).split('## Mapeamento');
    const known = new Set([...items.matchAll(/^\| (K\d+) \|/gm)].map((match) => match[1]));
    const mapped = new Map();
    for (const [, criterion, list] of mapping.matchAll(/^\| (F\d\d-C\d+|X\d\d) \| (.+) \|$/gm)) {
      const targets = list.split(',').map((item) => item.trim());
      for (const item of targets) {
        if (!known.has(item)) problems.push(`${feature.id}: ${criterion} aponta para ${item}, que não existe`);
      }
      mapped.set(criterion, targets);
    }
    contracts.set(feature.id, mapped);

    const { status, latestReport } = feature;
    if (status === 'done' && !latestReport) problems.push(`${feature.id} está concluída sem relatório`);
    if (latestReport && !existsSync(join(root, latestReport))) problems.push(`não existe ${latestReport}`);
  }

  for (const id of unique([...prd.matchAll(/\*\*(F\d\d-C\d+)\*\*/g)].map((match) => match[1]))) {
    if (!contracts.get(id.slice(0, 3))?.has(id)) problems.push(`${id} não está no contrato da feature`);
  }
  for (const line of criteria.filter((text) => text.startsWith('| X'))) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (!contracts.get(cells[4])?.has(cells[1])) problems.push(`${cells[1]} não está no contrato de ${cells[4]}`);
  }
  return problems;
}
