'use client';
import useApi from '@/useApi';
import { IconName } from '@fortawesome/fontawesome-svg-core';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import moment from 'moment';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import React, { useEffect } from 'react'

export default function History() {
    const { fetchData } = useApi();
    const { data, isLoading } = fetchData('/game-sessions', {}, { refreshInterval: 5000 });

    useEffect(() => {
        if (data) console.log("Game sessions", data);
    }, [data])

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
                                <strong className="text-lg text-blue-800">{`${Number(payment.amountNet).toFixed(2)} €`}</strong>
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
            "pending": { label: "A vérifier", icon: "circle-exclamation", color: "orange" },
            "completed": { label: "Partie terminée", icon: "check-circle", color: "green" },
            "canceled": { label: "Partie annulée", icon: "circle-minus", color: "red" }
        };
        type statusKey = keyof typeof statusMap;
        //return data.status === 'playing' ? 'Partie en cours' : data.status === 'pending' ? 'Traitement' : data.status === ''?'Clôturée':'';
        //return statusMap[data.status as StatusKey];
        const icon: IconName = statusMap[data.status as statusKey].icon as IconName;
        return (
            <Button
                text
                icon={() => <FontAwesomeIcon icon={['fas', icon]} color={statusMap[data.status as statusKey].color} style={{ fontSize: 22 }} />}
                tooltip={statusMap[data.status as statusKey].label}
                tooltipOptions={{ position: 'top' }}
            />
        )
    }

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <DataTable value={data} paginator rows={10} loading={isLoading}>
                        <Column header="ID" field='id' />
                        <Column header="Casier" body={(row) => row.locker.code} />
                        <Column header="Date" body={(row) => <span>{moment(row.createdAt).format('DD/MM/YYYY')}</span>} />
                        <Column header="Heure début" body={(row) => <span>{moment(row.startDatetime).format('HH:mm')}</span>} />
                        <Column header="Heure fin" body={(row) => <span>{row.endDatetime ? moment(row.endDatetime).format('HH:mm') : 'en cours'}</span>} />
                        <Column header="Durée" body={durationBody} />
                        <Column header="Caution" body={(row) => row.reservedAmount ? `${row.reservedAmount} €` : ''} />
                        <Column header="Capturé" body={(row) => row.amount ? `${row.amount} €` : 'en cours'} />
                        <Column header="Remboursé" body={(row) => row.reservedAmount && row.amount ? `${row.reservedAmount - row.amount} €` : 'en cours'} />
                        <Column header="Paiement Stripe" field='stripePaymentIntentId' filter />
                        <Column header="Mode de paiement" body={(row) => row.stripePaymentIntentId ? 'Terminal' : 'En caisse'} />
                        <Column header="Paiements (net)" body={paymentsBody} />
                        <Column header="Statut" body={statusBody} />
                    </DataTable>
                </div>
            </div>
        </div>
    )
}
