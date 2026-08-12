'use client';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Fieldset } from 'primereact/fieldset';
import React, { useEffect, useRef, useState } from 'react'
import { Nullable } from 'primereact/ts-helpers';
import { ApiService } from '@/api';
import moment from 'moment';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Dropdown } from 'primereact/dropdown';

function getYearsFrom(year: number): number[] {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: currentYear - year + 1 }, (_, i) => year + i);
}

export default function Zcaisse() {
    const [data, setData] = useState<any>(null);
    const [date, setDate] = useState<Nullable<Date | null>>(null);
    const [year, setYear] = useState<Nullable<Date[] | null>>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [filterOption, setfilterOption] = useState<"single" | "range">("single");
    const calendarRef = useRef<any>(null);
    const years = getYearsFrom(2024);

    useEffect(() => {
        if (filterOption) {
            setData(null);
            setDate(null);
            setYear(null);
        }
    }, [filterOption]);

    useEffect(() => {
        setData(null);
    }, [date]);

    useEffect(() => {
        if (year) {
            if (year[0] && year[1])
                calendarRef.current.hide();
            setData(null);
        }
    }, [year]);

    const generateReport = () => {
        console.log('generating report....');
        setLoading(true);
        ApiService.fetchData('/reports/income/monthly', { params: { year: year } })
            .then(response => setData(response.data))
            .catch(err => setError(err.message))
            .finally(() => setLoading(false));
    }

    const printDiv = () => {
        if (document) {
            const reportDiv = document.getElementById('report'); // Récupère le contenu du div
            if (reportDiv?.innerHTML) {
                const divContents = reportDiv?.innerHTML;
                const printWindow = window.open('', '', 'height=600,width=800');
                //const printWindow = window.open('', '_blank', 'height=600,width=800');
                if (printWindow) {
                    printWindow.document.write('<html><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/><title>Rapport de chiffre d\'affaires du jour</title>');
                    printWindow.document.write('<link rel="stylesheet" href="/print.css" />')
                    printWindow.document.write('</head><body >');
                    printWindow.document.write(divContents); // Insère le contenu du div
                    printWindow.document.write('</body></html>');
                    printWindow.document.close(); // Nécessaire pour s'assurer que le contenu est bien chargé
                    printWindow.focus();
                    setTimeout(() => {
                        printWindow.print(); // Print after a small delay
                        printWindow.close(); // Ferme la fenêtre après impression
                    }, 500); // Adjust the delay if needed
                    //printWindow.print(); // Lance l'impression
                }
            }
        }
    };
    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <h5>Chiffre d&apos;affaires par mois</h5>
                    <div className="grid">
                        <div className="col-3">
                            <Fieldset className='h-full p-fluid'>
                                <div className="field mb-3">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-pencil" />
                                        <Dropdown id='year' name='year' value={year} options={years} onChange={(e) => setYear(e.value)} />
                                        <label htmlFor="year">Choisir une année</label>
                                    </span>
                                </div>
                                <div className="">
                                    <Button loading={loading} icon="pi pi-file" disabled={!date && !year} label="Générer le rapport" size='large' className="p-button-success" onClick={generateReport} />
                                </div>
                            </Fieldset>
                        </div>
                        <div className="col-9">
                            <Fieldset>
                                {loading && <ProgressSpinner />}
                                {error && <p>Erreur : {error}</p>}
                                {
                                    data && year &&
                                    <div className='flex px-4 mb-5' style={{ position: 'relative' }}>
                                        <div id="report">
                                            <div className="">
                                                <h3 className='title'>{`Chiffre d'affaires par mois (Année ${year})`}</h3>
                                            </div>
                                            <table className='report-table'>
                                                <thead>
                                                    <th>Mois</th>
                                                    <th>Nbre des jeux</th>
                                                    <th>Total brut</th>
                                                    <th>Frais Stripe</th>
                                                    <th>Total net</th>
                                                </thead>
                                                <tbody>
                                                    {data.months.map((month: any) => (
                                                        <tr key={month.label}>
                                                            <td >{month.label}</td>
                                                            <td>{month.totalSessions}</td>
                                                            <td>{Number(month.totalBrut).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                            <td>{Number(month.stripeFees).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                            <td>{Number(month.totalNet).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                            <table className='report-table'>
                                                <tbody>
                                                    <tr>
                                                        <th style={{ width: '80%', textAlign: 'end' }}>Total annuel</th>
                                                        <td className='text-center'>{Number(data.yearTotal).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                    </tr>
                                                </tbody>
                                            </table>
                                        </div>
                                        <Button outlined className='print-button' icon='pi pi-print' label='Imprimer' size='large' onClick={() => printDiv()} />
                                    </div>
                                }
                            </Fieldset>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}