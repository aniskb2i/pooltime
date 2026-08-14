'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { Account, System } from '@/types/app';
import useApi from '@/useApi';
import { useFormik } from 'formik';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Dropdown } from 'primereact/dropdown';
import { InputNumber } from 'primereact/inputnumber';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { ProgressBar } from 'primereact/progressbar';
import { TabPanel, TabView } from 'primereact/tabview';
import React, { useContext, useState } from 'react';
import { mutate } from 'swr';
import * as Yup from 'yup';

const SESSION_START_MODES = [
    { label: "Écran tactile", value: 'screen_touch' },
    { label: "Boutons physiques", value: 'buttons' }
];

const BUTTONS_ORDERS = [
    { label: "Valider / Annuler", value: 'ok_cancel' },
    { label: "Annuler / Valider", value: 'cancel_ok' }
];

const CONTROLLER_VERSIONS = [
    { label: "Version 1 — {action, value}", value: 1 },
    { label: "Version 2 — {gache}", value: 2 }
];

const PROTOCOLS = [
    { label: "Legacy — un topic unique par entité", value: 'legacy' },
    { label: "NextPool — <base>/action et <base>/event", value: 'nextpool' }
];

export default function SystemForm({ system, visible, onHide, mutateKey }: { system: System, visible: boolean, onHide: () => void, mutateKey: string }) {
    const [loading, setLoading] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const { fetchData, postData, patchData } = useApi();
    const { toast } = useContext(LayoutContext);
    const { data: accounts } = fetchData('/accounts', {});
    const isEdition = !!system.id;

    const formik = useFormik<System>({
        initialValues: {
            code: system.code || '',
            establishmentName: system.establishmentName || '',
            terminalId: system.terminalId || '',
            deviceTopic: system.deviceTopic || '',
            accountId: system.accountId || system.account?.id,
            address: system.address || '',
            telephone: system.telephone || '',
            email: system.email || '',
            sessionStartMode: system.sessionStartMode || 'screen_touch',
            buttonsOrder: system.buttonsOrder || 'ok_cancel',
            controllerSoftwareVersion: system.controllerSoftwareVersion || 2,
            protocol: system.protocol || 'legacy',
            reservedAmountValue: system.reservedAmountValue,
            unitAmountValue: system.unitAmountValue,
            minAmountValue: system.minAmountValue,
            sessionMinDuration: system.sessionMinDuration,
            sessionMaxDuration: system.sessionMaxDuration,
            preSessionDelay: system.preSessionDelay,
            postSessionDelay: system.postSessionDelay,
            enableSessions: system.enableSessions ?? true,
            enableCapture: system.enableCapture ?? true
        },
        enableReinitialize: true,
        validationSchema: Yup.object().shape({
            code: Yup.string().required("Champ obligatoire"),
            establishmentName: Yup.string().required("Champ obligatoire"),
            terminalId: Yup.string().required("Champ obligatoire"),
            deviceTopic: Yup.string().required("Champ obligatoire"),
            // Le compte client fixe la clé Stripe utilisée: il ne peut plus changer après création
            accountId: isEdition ? Yup.number().nullable() : Yup.number().required("Champ obligatoire"),
            email: Yup.string().email("Adresse email invalide").nullable()
        }),
        onSubmit: (values) => handleSubmit(values)
    });

    const handleSubmit = (values: System) => {
        setLoading(true);
        setServerError(null);
        // En modification, le compte client et l'identification technique ne sont pas renvoyés:
        // changer le terminal ou le topic d'un meuble en service casserait la résolution MQTT.
        const payload: System = isEdition
            ? {
                establishmentName: values.establishmentName,
                address: values.address,
                telephone: values.telephone,
                email: values.email,
                sessionStartMode: values.sessionStartMode,
                buttonsOrder: values.buttonsOrder,
                controllerSoftwareVersion: values.controllerSoftwareVersion,
                protocol: values.protocol,
                reservedAmountValue: values.reservedAmountValue,
                unitAmountValue: values.unitAmountValue,
                minAmountValue: values.minAmountValue,
                sessionMinDuration: values.sessionMinDuration,
                sessionMaxDuration: values.sessionMaxDuration,
                preSessionDelay: values.preSessionDelay,
                postSessionDelay: values.postSessionDelay,
                enableSessions: values.enableSessions,
                enableCapture: values.enableCapture
            }
            : values;

        const request = isEdition
            ? patchData(`/systems/${system.id}`, payload, {})
            : postData('/systems', payload, {});

        request
            .then(() => {
                mutate(mutateKey);
                toast.current?.show({
                    severity: 'success',
                    summary: 'Succès',
                    detail: isEdition ? "Meuble mis à jour avec succès" : "Meuble créé avec succès",
                    life: 3000
                });
                onHide();
            })
            .catch((error) => {
                const message = error?.response?.data?.message || "Echec de l'enregistrement du meuble";
                setServerError(message);
                toast.current?.show({ severity: 'error', summary: 'Erreur', detail: message, life: 5000 });
            })
            .finally(() => setLoading(false));
    };

    const fieldError = (field: keyof System) =>
        formik.submitCount > 0 && formik.errors[field] ? (
            <small className="p-error">{formik.errors[field]?.toString()}</small>
        ) : null;

    return (
        <Dialog
            visible={visible}
            header={isEdition ? `Modification du meuble ${system.code}` : "Nouveau meuble"}
            onHide={onHide}
            style={{ width: '55vw' }}
            breakpoints={{ '960px': '90vw' }}
            closable={false}
        >
            <form className="mt-2" onSubmit={formik.handleSubmit}>
                {serverError && <Message severity="error" text={serverError} className="w-full mb-3" />}
                <TabView>
                    <TabPanel header="Identification">
                        <div className="grid p-fluid">
                            <div className="field col-12 md:col-6">
                                <label htmlFor="code">Code du meuble <span className="required">*</span></label>
                                <InputText id="code" name="code" value={formik.values.code} onChange={formik.handleChange} disabled={isEdition} />
                                {isEdition && <small className="text-color-secondary">Non modifiable après création.</small>}
                                {fieldError('code')}
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="establishmentName">Nom de l&apos;établissement <span className="required">*</span></label>
                                <InputText id="establishmentName" name="establishmentName" value={formik.values.establishmentName} onChange={formik.handleChange} />
                                {fieldError('establishmentName')}
                            </div>
                            <div className="field col-12">
                                <label htmlFor="accountId">Compte client <span className="required">*</span></label>
                                <Dropdown
                                    id="accountId"
                                    name="accountId"
                                    value={formik.values.accountId}
                                    options={(accounts || []).map((account: Account) => ({ label: account.companyName, value: account.id }))}
                                    onChange={formik.handleChange}
                                    placeholder="Sélectionner un compte client"
                                    disabled={isEdition}
                                />
                                {isEdition
                                    ? <small className="text-color-secondary">Non modifiable : l&apos;historique des parties et des paiements est rattaché à ce compte.</small>
                                    : <small className="text-color-secondary">Détermine la clé Stripe utilisée pour les paiements de ce meuble.</small>}
                                {fieldError('accountId')}
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="terminalId">Identifiant du terminal Stripe <span className="required">*</span></label>
                                <InputText id="terminalId" name="terminalId" value={formik.values.terminalId} onChange={formik.handleChange} disabled={isEdition} placeholder="tmr_..." />
                                {fieldError('terminalId')}
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="deviceTopic">Topic MQTT du dispositif <span className="required">*</span></label>
                                <InputText id="deviceTopic" name="deviceTopic" value={formik.values.deviceTopic} onChange={formik.handleChange} disabled={isEdition} />
                                {isEdition && <small className="text-color-secondary">Terminal et topic non modifiables : les messages en vol seraient perdus.</small>}
                                {fieldError('deviceTopic')}
                            </div>
                            <div className="field col-12">
                                <label htmlFor="address">Adresse</label>
                                <InputText id="address" name="address" value={formik.values.address} onChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="telephone">Téléphone</label>
                                <InputText id="telephone" name="telephone" value={formik.values.telephone} onChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="email">Email</label>
                                <InputText id="email" name="email" value={formik.values.email} onChange={formik.handleChange} />
                                {fieldError('email')}
                            </div>
                        </div>
                    </TabPanel>

                    <TabPanel header="Dispositif">
                        <div className="grid p-fluid">
                            <div className="field col-12">
                                <label htmlFor="protocol">Protocole MQTT</label>
                                <Dropdown id="protocol" name="protocol" value={formik.values.protocol} options={PROTOCOLS} onChange={formik.handleChange} />
                                <small className="text-color-secondary">
                                    En mode NextPool, les topics saisis dans l&apos;onglet Identification sont des <b>bases</b> :
                                    le serveur publie sur <code>&lt;base&gt;/action</code> et écoute <code>&lt;base&gt;/event</code>.
                                    En mode Legacy, la valeur est utilisée telle quelle dans les deux sens.
                                </small>
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="sessionStartMode">Mode de démarrage d&apos;une partie</label>
                                <Dropdown id="sessionStartMode" name="sessionStartMode" value={formik.values.sessionStartMode} options={SESSION_START_MODES} onChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="buttonsOrder">Ordre des boutons</label>
                                <Dropdown id="buttonsOrder" name="buttonsOrder" value={formik.values.buttonsOrder} options={BUTTONS_ORDERS} onChange={formik.handleChange} disabled={formik.values.sessionStartMode !== 'buttons'} />
                                <small className="text-color-secondary">Utilisé uniquement en mode boutons physiques.</small>
                            </div>
                            <div className="field col-12">
                                <label htmlFor="controllerSoftwareVersion">Version du logiciel des contrôleurs</label>
                                <Dropdown id="controllerSoftwareVersion" name="controllerSoftwareVersion" value={formik.values.controllerSoftwareVersion} options={CONTROLLER_VERSIONS} onChange={formik.handleChange} />
                                <small className="text-color-secondary">Détermine la trame d&apos;ouverture envoyée aux casiers. À vérifier sur le matériel installé.</small>
                            </div>
                        </div>
                    </TabPanel>

                    <TabPanel header="Tarification">
                        <div className="grid p-fluid">
                            <div className="field col-12 md:col-4">
                                <label htmlFor="reservedAmountValue">Caution (&euro;)</label>
                                <InputNumber id="reservedAmountValue" name="reservedAmountValue" value={formik.values.reservedAmountValue} onValueChange={formik.handleChange} mode="decimal" minFractionDigits={0} maxFractionDigits={2} />
                            </div>
                            <div className="field col-12 md:col-4">
                                <label htmlFor="unitAmountValue">Prix horaire (&euro;)</label>
                                <InputNumber id="unitAmountValue" name="unitAmountValue" value={formik.values.unitAmountValue} onValueChange={formik.handleChange} mode="decimal" minFractionDigits={0} maxFractionDigits={2} />
                            </div>
                            <div className="field col-12 md:col-4">
                                <label htmlFor="minAmountValue">Minimum facturable (&euro;)</label>
                                <InputNumber id="minAmountValue" name="minAmountValue" value={formik.values.minAmountValue} onValueChange={formik.handleChange} mode="decimal" minFractionDigits={0} maxFractionDigits={2} />
                            </div>
                            <div className="field col-12 md:col-3">
                                <label htmlFor="sessionMinDuration">Durée min. (min)</label>
                                <InputNumber id="sessionMinDuration" name="sessionMinDuration" value={formik.values.sessionMinDuration} onValueChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-3">
                                <label htmlFor="sessionMaxDuration">Durée max. (min)</label>
                                <InputNumber id="sessionMaxDuration" name="sessionMaxDuration" value={formik.values.sessionMaxDuration} onValueChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-3">
                                <label htmlFor="preSessionDelay">Délai avant partie (min)</label>
                                <InputNumber id="preSessionDelay" name="preSessionDelay" value={formik.values.preSessionDelay} onValueChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-3">
                                <label htmlFor="postSessionDelay">Délai après partie (min)</label>
                                <InputNumber id="postSessionDelay" name="postSessionDelay" value={formik.values.postSessionDelay} onValueChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="enableSessions" className="block mb-2">Lancement des parties autorisé</label>
                                <InputSwitch id="enableSessions" name="enableSessions" checked={formik.values.enableSessions === true} onChange={formik.handleChange} />
                            </div>
                            <div className="field col-12 md:col-6">
                                <label htmlFor="enableCapture" className="block mb-2">Capture des paiements activée</label>
                                <InputSwitch id="enableCapture" name="enableCapture" checked={formik.values.enableCapture === true} onChange={formik.handleChange} />
                            </div>
                        </div>
                    </TabPanel>
                </TabView>

                {loading && <ProgressBar mode="indeterminate" style={{ height: '6px' }} />}
                <div className="grid justify-content-end mt-3">
                    <div className="col-6 md:col-3">
                        <Button type="button" outlined severity="danger" className="w-full" label="Annuler" icon="pi pi-times" onClick={onHide} disabled={loading} />
                    </div>
                    <div className="col-6 md:col-3">
                        <Button type="submit" className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
