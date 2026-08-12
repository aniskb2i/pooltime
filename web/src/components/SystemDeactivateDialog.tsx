'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { BlockingSession, System } from '@/types/app';
import useApi from '@/useApi';
import moment from 'moment';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dialog } from 'primereact/dialog';
import { Message } from 'primereact/message';
import { RadioButton } from 'primereact/radiobutton';
import React, { useContext, useState } from 'react';
import { mutate } from 'swr';

export default function SystemDeactivateDialog({ system, visible, onHide, mutateKey }: { system: System, visible: boolean, onHide: () => void, mutateKey: string }) {
    const [retire, setRetire] = useState(false);
    const [loading, setLoading] = useState(false);
    const [blockingSessions, setBlockingSessions] = useState<BlockingSession[] | null>(null);
    const [interactionInProgress, setInteractionInProgress] = useState(false);
    const [conflictMessage, setConflictMessage] = useState<string | null>(null);
    const { patchData } = useApi();
    const { toast } = useContext(LayoutContext);

    const close = () => {
        setBlockingSessions(null);
        setConflictMessage(null);
        setInteractionInProgress(false);
        setRetire(false);
        onHide();
    };

    const deactivate = (force: boolean) => {
        setLoading(true);
        setConflictMessage(null);
        patchData(`/systems/${system.id}/deactivate`, { retire, force }, {})
            .then((res) => {
                mutate(mutateKey);
                toast.current?.show({
                    severity: 'success',
                    summary: 'Succès',
                    detail: res.data?.message || "Meuble désactivé",
                    life: 4000
                });
                close();
            })
            .catch((error) => {
                const status = error?.response?.status;
                const data = error?.response?.data;
                // 409 ACTIVE_SESSIONS: refus documenté, on affiche ce qui bloque plutôt qu'une erreur
                if (status === 409 && data?.code === 'ACTIVE_SESSIONS') {
                    setBlockingSessions(data.sessions || []);
                    setInteractionInProgress(!!data.interactionInProgress);
                    setConflictMessage(data.message);
                } else {
                    toast.current?.show({
                        severity: 'error',
                        summary: 'Erreur',
                        detail: data?.message || "Echec de la désactivation",
                        life: 5000
                    });
                }
            })
            .finally(() => setLoading(false));
    };

    return (
        <Dialog
            visible={visible}
            header={`Mettre le meuble ${system.code} hors exploitation`}
            onHide={close}
            style={{ width: '45vw' }}
            breakpoints={{ '960px': '90vw' }}
            closable={!loading}
        >
            <div className="flex flex-column gap-3">
                <Message
                    severity="info"
                    className="w-full"
                    text="Aucune donnée n'est supprimée : casiers, parties et paiements restent en base et continuent d'alimenter l'historique et les rapports."
                />

                <div className="flex align-items-start gap-2">
                    <RadioButton inputId="hors-service" name="mode" checked={!retire} onChange={() => setRetire(false)} />
                    <label htmlFor="hors-service" className="cursor-pointer">
                        <div className="font-medium">Hors service (réversible)</div>
                        <small className="text-color-secondary">
                            Le meuble cesse toute activité mais reste réactivable. Pour une panne ou une intervention.
                        </small>
                    </label>
                </div>

                <div className="flex align-items-start gap-2">
                    <RadioButton inputId="retrait" name="mode" checked={retire} onChange={() => setRetire(true)} />
                    <label htmlFor="retrait" className="cursor-pointer">
                        <div className="font-medium">Retrait définitif</div>
                        <small className="text-color-secondary">
                            Le meuble est retiré du parc et disparait des écrans d&apos;exploitation. Son historique reste consultable.
                        </small>
                    </label>
                </div>

                <div className="text-color-secondary text-sm">
                    Un écran « Hors service » est envoyé au dispositif, puis le serveur se désabonne de ses topics MQTT.
                </div>

                {conflictMessage && (
                    <>
                        <Message severity="warn" className="w-full" text={conflictMessage} />
                        {blockingSessions && blockingSessions.length > 0 && (
                            <DataTable value={blockingSessions} size="small" className="mt-2">
                                <Column field="id" header="Partie" style={{ width: '6rem' }} />
                                <Column field="lockerCode" header="Casier" style={{ width: '6rem' }} />
                                <Column field="status" header="Statut" />
                                <Column
                                    header="Début"
                                    body={(row: BlockingSession) => row.startDatetime ? moment(row.startDatetime).format('DD/MM/YYYY HH:mm') : '—'}
                                />
                            </DataTable>
                        )}
                        {interactionInProgress && (
                            <Message severity="warn" className="w-full" text="Un client est en cours d'interaction sur le dispositif." />
                        )}
                        <Message
                            severity="error"
                            className="w-full"
                            text="Forcer la désactivation laissera ces parties non clôturées. Les cautions Stripe non capturées devront être traitées manuellement depuis le tableau de bord Stripe."
                        />
                    </>
                )}
            </div>

            <div className="grid justify-content-end mt-4">
                <div className="col-12 md:col-4">
                    <Button type="button" outlined className="w-full" label="Annuler" icon="pi pi-times" onClick={close} disabled={loading} />
                </div>
                {blockingSessions ? (
                    <div className="col-12 md:col-5">
                        <Button
                            type="button"
                            severity="danger"
                            className="w-full"
                            label="Forcer la désactivation"
                            icon="pi pi-exclamation-triangle"
                            loading={loading}
                            onClick={() => deactivate(true)}
                        />
                    </div>
                ) : (
                    <div className="col-12 md:col-5">
                        <Button
                            type="button"
                            severity={retire ? 'danger' : 'warning'}
                            className="w-full"
                            label={retire ? "Retirer définitivement" : "Mettre hors service"}
                            icon="pi pi-power-off"
                            loading={loading}
                            onClick={() => deactivate(false)}
                        />
                    </div>
                )}
            </div>
        </Dialog>
    );
}
