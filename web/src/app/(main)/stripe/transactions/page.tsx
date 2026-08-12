'use client';
import { ApiService } from '@/api';
import moment from 'moment';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import React, { useEffect, useState } from 'react';

const PaymentIntentsTable = () => {
    const [paymentIntents, setPaymentIntents] = useState<any[]>([]);
    const [hasMore, setHasMore] = useState(false);
    const [startingAfter, setStartingAfter] = useState(null);
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const fetchPaymentIntents = async () => {
        setLoading(true);
        try {
            const response = await ApiService.fetchData('/stripe/payment-intents', {
                params: {
                    limit: 10, // Nombre d'éléments par page
                    startingAfter,
                },
            });
            const { data, hasMore } = response.data;
            setPaymentIntents((prev) => [...prev, ...data]);
            setHasMore(hasMore);
        } catch (error) {
            console.error('Failed to fetch payment intents:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchPaymentIntents();
    }, [startingAfter]);

    const loadMore = () => {
        if (paymentIntents.length > 0) {
            setStartingAfter(paymentIntents[paymentIntents.length - 1].id);
        }
    };

    const actionsBody = (rowData: any) => (
        <>
            <Button label='Annuler' icon="pi pi-times" severity='danger' onClick={() => confirmCancel(rowData.id)} disabled={rowData.status === 'succeeded' || rowData.status === 'canceled'} />
            <Button label='Capturer' icon="pi pi-credit-card" className='ml-2' onClick={() => confirmCancel(rowData.id)} disabled={rowData.status === 'succeeded' || rowData.status === 'canceled'} />
        </>
    )

    const confirmCancel = (id: string) => {
        confirmDialog({
            message: `Voulez-vous annuler la transaction ${id}?`,
            header: 'Annulation de transaction',
            icon: 'pi pi-exclamation-triangle',
            accept: () => {
                cancelPaymentIntent(id);
            },
            acceptLabel: 'Accepter',
            acceptIcon: 'pi pi-check',
            reject: () => {
                // Cancelled
            },
            rejectLabel: 'Annuler',
            rejectIcon: 'pi pi-times',
        });
    }

    const cancelPaymentIntent = (paymentIntentId: string) => {
        ApiService.postData('/stripe/cancel-payment-intent', { id: paymentIntentId }, {})
            .then((res: any) => {
                console.log(res.data);
                setPaymentIntents([]);
                setStartingAfter(null);
                setHasMore(false);
            })
            .catch((error: any) => {
                console.error(`Failed to cancel payment intent with id ${paymentIntentId}`, error);
            });;
    }

    return (
        <div>
            <h1>Transactions Stripe</h1>
            <DataTable value={paymentIntents} loading={loading}>
                <Column field="id" header="ID" sortable={true} />
                <Column body={(row) => moment(new Date(row.created * 1000)).format('DD/MM/yyyy à HH:mm:ss')} header="Created" sortable={true} />
                <Column field="amount" header="Amount" sortable={true} />
                <Column field="currency" header="Currency" sortable={true} />
                <Column field="status" header="Status" sortable={true} />
                <Column header="Actions" body={actionsBody} />
            </DataTable>
            {hasMore && (
                <button onClick={loadMore} disabled={loading}>
                    Load More
                </button>
            )}
        </div>
    );

};

export default PaymentIntentsTable;
