import { html, type SafeHtml } from '../http/html.ts';
import { errorBox, noticeBox } from '../http/page.ts';
import type { CheckInResult } from './check-in.ts';

/** The exact messages of R10. The page shows only the one of the last attempt. */
const MESSAGES: Record<CheckInResult, string> = {
  invalid: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  granted: 'Entrada liberada',
};

/** The door of one event: the code field and the answer to the last attempt. */
export function checkInSection(action: string, result: CheckInResult | undefined): SafeHtml {
  const message = result && MESSAGES[result];
  return html`<section>
  <h2>Check-in</h2>
  ${result === 'granted' ? noticeBox(message) : errorBox(message)}
  <form method="post" action="${action}">
    <label>Código do ingresso <input name="code" required autocomplete="off"></label>
    <button>Registrar entrada</button>
  </form>
</section>`;
}
