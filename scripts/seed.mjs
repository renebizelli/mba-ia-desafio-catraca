import { compose, project } from './compose.mjs';

process.exit(compose(project, ['exec', '-T', 'app', 'node', 'src/seed.ts']));
