'use client';
import SystemDeactivateDialog from '@/components/SystemDeactivateDialog';
import SystemForm from '@/components/SystemForm';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { System } from '@/types/app';
import useApi from '@/useApi';
import moment from 'moment';
import { useSession } from 'next-auth/react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { confirmDialog } from 'primereact/confirmdialog';
import { DataTable } from 'primereact/datatable';
import { InputText } from 'primereact/inputtext';
import { Message } from 'primereact/message';
import { Tag } from 'primereact/tag';
import React, { useContext, useState } from 'react';
import { mutate } from 'swr';

const MUTATE_KEY = '/systems?includeDisabled=true';

export default function SystemsPage() {
    const { data: session } = useSession();
    const { fetchData, patchData } = useApi();
    const { data, isLoading } = fetchData(MUTATE_KEY, {});
    const { toast } = useContext(LayoutContext);
    const [editedSystem, setEditedSystem] = useState<System | null>(null);
    const [deactivatedSystem, setDeactivatedSystem] = useState<System | null>(null);
    const [globalFilter, setGlobalFilter] = useState('');

    const isSuperAdmin = session?.user?.role === 'SUPER_ADMIN';
    const isRetired = (system: System) => system.status === 'retired';
    const isOperational = (system: System) => system.enabled !== false && !isRetired(system);

    const statusTag = (system: System) => {
        if (isRetired(system))
            return <Tag severity="danger" value="Retiré" icon="pi pi-ban" />;
        if (system.enabled === false)
            return <Tag severity="warning" value="Hors service" icon="pi pi-pause" />;
        return <Tag severity="success" value="En exploitation" icon="pi pi-check" />;
    };

    const activate = (system: System) => {
        confirmDialog({
            message: isRetired(system)
                ? `Le meuble ${system.code} a été retiré définitivement. Le remettre en exploitation le réabonnera à ses topics MQTT et le rendra à nouveau utilisable par les clients. Confirmer ?`
                : `Remettre le meuble ${system.code} en exploitation ?`,
            header: "Confirmation",
            icon: 'pi pi-exclamation-triangle',
            acceptLabel: "Confirmer",
            rejectLabel: "Annuler",
            accept: () => {
                patchData(`/systems/${system.id}/activate`, {}, {})
                    .then((res) => {
                        mutate(MUTATE_KEY);
                        toast.current?.show({ severity: 'success', summary: 'Succès', detail: res.data?.message || "Meuble réactivé", life: 4000 });
                    })
                    .catch((error) => {
                        toast.current?.show({
                            severity: 'error',
                            summary: 'Erreur',
                            detail: error?.response?.data?.message || "Echec de la réactivation",
                            life: 5000
                        });
                    });
            }
        });
    };

    const lockersCount = (system: System) =>
        (system.controllers || []).reduce((total, controller) => total + (controller.lockers?.length || 0), 0);

    const header = (
        <div className="flex flex-column md:flex-row md:justify-content-between gap-2">
            <Button icon="pi pi-plus" label="Ajouter un meuble" onClick={() => setEditedSystem({})} />
            <span className="p-input-icon-left">
                <i className="pi pi-search" />
                <InputText value={globalFilter} onChange={(e) => setGlobalFilter(e.target.value)} placeholder="Code, établissement, terminal…" />
            </span>
        </div>
    );

    const actionsBody = (system: System) => (
        <div className="flex gap-2 justify-content-end">
            <Button
                rounded
                outlined
                icon="pi pi-pencil"
                tooltip="Modifier"
                tooltipOptions={{ position: 'top' }}
                onClick={() => setEditedSystem(system)}
            />
            {isOperational(system) ? (
                <Button
                    rounded
                    outlined
                    severity="warning"
                    icon="pi pi-power-off"
                    tooltip="Mettre hors service ou retirer"
                    tooltipOptions={{ position: 'top' }}
                    onClick={() => setDeactivatedSystem(system)}
                />
            ) : (
                <Button
                    rounded
                    outlined
                    severity="success"
                    icon="pi pi-replay"
                    tooltip="Remettre en exploitation"
                    tooltipOptions={{ position: 'top' }}
                    onClick={() => activate(system)}
                />
            )}
        </div>
    );

    if (session && !isSuperAdmin)
        return <Message severity="error" className="w-full" text="Cette page est réservée aux super administrateurs." />;

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <h5>Meubles</h5>
                    <p className="text-color-secondary mt-0">
                        Un meuble remplacé se met hors service ou se retire : il n&apos;est jamais supprimé, sans quoi
                        l&apos;historique des parties et des paiements qui lui sont rattachés deviendrait inaccessible.
                    </p>
                    <DataTable
                        value={data || []}
                        loading={isLoading}
                        dataKey="id"
                        header={header}
                        globalFilter={globalFilter}
                        globalFilterFields={['code', 'establishmentName', 'terminalId', 'deviceTopic']}
                        paginator
                        rows={15}
                        emptyMessage="Aucun meuble"
                        rowClassName={(system: System) => (isOperational(system) ? '' : 'surface-100')}
                    >
                        <Column field="code" header="Code" sortable />
                        <Column field="establishmentName" header="Établissement" sortable />
                        <Column header="Compte client" body={(system: System) => system.account?.companyName || '—'} />
                        <Column header="Casiers" body={lockersCount} style={{ width: '7rem' }} />
                        <Column field="terminalId" header="Terminal" />
                        <Column header="État" body={statusTag} sortable sortField="status" style={{ width: '12rem' }} />
                        <Column
                            header="Retiré le"
                            body={(system: System) => (system.retiredAt ? moment(system.retiredAt).format('DD/MM/YYYY') : '—')}
                            style={{ width: '9rem' }}
                        />
                        <Column body={actionsBody} style={{ width: '9rem' }} />
                    </DataTable>
                </div>
            </div>

            {editedSystem && (
                <SystemForm
                    system={editedSystem}
                    visible={!!editedSystem}
                    onHide={() => setEditedSystem(null)}
                    mutateKey={MUTATE_KEY}
                />
            )}
            {deactivatedSystem && (
                <SystemDeactivateDialog
                    system={deactivatedSystem}
                    visible={!!deactivatedSystem}
                    onHide={() => setDeactivatedSystem(null)}
                    mutateKey={MUTATE_KEY}
                />
            )}
        </div>
    );
}
