import { checkDocs } from './check-docs.mjs';
import { compose, project } from './compose.mjs';

const problems = checkDocs();
if (problems.length > 0) {
  console.error(`Documentação reprovada:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log('Documentação aprovada.');

const gates = `${project}-gates`;
const file = ['-f', 'docker-compose.gates.yml'];
const status = compose(gates, [...file, 'run', '--build', '--rm', 'gates']);
compose(gates, [...file, 'down', '--volumes', '--remove-orphans']);

console.log(status === 0 ? '\nGates aprovados.' : '\nGates reprovados.');
process.exit(status);
