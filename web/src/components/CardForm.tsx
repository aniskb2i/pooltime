'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import useApi from '@/useApi';
import React, { useContext, useEffect, useState } from 'react'
import { useFormik } from 'formik';
import { mutate } from 'swr';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { ProgressBar } from 'primereact/progressbar';
import { Button } from 'primereact/button';
import { CardFormData, System } from '@/types/app';
import * as Yup from 'yup';

export default function CardForm({ card, header, visible, onHide, refresh }: { card: CardFormData, header: string, visible: boolean, onHide: () => void, refresh: () => void }) {
    const [loading, setLoading] = useState(false);
    const { toast } = useContext(LayoutContext);
    const { postData, patchData } = useApi();

    const formik = useFormik({
        initialValues: card,
        validationSchema: Yup.object().shape({
            code: Yup.string().required("Required field")
        }),
        onSubmit: (values) => {
            handleSubmit(values);
        }
    });

    useEffect(() => {
        if (card) console.log('card initial data', card);
    }, [card]);

    useEffect(() => {
        if (formik.errors) console.log('Formik errors', formik.errors);
    }, [formik]);

    const handleSubmit = (data: CardFormData) => {
        setLoading(true);
        if (card.id) {
            patchData(`/cards/${card.id}`, data, {})
                .then((res) => {
                    onHide();
                    refresh();
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Données de carte mises à jour avec succès.', life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Echec de mise à jour des données!', life: 3000 });
                });
        } else {
            postData('/cards', {
                ...data,
                id: parseInt('' + data.id)
            }, {})
                .then((res) => {
                    onHide();
                    refresh();
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Nouvelle carte ajoutée avec succès.', life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: "Echec d'ajout de la carte. Reessayez!", life: 3000 });
                });
        }
    };

    return (
        <Dialog visible={visible} header={header} onHide={onHide} style={{ width: '40vw' }} closable={false}>
            <form className="flex flex-column gap-3 mt-2" onSubmit={formik.handleSubmit}>
                <div className="grid p-fluid">
                    <div className="field col-12">
                        <span className="p-float-label p-input-icon-left">
                            <i className="pi pi-pencil" />
                            <InputText id="code" name="code" type="text" onChange={formik.handleChange} value={formik.values.code} />
                            <label htmlFor="code">Code</label>
                        </span>
                        {formik.submitCount > 0 && formik.errors.code && (
                            <small id="username-help" className="p-error">
                                {formik.errors.code}
                            </small>
                        )}
                    </div>
                </div>
                {loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>}
                <div className="grid">
                    <div className="col-12 md:col-6">
                        <Button type="button" outlined severity="danger" className="w-full" label="Annuler" icon="pi pi-times" onClick={() => onHide()} />
                    </div>
                    <div className="col-12 md:col-6">
                        <Button type="submit" className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
