'use client';
import { PaymentMethod } from '@/types/app';
import useApi from '@/useApi';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import React, { useState } from 'react'

export default function PaymentMethods() {
    const { fetchData, deleteData } = useApi();
    const { data, isLoading } = fetchData('/payment-methods', {});
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod | null>(null);

    const newPaymentMethod = () => {
        setSelectedPaymentMethod({
            label: "",
            description: "",
            type: "",
            timeValue: 0,
            amountValue: 0,
            cashable: true,
            icon: "",
            order: "",
            visible: true
        })
    }

    const deletePaymentMethod = (paymentMethodId: number) => {
        deleteData(`/paymentMethods/${paymentMethodId}`, {})
            .then(() => {

            });
    }

    const tableHeader = () => {
        return (
            <div className='flex justify-content-start'>
                <Button label='Add paymentMethod' icon='pi pi-plus' onClick={() => newPaymentMethod()} />
            </div>
        )
    }
    const actionsBody = (data: PaymentMethod) => (
        <div>
            <Button icon='pi pi-pen-to-square' label='Edit' className='mr-2' />
            <Button severity='danger' icon='pi pi-times' label='Delete' onClick={() => alert(data.label)} />
        </div>
    )

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <h5>PaymentMethods</h5>
                    <DataTable value={data} paginator rows={10} loading={isLoading} header={tableHeader}>
                        <Column header="ID" field='id' />
                        <Column header="Libellé" field='label' />
                        <Column header="Description" field='description' />
                        <Column header="Type" field='type' />
                        <Column header="Icône" body={(row) => <i className={`pi ${row.icon}`}></i>} />
                        <Column header="Actions" body={actionsBody} />
                    </DataTable>
                    {/*selectedPaymentMethod && <AppPaymentMethodForm visible={!!selectedPaymentMethod} paymentMethod={selectedPaymentMethod} header={selectedPaymentMethod.id ? 'Edit PaymentMethod' : 'New paymentMethod'} onHide={() => setSelectedPaymentMethod(null)} />*/}
                </div>
            </div>
        </div>
    )
}
