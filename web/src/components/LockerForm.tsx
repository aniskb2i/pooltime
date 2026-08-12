'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { LockerFormData } from '@/types/app'
import useApi from '@/useApi';
import React, { useContext, useEffect, useState } from 'react'
import { useFormik } from 'formik';
import { mutate } from 'swr';
import { Dialog } from 'primereact/dialog';
import { ProgressBar } from 'primereact/progressbar';
import { Button } from 'primereact/button';
import { RadioButton } from 'primereact/radiobutton';
import { Fieldset } from 'primereact/fieldset';
import { InputNumber } from 'primereact/inputnumber';
import * as Yup from 'yup';

export default function LockerForm({ locker, header, visible, onHide }: { locker: LockerFormData, header: string, visible: boolean, onHide: () => void }) {
    const [loading, setLoading] = useState(false);
    const { toast } = useContext(LayoutContext);
    const { fetchData, postData, patchData } = useApi();

    const formik = useFormik({
        initialValues: locker,
        validationSchema: Yup.object().shape({
            code: Yup.number().required("Required field").min(1, "Minimum 1").max(100, "Maximum 100"),
            direction: Yup.string().required("Required field"),
            rawEmpty: Yup.number().nullable(),
            rawMinusOne: Yup.number().nullable(),
            rawFull: Yup.number().nullable(),
            rawPlusOne: Yup.number().nullable(),
        }),
        onSubmit: (values) => {
            handleSubmit(values);
        }
    });

    useEffect(() => {
        if (locker) console.log('locker initial data', locker);
    }, [locker]);

    useEffect(() => {
        if (formik.errors) console.log('Formik errors', formik.errors);
    }, [formik]);

    const handleSubmit = (data: LockerFormData) => {
        setLoading(true);
        if (locker.id) {
            patchData(`/lockers/${locker.id}`, data, {})
                .then((res) => {
                    onHide();
                    mutate('/systems');
                    0
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Locker update failed. Retry.', life: 3000 });
                });
        } else {
            postData('/lockers', {
                ...data,
                id: parseInt('' + data.id)
            }, {})
                .then((res) => {
                    console.log(res.data);
                    onHide();
                    mutate('/systems');
                    if (res.data.error)
                        throw new Error(res.data.message);
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Nouveau casier ajouté avec succès.', life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: `Echec d'ajout du casier: ${error.message}`, life: 3000 });
                });
        }
    };

    return (
        <Dialog visible={visible} header={header} onHide={onHide} style={{ width: '40vw' }} closable={false}>
            <form className="flex flex-column gap-3 mt-2" onSubmit={formik.handleSubmit}>
                <div className="grid p-fluid">
                    <div className="field col-12">
                        <div className="p-inputgroup">
                            <span className="p-float-label">
                                <InputNumber id="code" name="code" className='p-inputtext-lg p-invalid' allowEmpty={true} onValueChange={(e) => formik.setFieldValue('code', e.value)} value={formik.values.code} onBlur={formik.handleBlur} />
                                <label htmlFor="code">Code</label>
                            </span>
                        </div>
                        {formik.submitCount > 0 && formik.errors.code && (
                            <small id="username-help" className="p-error">
                                {formik.errors.code}
                            </small>
                        )}
                    </div>
                    <div className="field col-12 lg:col-6">
                        <div className="p-inputgroup">
                            <span className="p-float-label">
                                <InputNumber id="rawEmpty" name="rawEmpty" allowEmpty={true} onValueChange={(e) => formik.setFieldValue('rawEmpty', e.value)} value={formik.values.rawEmpty} onBlur={formik.handleBlur} />
                                <label htmlFor="rawEmpty">Balance à plateau vide</label>
                            </span>
                        </div>
                        {formik.submitCount > 0 && formik.errors.rawEmpty && (
                            <small id="username-help" className="p-error">
                                {formik.errors.rawEmpty}
                            </small>
                        )}
                    </div>
                    <div className="field col-12 lg:col-6">
                        <div className="p-inputgroup">
                            <span className="p-float-label p-input-icon-left">
                                <InputNumber id="rawMinusOne" name="rawMinusOne" allowEmpty={true} onValueChange={(e) => formik.setFieldValue('rawMinusOne', e.value)} value={formik.values.rawMinusOne} onBlur={formik.handleBlur} />
                                <label htmlFor="rawMinusOne">Balance à plateau - 1 boule</label>
                            </span>
                        </div>
                        {formik.submitCount > 0 && formik.errors.rawMinusOne && (
                            <small id="username-help" className="p-error">
                                {formik.errors.rawMinusOne}
                            </small>
                        )}
                    </div>
                    <div className="field col-12 lg:col-6">
                        <div className="p-inputgroup">
                            <span className="p-float-label p-input-icon-left">
                                <InputNumber id="rawFull" name="rawFull" allowEmpty={true} onValueChange={(e) => formik.setFieldValue('rawFull', e.value)} value={formik.values.rawFull} onBlur={formik.handleBlur} />
                                <label htmlFor="rawFull">Balance à plateau plein</label>
                            </span>
                        </div>
                        {formik.submitCount > 0 && formik.errors.rawFull && (
                            <small id="username-help" className="p-error">
                                {formik.errors.rawFull}
                            </small>
                        )}
                    </div>
                    <div className="field col-12 lg:col-6">
                        <div className="p-inputgroup">
                            <span className="p-float-label p-input-icon-left">
                                <InputNumber id="rawPlusOne" name="rawPlusOne" allowEmpty={true} onValueChange={(e) => formik.setFieldValue('rawPlusOne', e.value)} value={formik.values.rawPlusOne} onBlur={formik.handleBlur} />
                                <label htmlFor="rawPlusOne">Balance à plateau plus 1 boule</label>
                            </span>
                        </div>
                        {formik.submitCount > 0 && formik.errors.rawPlusOne && (
                            <small id="username-help" className="p-error">
                                {formik.errors.rawPlusOne}
                            </small>
                        )}
                    </div>
                    <div className="field col-12">
                        <Fieldset legend="Direction">
                            <div className="grid">
                                <div className="col-12 md:col-3">
                                    <div className="field-radiobutton">
                                        <RadioButton
                                            inputId="direction1"
                                            name="direction"
                                            value="left"
                                            checked={formik.values.direction === "left"}
                                            onChange={(e) => formik.setFieldValue('direction', e.value)}
                                        />
                                        <label htmlFor="direction1">Gauche</label>
                                    </div>
                                </div>
                                <div className="col-12 md:col-3">
                                    <div className="field-radiobutton">
                                        <RadioButton
                                            inputId="direction2"
                                            name="direction"
                                            value="right"
                                            checked={formik.values.direction === "right"}
                                            onChange={(e) => formik.setFieldValue('direction', e.value)}
                                        />
                                        <label htmlFor="direction2">Droite</label>
                                    </div>
                                </div>
                                <div className="col-12 md:col-3">
                                    {/*<div className="field-radiobutton">
                                        <RadioButton
                                            inputId="direction3"
                                            name="direction"
                                            value="top"
                                            checked={formik.values.direction === "top"}
                                            onChange={(e) => formik.setFieldValue('direction', e.value)}
                                        />
                                        <label htmlFor="direction3">Haut</label>
                                    </div>*/}
                                </div>
                                <div className="col-12 md:col-3">
                                    {/*<div className="field-radiobutton">
                                        <RadioButton
                                            inputId="direction4"
                                            name="direction"
                                            value="bottom"
                                            checked={formik.values.direction === "bottom"}
                                            onChange={(e) => formik.setFieldValue('direction', e.value)}
                                        />
                                        <label htmlFor="direction4">Bas</label>
                                    </div>*/}
                                </div>
                            </div>
                        </Fieldset>
                        {formik.submitCount > 0 && formik.errors.direction && (
                            <small id="username-help" className="p-error">
                                {formik.errors.direction}
                            </small>
                        )}
                    </div>
                </div>
                {loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>}
                <div className="grid">
                    <div className='col-12 md:col-6'></div>
                    <div className="col-12 md:col-3">
                        <Button type="button" outlined severity="danger" className="w-full" label="Annuler" icon="pi pi-times" onClick={() => onHide()} />
                    </div>
                    <div className="col-12 md:col-3">
                        <Button type="submit" className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
