import { periodTotals } from './report.service';

// Conformité caisse (07/12/2026) : le total d'un rapport est le montant PAYÉ PAR LES CLIENTS.
// Les frais Stripe et le net sont donnés à côté, jamais à la place.
describe('totaux des rapports', () => {
  it('chiffre d’affaires, frais et net sont additionnés séparément, et brut − frais = net', () => {
    const t = periodTotals([
      { totalBrut: '100.00', stripeFees: '1.65', totalNet: '98.35' },
      { totalBrut: 50, stripeFees: 0, totalNet: 50 }, // paiement en caisse : aucun frais
      { totalBrut: '20.10', stripeFees: '0.53', totalNet: '19.57' },
    ]);
    expect(t).toEqual({ gross: 170.1, fees: 2.18, net: 167.92 });
    expect(Math.round((t.gross - t.fees) * 100) / 100).toBe(t.net);
  });

  it('période vide, ou mois sans vente : zéro partout', () => {
    expect(periodTotals([])).toEqual({ gross: 0, fees: 0, net: 0 });
    expect(periodTotals([{ totalBrut: null, stripeFees: undefined, totalNet: '' }])).toEqual({ gross: 0, fees: 0, net: 0 });
  });
});
