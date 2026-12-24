import { formatMoney } from '../events/money.ts';
import { html, type SafeHtml } from '../http/html.ts';
import type { Dashboard } from './dashboard.ts';

export function dashboardSection(dashboard: Dashboard): SafeHtml {
  return html`<section>
  <h2>Painel</h2>
  <dl>
    <dt>Confirmados</dt><dd>${dashboard.confirmed}</dd>
    <dt>Pendentes</dt><dd>${dashboard.pending}</dd>
    <dt>Check-ins</dt><dd>${dashboard.checkIns}</dd>
    <dt>Vagas disponíveis</dt><dd>${dashboard.availableSeats}</dd>
    <dt>Receita</dt><dd>${formatMoney(dashboard.revenueCents)}</dd>
    <dt>Estornados</dt><dd>${dashboard.refunded}</dd>
  </dl>
</section>`;
}
