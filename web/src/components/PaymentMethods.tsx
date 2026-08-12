'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { GameSession } from '@/types/app';
import useApi from '@/useApi';
import { Button } from 'primereact/button'
import { Dialog } from 'primereact/dialog'
import { Fieldset } from 'primereact/fieldset';
import React, { useContext, useEffect, useState } from 'react'
import { mutate } from 'swr';
import DecimalInputDialog from './DecimalInputDialog';

export default function PaymentMethods({ visible, gameSession, systemId, onHide }: { visible: boolean, gameSession: GameSession, systemId: number, onHide: () => void }) {
    const [total, setTotal] = useState(gameSession?.amount);
    const [remaining, setRemaining] = useState(gameSession?.amount);
    const [payedAmount, setPayedAmount] = useState<number | null>(0);
    const [payments, setPayments] = useState<any[]>([]);
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<any>(null);
    const [showKeyboard, setShowKeyboard] = useState<boolean>(false);
    const [loading, setLoading] = useState<boolean>(false);
    const { toast } = useContext(LayoutContext);
    const { fetchData, postData } = useApi();
    const { data, isLoading, error } = fetchData('/payment-methods/visible', {});
    const { data: settings } = fetchData(`/systems/${systemId}/settings`, {});

    useEffect(() => {
        console.log("Selected payment method", selectedPaymentMethod);
        if (selectedPaymentMethod) {
            if (selectedPaymentMethod.type === 'capped_time') {
                const methodAmount = selectedPaymentMethod.timeValue * settings.unitAmount / 60;
                if (methodAmount <= gameSession.amount)
                    addPayment(methodAmount);
                else
                    addPayment(gameSession.amount);
            } else if (selectedPaymentMethod.type === 'capped_amount') {

            } else {
                setShowKeyboard(true);
            }
        }
    }, [selectedPaymentMethod])

    const footer = () => (
        <div className='w-full flex justify-content-end py-0'>
            <Button icon="pi pi-times mr-2" className='w-3 mb-2 rounded mt-2' severity="danger" size='large' raised onClick={onHide}>Annuler</Button>
            <Button loading={loading} icon="pi pi-save mr-2" className='w-3 mb-2 rounded mt-2' size='large' raised onClick={savePayments} disabled={remaining > 0}>Enregistrer</Button>
        </div>
    )

    const addPayment = (amount: number | null) => {
        console.log("added amount", amount);
        if (amount && amount <= remaining) {
            setRemaining((remaining * 100 - amount * 100) / 100);
        } else {
            setRemaining(0);
        }
        const payment = {
            paymentMethod: {
                id: selectedPaymentMethod.id,
                label: selectedPaymentMethod.label
            },
            amount: amount
        };
        setPayments([...payments, { paymentMethod: { id: selectedPaymentMethod.id, label: selectedPaymentMethod.label }, amount: amount }]);
        setSelectedPaymentMethod(null);
    }

    const savePayments = () => {
        setLoading(true);
        console.log("Payments to save", payments);
        postData('/payments', {
            gameSessionId: gameSession.id,
            payments: payments
        }, {})
            .then(res => {
                console.log("Save payments result");
                setLoading(false);
                toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Paiements enregistré(s) avec succès.', life: 3000 });
                onHide();
                mutate('/game-sessions/current')
            })
            .catch(error => {
                console.log("Echec d'enregistrement des paiements", error.message);
                toast.current?.show({ severity: 'danger', summary: 'Erreur', detail: "Echec d'enregistrement de(s) paiement(s).", life: 3000 });
                setLoading(false);
            })
    }

    return (
        <>
            {
                data &&
                <>
                    <Dialog visible={visible} contentStyle={{ paddingBottom: 0 }} header="Paiement" footer={footer} headerClassName='w-full text-center' onHide={onHide} style={{ width: '60vw', height: '60vh' }} closable={false}>
                        <div className="grid h-full">
                            <div className="col-6 h-full">
                                <Fieldset className='h-full'>
                                    <div className='flex flex-column justify-content-between' style={{ height: '100%' }}>
                                        <div className='w-full'>
                                            {
                                                data.map((paymentMethod: any, index: number) => (
                                                    <Button key={index} icon={`pi ${paymentMethod.icon} mr-2`} className='w-full mb-2 rounded' outlined raised size='large' onClick={() => setSelectedPaymentMethod(paymentMethod)}>{paymentMethod.label}</Button>
                                                ))
                                            }
                                        </div>
                                    </div>
                                </Fieldset>
                            </div>
                            <div className="col-6 flex flex-column justify-content-between">
                                <Fieldset style={{ height: '60%' }}>
                                    {
                                        payments.map((payment: any, index: number) => (
                                            <div key={index} className='flex justify-content-between mb-2 border-bottom-1 border-300 py-2'>
                                                <span className='text-lg'>{payment.paymentMethod.label}</span>
                                                <strong className='text-lg'>{payment.amount} €</strong>
                                            </div>
                                        ))
                                    }
                                </Fieldset>
                                <Fieldset style={{ height: '38%', paddingBottom: 0 }}>
                                    <div>
                                        <div className='flex justify-content-between mb-4'>
                                            <span className='text-lg'>Reste à payer</span>
                                            <strong className='text-lg'>{remaining} €</strong>
                                        </div>
                                        <div className='flex justify-content-between border-top-1 pt-2'>
                                            <span className='text-lg'>Total à payer</span>
                                            <strong className='text-lg'>{total} €</strong>
                                        </div>
                                    </div>
                                </Fieldset>
                            </div>
                        </div>
                    </Dialog>
                    <DecimalInputDialog visible={showKeyboard} onHide={() => setShowKeyboard(false)} remaining={remaining} addPayment={addPayment} />
                </>
            }
        </>
    )
}
