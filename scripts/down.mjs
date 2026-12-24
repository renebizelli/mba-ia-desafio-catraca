import { compose, project } from './compose.mjs';

const extra = process.argv.includes('--volumes') ? ['--volumes'] : [];
process.exit(compose(project, ['down', '--remove-orphans', ...extra]));
