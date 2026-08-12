'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import React, { useContext } from 'react'
import { mutate } from 'swr';
import { ProgressBar } from 'primereact/progressbar';
import { Button } from 'primereact/button';
import { Fieldset } from 'primereact/fieldset';
import { useSession } from 'next-auth/react';
import { InputSwitch } from 'primereact/inputswitch';
import { useFormik } from 'formik';
import useApi from '@/useApi';
import * as Yup from 'yup';
import { InputNumber } from 'primereact/inputnumber';

export default function SystemSettings({ systemId, loading }: { systemId: number, loading: boolean }) {
    const { fetchData, patchData } = useApi();
    const { data: systemSettings } = fetchData(`/systems/${systemId}`, {});
    const { toast } = useContext(LayoutContext);
    const formik = useFormik({
        initialValues: systemSettings ? {
            //establishmentName: systemSettings.establishmentName,
            reservedAmountValue: systemSettings.reservedAmountValue,
            unitAmountValue: systemSettings.unitAmountValue,
            minAmountValue: systemSettings.minAmountValue,
            sessionMinDuration: systemSettings.sessionMinDuration,
            sessionMaxDuration: systemSettings.sessionMaxDuration,
            preSessionDelay: systemSettings.preSessionDelay,
            postSessionDelay: systemSettings.postSessionDelay,
            enableCapture: systemSettings.enableCapture,
            enableSessions: systemSettings.enableSessions
        } : {
            //establishmentName: '',
            reservedAmountValue: '',
            unitAmountValue: '',
            minAmountValue: '',
            sessionMinDuration: '',
            sessionMaxDuration: '',
            preSessionDelay: '',
            postSessionDelay: '',
            enableCapture: false,
            enableSessions: false
        },
        enableReinitialize: true,
        validationSchema: Yup.object().shape({
            //establishmentName: Yup.string().required("Ce champ est obligatoire!"),
            //stripeSecretKey: Yup.string().required("Ce champ est obligatoire!"),
            //stripeApiVersion: Yup.string().required("Ce champ est obligatoire!"),
            //stripeApiBetaVersion: Yup.string().required("Ce champ est obligatoire!"),
            //mqttUrl: Yup.string().required("Ce champ est obligatoire!"),
            //mqttClientId: Yup.string().required("Ce champ est obligatoire!"),
            //mqttUsername: Yup.string().required("Ce champ est obligatoire!"),
            //mqttPassword: Yup.string().required("Ce champ est obligatoire!"),
            //mqttTopicPrefix: Yup.string().required("Ce champ est obligatoire!"),
            //mqttEventSuffix: Yup.string(),
            //mqttActionSuffix: Yup.string(),
            reservedAmountValue: Yup.string().required("Ce champ est obligatoire!"),
            unitAmountValue: Yup.string().required("Ce champ est obligatoire!"),
            minAmountValue: Yup.string().required("Ce champ est obligatoire!"),
            sessionMinDuration: Yup.string().required("Ce champ est obligatoire!"),
            sessionMaxDuration: Yup.string().required("Ce champ est obligatoire!"),
            preSessionDelay: Yup.string().required("Ce champ est obligatoire!"),
            postSessionDelay: Yup.string().required("Ce champ est obligatoire!"),
            enableCapture: Yup.boolean().required("Ce champ est obligatoire!"),
            enableSessions: Yup.boolean().required("Ce champ est obligatoire!")
        }),
        onSubmit: (values) => {
            handleSubmit(values);
        }
    });

    const handleSubmit = (formData: any) => {
        console.log(formData);
        patchData(`/systems/${systemId}`, formData, {})
            .then((res) => {
                if (res.data.errors && res.data.errors.length > 0) {
                    res.data.errors.forEach((error: any) => formik.setFieldError(error.field, error.message));
                } else {
                    mutate(`/systems/${systemId}`);
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Données mises à jour avec succès.', life: 3000 });
                }
            })
            .catch((error) => {
                toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Echec de mise à jour des données', life: 3000 });
            });
    };

    return (
        <Fieldset legend="Paramètres de tarification" className='h-full'>
            {formik.values &&
                <form className="flex flex-column gap-3 mt-2" onSubmit={formik.handleSubmit}>
                    <div className="grid p-fluid">
                        <div className='col-12'>
                            <table className='settings-table'>
                                <tbody>
                                    <tr>
                                        <th>Montant réservé <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="reservedAmountValue" name="reservedAmountValue" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.reservedAmountValue} />
                                                <span className="p-inputgroup-addon input-addon">&euro;</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.reservedAmountValue && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.reservedAmountValue.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Prix unitaire (par heure) <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="unitAmountValue" name="unitAmountValue" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.unitAmountValue} />
                                                <span className="p-inputgroup-addon input-addon">&euro;</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.unitAmountValue && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.unitAmountValue.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Montant minimal facturable <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="minAmountValue" name="minAmountValue" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.minAmountValue} />
                                                <span className="p-inputgroup-addon input-addon">&euro;</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.minAmountValue && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.minAmountValue.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Durée minimale d&apos;une partie <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="sessionMinDuration" name="sessionMinDuration" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.sessionMinDuration} />
                                                <span className="p-inputgroup-addon input-addon"> min(s) </span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.sessionMinDuration && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.sessionMinDuration.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Durée maximale d&apos;une partie <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="sessionMaxDuration" name="sessionMaxDuration" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.sessionMaxDuration} />
                                                <span className="p-inputgroup-addon input-addon">min(s)</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.sessionMaxDuration && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.sessionMaxDuration.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Delai avant début de partie <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="preSessionDelay" name="preSessionDelay" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.preSessionDelay} />
                                                <span className="p-inputgroup-addon input-addon">min(s)</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.preSessionDelay && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.preSessionDelay.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>delai après fin de partie <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <div className="p-inputgroup flex-1">
                                                <InputNumber id="postSessionDelay" name="postSessionDelay" className="p-inputtext-lg" onValueChange={formik.handleChange} value={formik.values.postSessionDelay} />
                                                <span className="p-inputgroup-addon input-addon">min(s)</span>
                                            </div>
                                            {formik.submitCount > 0 && formik.errors.postSessionDelay && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.postSessionDelay.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Activer la capture des paiements <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <InputSwitch id="enableCapture" name="enableCapture" onChange={formik.handleChange} checked={formik.values.enableCapture === true} />
                                            {formik.submitCount > 0 && formik.errors.enableCapture && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.enableCapture.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <th>Activer le lancement des sessions de jeux <span className='required'>*</span></th>
                                        <td className='p-fluid'>
                                            <span className="p-float-label p-input-icon-left">
                                                <InputSwitch id="enableSessions" name="enableSessions" onChange={formik.handleChange} checked={formik.values.enableSessions === true} />
                                                <label htmlFor="enableSessions" className='ml-3'></label>
                                            </span>
                                            {formik.submitCount > 0 && formik.errors.enableSessions && (
                                                <small id="username-help" className="p-error">
                                                    {formik.errors.enableSessions.toString()}
                                                </small>
                                            )}
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style={{ width: '70%' }}></td>
                                        <td><Button loading={loading} type="submit" severity='success' raised className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} /></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                    {/*loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>*/}
                </form>
            }
        </Fieldset>
    )
}
