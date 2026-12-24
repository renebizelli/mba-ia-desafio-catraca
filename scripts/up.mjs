import { compose, project, webPort } from './compose.mjs';

const status = compose(project, ['up', '--build', '--detach', '--wait', '--remove-orphans']);
if (status === 0) {
  console.log(`\nCatraca no ar em http://localhost:${webPort}`);
} else {
  compose(project, ['logs', '--tail', '40']);
}
process.exit(status);
