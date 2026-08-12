'use client';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Fieldset } from 'primereact/fieldset';
import React, { useEffect, useState } from 'react'
import { ApiService } from '@/api';
import moment from 'moment';
import { ProgressSpinner } from 'primereact/progressspinner';

export default function Zcaisse() {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const [error, setError] = useState<string | null>(null);
    const [filterOption, setfilterOption] = useState<"single" | "range">("single");

    // Détermine dynamiquement les props en fonction du mode
    const isRange = filterOption === 'range';

    useEffect(() => {
        generateReport();
    }, []);

    const generateReport = () => {
        setLoading(true);
        ApiService.fetchData('/reports/income/monthly', {})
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
                    <div className="grid justify-content-center">
                        <div className="col-10">
                            <Fieldset>
                                {loading && <ProgressSpinner />}
                                {error && <p>Erreur : {error}</p>}
                                {
                                    data &&
                                    <div className='flex px-4 mb-5' style={{ position: 'relative' }}>
                                        <div id="report">
                                            <div className="">
                                                <h3 className='title'>Rapport de chiffre d&apos;affaires</h3>
                                            </div>
                                            <DataTable value={data}>
                                                <Column style={{ width: '20%' }} header="Mois" body={row => moment(row.date).format('MM/yyyy')} />
                                                <Column style={{ width: '25%' }} header="Total brut" field='totalBrut' />
                                                <Column style={{ width: '25%' }} header="Frais Stripe" field='stripeFees' />
                                                <Column style={{ width: '30%' }} header="Total net" field='totalNet' />
                                            </DataTable>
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
