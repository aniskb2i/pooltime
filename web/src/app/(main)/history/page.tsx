'use client';
import useApi from '@/useApi';
import { IconName } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import moment from 'moment';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Message } from 'primereact/message';
import React, { useState } from 'react'

export default function History() {
    const { fetchData } = useApi();
    const [first, setFirst] = useState(0);
    const [rows, setRows] = useState(10);
    const [filters, setFilters] = useState<DataTableFilterMeta>({
        stripePaymentIntentId: { value: null, matchMode: 'contains' }
    });

    //Pagination côté serveur. Les paramètres sont dans l'URL et non dans la config axios:
    //useApi utilise l'URL comme clé de cache SWR, deux pages ne doivent pas partager la même.
    //PrimeReact range le filtre sous deux formes selon le mode d'affichage: {value} ou {constraints: [{value}]}
    const filterMeta = filters.stripePaymentIntentId as { value?: string | null, constraints?: { value?: string | null }[] };
    const paymentIntentFilter = filterMeta?.value ?? filterMeta?.constraints?.[0]?.value ?? null;
    const query = new URLSearchParams({ page: String(Math.floor(first / rows)), rows: String(rows) });
    if (paymentIntentFilter) query.set('payment_intent', paymentIntentFilter);
    const { data, error, isLoading } = fetchData(`/game-sessions?${query}`, {}, { refreshInterval: 5000, keepPreviousData: true });

    //Le backend répond {success:false, message} en HTTP 200 quand la requête échoue: ce n'est pas une page
    const isPage = !!data && Array.isArray(data.data);
    const sessions = isPage ? data.data : [];
    const total = isPage ? Number(data.total) || 0 : 0;
    const errorMessage: string | null = error
        ? `Echec de chargement de l'historique: ${error.message || 'erreur inconnue'}`
        : data && !isPage
            ? (data.message || "Echec de chargement de l'historique: réponse inattendue du serveur")
            : null;

    const durationBody = (data: any) => {
        const totalMinutes = moment(data.endDatetime).diff(moment(data.startDatetime), 'minutes');
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        const durationString = `${hours > 0 ? hours + ' h:' : ''}${minutes}m`;
        return (
            <span>{data.endDatetime ? durationString : 'en cours'}</span>
        )
    }

    const paymentsBody = (data: any) => {
        return (
            <div>
                {
                    data.payments && data.payments.map((payment: any, index: number) => (
                        <div className='grid align-items-center' key={index}>
                            <div className="col-4">
                                <Button key={index} icon={`pi ${payment.paymentMethod.icon}`} className="text-lg text-blue-800" rounded text size='large' tooltip={payment.paymentMethod.label} />
                            </div>
                            <div className="col-8">
                                {/* Montant PAYÉ par le client d'abord ; frais Stripe et net en dessous quand il y en a. */}
                                <strong className="text-lg text-blue-800">{`${Number(payment.amount ?? payment.amountNet).toFixed(2)} €`}</strong>
                                {Math.abs(Number(payment.amount ?? 0) - Number(payment.amountNet ?? 0)) >= 0.005 && (
                                    <div className="text-sm text-600" style={{ whiteSpace: 'nowrap' }}>
                                        {`frais ${(Number(payment.amount) - Number(payment.amountNet)).toFixed(2)} € · net ${Number(payment.amountNet).toFixed(2)} €`}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))
                }
            </div>
        )
    }

    const statusBody = (data: any) => {
        const statusMap = {
            "playing": { label: "Partie en cours", icon: "circle-play", color: "gray" },
            "processing": { label: "Paiement en cours", icon: "circle-notch", color: "blue" },
            "pending": { label: "A vérifier", icon: "circle-exclamation", color: "orange" },
            "completed": { label: "Partie terminée", icon: "check-circle", color: "green" },
            "canceled": { label: "Partie annulée", icon: "circle-minus", color: "red" }
        };
        type statusKey = keyof typeof statusMap;
        //return data.status === 'playing' ? 'Partie en cours' : data.status === 'pending' ? 'Traitement' : data.status === ''?'Clôturée':'';
        //return statusMap[data.status as StatusKey];
        //Statut inconnu du front: on l'affiche tel quel plutôt que de faire planter le rendu de la page
        const status = statusMap[data.status as statusKey] || { label: String(data.status), icon: "circle-question", color: "gray" };
        const icon: IconName = status.icon as IconName;
        return (
            <Button
                text
                icon={() => <FontAwesomeIcon icon={['fas', icon]} color={status.color} style={{ fontSize: 22 }} />}
                tooltip={status.label}
                tooltipOptions={{ position: 'top' }}
            />
        )
    }

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    {errorMessage && <Message severity="error" className="w-full mb-3" text={errorMessage} />}
                    <DataTable
                        value={sessions}
                        lazy
                        paginator
                        first={first}
                        rows={rows}
                        totalRecords={total}
                        rowsPerPageOptions={[10, 25, 50]}
                        onPage={(e) => { setFirst(e.first); setRows(e.rows); }}
                        filters={filters}
                        onFilter={(e) => { setFilters(e.filters); setFirst(0); }}
                        loading={isLoading}
                        emptyMessage={errorMessage ? "Historique indisponible" : "Aucune partie pour ce compte"}>
                        <Column header="ID" field='id' />
                        <Column header="Casier" body={(row) => row.locker.code} />
                        <Column header="Date" body={(row) => <span>{moment(row.createdAt).format('DD/MM/YYYY')}</span>} />
                        <Column header="Heure début" body={(row) => <span>{moment(row.startDatetime).format('HH:mm')}</span>} />
                        <Column header="Heure fin" body={(row) => <span>{row.endDatetime ? moment(row.endDatetime).format('HH:mm') : 'en cours'}</span>} />
                        <Column header="Durée" body={durationBody} />
                        <Column header="Caution" body={(row) => row.reservedAmount ? `${row.reservedAmount} €` : ''} />
                        <Column header="Capturé" body={(row) => row.amount ? `${row.amount} €` : 'en cours'} />
                        <Column header="Remboursé" body={(row) => row.reservedAmount && row.amount ? `${row.reservedAmount - row.amount} €` : 'en cours'} />
                        <Column header="Paiement Stripe" field='stripePaymentIntentId' filter showFilterMatchModes={false} showFilterOperator={false} showAddButton={false} />
                        <Column header="Mode de paiement" body={(row) => row.stripePaymentIntentId ? 'Terminal' : 'En caisse'} />
                        <Column header="Paiements (payé · frais · net)" body={paymentsBody} />
                        <Column header="Statut" body={statusBody} />
                    </DataTable>
                </div>
            </div>
        </div>
    )
}
