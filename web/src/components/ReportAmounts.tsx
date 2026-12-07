import React from 'react';

/**
 * Montants des rapports (conformité caisse, 07/12/2026).
 *
 * Un rapport donne toujours TROIS montants, dans cet ordre :
 *  - le chiffre d'affaires : ce que les clients ont payé, TTC ;
 *  - les frais Stripe : la commission prélevée par Stripe, une charge de l'exploitant ;
 *  - le revenu net : ce qui reste après commission.
 * Jusqu'ici les totaux affichaient le net seul, sous le nom de « montant total ».
 */
export const eur = (value: unknown): string =>
    (Number(value) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

export const LABEL_GROSS = "Chiffre d'affaires TTC";
export const LABEL_FEES = 'Frais Stripe';
export const LABEL_NET = 'Revenu net de frais';

/** Phrase d'explication, sous chaque récapitulatif (imprimée avec lui). */
export function ReportAmountsNote() {
    return (
        <p style={{ fontSize: '0.9rem', margin: '0.5rem 0 1rem' }}>
            Le chiffre d&apos;affaires est le montant payé par les clients. Les frais Stripe sont une charge :
            ils ne réduisent pas le chiffre d&apos;affaires. Revenu net = chiffre d&apos;affaires − frais Stripe.
        </p>
    );
}

/** Les trois lignes d'un récapitulatif (`<tr>` à poser dans un `<tbody>`). */
export function RecapAmountRows({ gross, fees, net, labelWidth }: { gross: unknown; fees: unknown; net: unknown; labelWidth?: number | string }) {
    const style = labelWidth ? { width: labelWidth } : undefined;
    return (
        <>
            <tr>
                <td style={style} className='text-left'><strong>{LABEL_GROSS}</strong> (payé par les clients)</td>
                <td><strong>{eur(gross)}</strong></td>
            </tr>
            <tr>
                <td style={style} className='text-left'>{LABEL_FEES}</td>
                <td>− {eur(fees)}</td>
            </tr>
            <tr>
                <td style={style} className='text-left'>{LABEL_NET}</td>
                <td>{eur(net)}</td>
            </tr>
        </>
    );
}

/** Pied d'un tableau par jour ou par mois : les trois totaux de la période. */
export function PeriodTotals({ title, gross, fees, net }: { title: string; gross: unknown; fees: unknown; net: unknown }) {
    return (
        <table className='report-table'>
            <tbody>
                <tr>
                    <th style={{ width: '80%', textAlign: 'end' }}>{title} — {LABEL_GROSS}</th>
                    <td className='text-center'><strong>{eur(gross)}</strong></td>
                </tr>
                <tr>
                    <th style={{ width: '80%', textAlign: 'end' }}>{LABEL_FEES}</th>
                    <td className='text-center'>− {eur(fees)}</td>
                </tr>
                <tr>
                    <th style={{ width: '80%', textAlign: 'end' }}>{LABEL_NET}</th>
                    <td className='text-center'>{eur(net)}</td>
                </tr>
            </tbody>
        </table>
    );
}
