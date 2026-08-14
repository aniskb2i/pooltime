'use client';
import ControllerMappingEditor from '@/components/ControllerMappingEditor';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { Controller, System } from '@/types/app';
import useApi from '@/useApi';
import { useFormik } from 'formik';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { ProgressBar } from 'primereact/progressbar';
import React, { useContext, useState } from 'react';
import { mutate } from 'swr';
import * as Yup from 'yup';

type Mapping = { [channel: string]: number | null };

/**
 * Création et modification d'un contrôleur, mappages compris.
 *
 * Les deux opérations passent par `/systems/:id/controllers[...]` et non par `/controllers`: c'est
 * le seul chemin qui synchronise le cache mémoire du serveur, celui que les handlers MQTT
 * consultent. Un mappage enregistré ailleurs ne prendrait effet qu'au prochain redémarrage.
 */
export default function ControllerForm({ system, controller, visible, onHide, mutateKey }: {
    system: System,
    controller?: Controller | null,
    visible: boolean,
    onHide: () => void,
    mutateKey: string
}) {
    const [loading, setLoading] = useState(false);
    const [serverError, setServerError] = useState<string | null>(null);
    const [lockerMapping, setLockerMapping] = useState<Mapping>(controller?.lockerMapping || {});
    const [scaleMapping, setScaleMapping] = useState<Mapping>(controller?.scaleMapping || {});
    const [ledMapping, setLedMapping] = useState<Mapping>(controller?.ledMapping || {});
    const { postData, patchData } = useApi();
    const { toast } = useContext(LayoutContext);
    const isEdit = !!controller?.id;

    const formik = useFormik({
        initialValues: { controllerTopic: controller?.controllerTopic || '' },
        validationSchema: Yup.object().shape({
            controllerTopic: Yup.string().required("Champ obligatoire")
        }),
        onSubmit: (values) => {
            setLoading(true);
            setServerError(null);
            const payload = { ...values, lockerMapping, scaleMapping, ledMapping };
            const request = isEdit
                ? patchData(`/systems/${system.id}/controllers/${controller!.id}`, payload, {})
                : postData(`/systems/${system.id}/controllers`, payload, {});
            request
                .then(() => {
                    mutate(mutateKey);
                    toast.current?.show({
                        severity: 'success',
                        summary: 'Succès',
                        detail: isEdit
                            ? "Contrôleur modifié. Le mappage est pris en compte immédiatement."
                            : "Contrôleur ajouté. Vous pouvez maintenant y créer des casiers.",
                        life: 4000
                    });
                    onHide();
                })
                .catch((error) => {
                    const message = error?.response?.data?.message
                        || (isEdit ? "Echec de la modification du contrôleur" : "Echec de la création du contrôleur");
                    setServerError(message);
                })
                .finally(() => setLoading(false));
        }
    });

    return (
        <Dialog
            visible={visible}
            header={isEdit ? `Contrôleur ${controller!.id} — ${system.code}` : `Nouveau contrôleur — ${system.code}`}
            onHide={onHide}
            style={{ width: '60vw' }}
            breakpoints={{ '960px': '90vw' }}
            closable={!loading}
        >
            <form onSubmit={formik.handleSubmit}>
                {serverError && <Message severity="error" text={serverError} className="w-full mb-3" />}
                <div className="grid p-fluid">
                    <div className="field col-12">
                        <label htmlFor="controllerTopic">Topic MQTT du contrôleur <span className="required">*</span></label>
                        <InputText
                            id="controllerTopic"
                            name="controllerTopic"
                            value={formik.values.controllerTopic}
                            onChange={formik.handleChange}
                            autoFocus
                        />
                        <small className="text-color-secondary">
                            Doit correspondre exactement au topic configuré sur la carte électronique. Un topic déjà
                            utilisé par un autre meuble ou contrôleur est refusé.
                            {isEdit && " Le changer réabonne aussitôt le serveur au nouveau topic."}
                        </small>
                        {formik.submitCount > 0 && formik.errors.controllerTopic && (
                            <small className="p-error block">{formik.errors.controllerTopic}</small>
                        )}
                    </div>

                    <div className="col-12">
                        <Message
                            severity="info"
                            className="w-full justify-content-start"
                            text="Le mappage traduit les canaux de la carte en numéros de casier. Il n'est utilisé que par les meubles au protocole existant : un meuble NextPool indexe ses trames par numéro de casier et fait ce mappage à bord."
                        />
                    </div>

                    <ControllerMappingEditor
                        label="Casiers (contacts de porte)"
                        help="Canal de contact → numéro de casier."
                        value={lockerMapping}
                        onChange={setLockerMapping}
                    />
                    <ControllerMappingEditor
                        label="Balances"
                        help="Canal de cellule de pesée → numéro de casier."
                        value={scaleMapping}
                        onChange={setScaleMapping}
                    />
                    <ControllerMappingEditor
                        label="LEDs"
                        help="Canal de LED → numéro de casier."
                        value={ledMapping}
                        onChange={setLedMapping}
                    />
                </div>
                {loading && <ProgressBar mode="indeterminate" style={{ height: '6px' }} />}
                <div className="grid justify-content-end mt-3">
                    <div className="col-6 md:col-4">
                        <Button type="button" outlined severity="danger" className="w-full" label="Annuler" icon="pi pi-times" onClick={onHide} disabled={loading} />
                    </div>
                    <div className="col-6 md:col-4">
                        <Button type="submit" className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
