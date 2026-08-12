'use client';
import { Calendar } from 'primereact/calendar';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Fieldset } from 'primereact/fieldset';
import React, { useEffect, useRef, useState } from 'react'
import { Nullable } from 'primereact/ts-helpers';
import { ApiService } from '@/api';
import moment from 'moment';
import { RadioButton } from 'primereact/radiobutton';
import { ProgressSpinner } from 'primereact/progressspinner';
import useApi from '@/useApi';

export default function Zcaisse() {
    const [data, setData] = useState<any>(null);
    const [date, setDate] = useState<Nullable<Date | null>>(null);
    const [dateRange, setDateRange] = useState<Nullable<Date[] | null>>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [filterOption, setfilterOption] = useState<"single" | "range">("single");
    const { fetchData } = useApi();
    const { data: dates } = fetchData('/reports/dates', {});
    const calendarRef = useRef<any>(null);

    useEffect(() => {
        if (filterOption) {
            setData(null);
            setDate(null);
            setDateRange(null);
        }
    }, [filterOption]);

    useEffect(() => {
        setData(null);
    }, [date]);

    useEffect(() => {
        if (dateRange) {
            if (dateRange[0] && dateRange[1])
                calendarRef.current.hide();
            setData(null);
        }
    }, [dateRange]);

    const dateTemplate = (year: number, month: number, day: number) => {
        if (dates && dates.includes(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)) {
            return (
                <strong style={{ color: 'blue' }}>{day}</strong>
            );
        }
        return day;
    }

    const generateReport = () => {
        console.log('generating report....');
        setLoading(true);
        if (filterOption === 'single' && date) {
            ApiService.fetchData('/reports/zcaisse/date', { params: { date: moment(date).format('yyyy-MM-DD') } })
                .then(response => setData(response.data))
                .catch(err => setError(err.message))
                .finally(() => setLoading(false));
        } else if (filterOption === 'range' && dateRange) {
            ApiService.fetchData('/reports/income/daily', { params: { start_date: moment(dateRange[0]).format('yyyy-MM-DD'), end_date: moment(dateRange[1]).format('yyyy-MM-DD') } })
                .then(response => setData(response.data))
                .catch(err => setError(err.message))
                .finally(() => setLoading(false));
        }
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
                    <h5>Chiffre d&apos;affaires par jour</h5>
                    <div className="grid">
                        <div className="col-3">
                            <Fieldset className='h-full p-fluid'>
                                <div className="field-radiobutton mb-4">
                                    <RadioButton
                                        inputId="option1"
                                        name="option"
                                        value="single"
                                        checked={filterOption === "single"}
                                        onChange={(e) => setfilterOption(e.value)}
                                    />
                                    <label htmlFor="option1">Sélectionner une date</label>
                                </div>
                                <div className="field-radiobutton mb-4">
                                    <RadioButton
                                        inputId="option2"
                                        name="option"
                                        value="range"
                                        checked={filterOption === "range"}
                                        onChange={(e) => setfilterOption(e.value)}
                                    />
                                    <label htmlFor="option2">Sélectionner une période</label>
                                </div>
                                <div className="field mb-3">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-pencil" />
                                        {
                                            filterOption === "single" ?
                                                <Calendar icon="pi pi-calendar" showIcon value={date} selectionMode="single" onChange={(e: any) => setDate(e.value)} showButtonBar dateFormat='dd/mm/yy' dateTemplate={(e) => dateTemplate(e.year, e.month, e.day)} /> :
                                                <Calendar ref={calendarRef} icon="pi pi-calendar" showIcon value={dateRange} selectionMode="range" onChange={(e: any) => setDateRange(e.value)} showButtonBar dateFormat='dd/mm/yy' dateTemplate={(e) => dateTemplate(e.year, e.month, e.day)} />
                                        }
                                        <label htmlFor="code">{filterOption == 'single' ? 'Choisir une date' : 'Choisir une période'}</label>
                                    </span>
                                </div>
                                <div className="">
                                    <Button loading={loading} icon="pi pi-file" disabled={!date && !dateRange} label="Générer le rapport" size='large' className="p-button-success" onClick={generateReport} />
                                </div>
                            </Fieldset>
                        </div>
                        <div className="col-9">
                            <Fieldset>
                                {loading && <ProgressSpinner />}
                                {error && <p>Erreur : {error}</p>}
                                {
                                    data && filterOption && (date !== undefined || dateRange !== undefined) ?
                                        (
                                            filterOption === "single" ?
                                                <div className='flex justify-content-center px-4 mb-5' style={{ position: 'relative' }}>
                                                    <div id="report">
                                                        <div className="">
                                                            <h3 className='title'>Rapport de chiffre d&apos;affaires par jour</h3>
                                                        </div>
                                                        <table className='report-table mb-4'>
                                                            <tbody>
                                                                <tr>
                                                                    <td width={300} className='text-left'>Date</td>
                                                                    <td>{moment(data.date).format("DD/MM/yyyy")}</td>
                                                                </tr>
                                                                <tr>
                                                                    <td width={300} className='text-left'>Nombre total des jeux</td>
                                                                    <td>{data.totalDaySessions}</td>
                                                                </tr>
                                                                <tr>
                                                                    <td width={300} className='text-left'>Montant Total</td>
                                                                    <td>{Number(data.totalDayIncome).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                                </tr>
                                                            </tbody>
                                                        </table>
                                                        <div className="grid">
                                                            <div className="col-12">
                                                                <h4>Détails des revenues</h4>
                                                            </div>
                                                            <div className="col-12">
                                                                <DataTable value={data.cashable}>
                                                                    <Column header="Méthode de paiement" field="label" style={{ width: '40%' }} />
                                                                    <Column header="Nbre de parties" field="sessionsCount" style={{ width: '40%' }} />
                                                                    <Column header="Total" body={(row) => `${Number(row.total_amount).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}`} style={{ width: '60%' }} />
                                                                </DataTable>
                                                            </div>
                                                        </div>
                                                        <div className="grid">
                                                            <div className="col-12">
                                                                <h4>Tickets prépayés (Non inclues)</h4>
                                                            </div>
                                                            <div className="col-12">
                                                                <DataTable value={data.uncashable}>
                                                                    <Column header="Méthode de payement" field="label" style={{ width: '40%' }} />
                                                                    <Column header="Quantité" field="count" style={{ width: '60%' }} />
                                                                </DataTable>
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Button outlined className='print-button' icon='pi pi-print' label='Imprimer' size='large' onClick={() => printDiv()} />
                                                </div> :
                                                <div className='flex justify-content-center px-4 mb-5' style={{ position: 'relative' }}>
                                                    <div id='report'>
                                                        <div className="">
                                                            <h3 className='title'>{`Chiffre d'affaires par jour`}</h3>
                                                        </div>
                                                        {
                                                            data && filterOption && dateRange &&
                                                            <>
                                                                <table className='report-table'>
                                                                    <thead>
                                                                        <tr>
                                                                            <th>Date</th>
                                                                            <th>Nbre des jeux</th>
                                                                            <th>Total brut</th>
                                                                            <th>Frais Stripe</th>
                                                                            <th>Total net</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {
                                                                            data.days.map((row: any, index: number) => (
                                                                                <tr key={index}>
                                                                                    <td>{moment(row.date).format('DD/MM/yyyy')}</td>
                                                                                    <td>{row.totalSessions}</td>
                                                                                    <td>{Number(row.totalBrut).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                                                    <td>{Number(row.stripeFees).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                                                    <td>{Number(row.totalNet).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                                                </tr>
                                                                            ))
                                                                        }
                                                                    </tbody>
                                                                </table>
                                                                <table className='report-table'>
                                                                    <tbody>
                                                                        <tr>
                                                                            <th style={{ width: '80%', textAlign: 'end' }}>Total de la période</th>
                                                                            <td className='text-center'>{Number(data.periodIncome).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}</td>
                                                                        </tr>
                                                                    </tbody>
                                                                </table>
                                                            </>
                                                        }
                                                    </div>
                                                    <Button outlined className='print-button' icon='pi pi-print' label='Imprimer' size='large' onClick={() => printDiv()} />
                                                </div>
                                        ) :
                                        <div style={{ textAlign: 'center' }}>
                                            <img src='/layout/images/report.png' style={{ height: '60vh', width: 'auto' }} />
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
