'use client';
import useApi from '@/useApi';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import React from 'react'

export default function Users() {
    const { fetchData } = useApi();
    const { data, error, isLoading } = fetchData('/customers', {});
    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <h5>History</h5>
                    {
                        error && <p>Error: {error.message}</p>
                    }
                    <DataTable value={data} paginator rows={10} loading={isLoading}>
                        <Column header="ID" field='id' />
                        <Column header="Stripe Cutomer ID" field='id_stripe_cus' />
                        <Column header="Email" field='email' />
                        <Column header="Entry time" field='entry_time' />
                        <Column header="Check out time" field='check_out_time' />
                        <Column header="Finger print" field='finger_print' />
                        <Column header="Payment intent ID" field='pi_id' />
                        <Column header="Payment method ID" field='pm_id' />
                        <Column header="Locker ID" field='casier_id' />
                    </DataTable>
                </div>
            </div>
        </div>
    )
}
