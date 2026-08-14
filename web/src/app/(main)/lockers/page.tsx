'use client';
import React, { useState } from 'react';
import useApi from '@/useApi';
import Lockers from '@/components/Lockers';
import ControllerForm from '@/components/ControllerForm';
import { TabPanel, TabView } from 'primereact/tabview';
import { Fieldset } from 'primereact/fieldset';
import { Button } from 'primereact/button';
import { Message } from 'primereact/message';
import { Controller, System } from '@/types/app';
import { useSession } from 'next-auth/react';

const MUTATE_KEY = '/systems';

export default function LockersPage() {
    const { data: session } = useSession();
    const { fetchData } = useApi();
    const { data, isLoading } = fetchData(MUTATE_KEY, {}, { revalidateOnFocus: true, refreshInterval: 500 });
    const [newControllerSystem, setNewControllerSystem] = useState<System | null>(null);
    // Contrôleur en cours de modification, avec son meuble: le formulaire a besoin des deux pour
    // construire l'URL /systems/:id/controllers/:controllerId.
    const [editedController, setEditedController] = useState<{ system: System, controller: Controller } | null>(null);
    const isSuperAdmin = session?.user?.role === 'SUPER_ADMIN';

    return (
        <>
            <div className="grid">
                <div className="col-12">
                    <div className="card">
                        <h5>Casiers</h5>
                        <TabView>
                            {
                                session && data &&
                                data.map((system: System, index: number) => {
                                    const controllers: Controller[] = system.controllers || [];
                                    return (
                                        <TabPanel key={index} header={system.code}>
                                            {
                                                // Les casiers s'accrochent à un contrôleur: sans contrôleur, il n'y a
                                                // nulle part où les créer. L'onglet doit le dire plutôt que rester vide.
                                                controllers.length === 0 ? (
                                                    <div className="flex flex-column gap-3">
                                                        <Message
                                                            severity="warn"
                                                            className="w-full justify-content-start"
                                                            text="Ce meuble n'a aucun contrôleur. Les casiers étant rattachés à un contrôleur, il faut en créer un avant de pouvoir en ajouter."
                                                        />
                                                        {isSuperAdmin && (
                                                            <div>
                                                                <Button
                                                                    label="Ajouter un contrôleur"
                                                                    icon="pi pi-plus"
                                                                    onClick={() => setNewControllerSystem(system)}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                ) : isSuperAdmin ? (
                                                    <>
                                                        {controllers.map((controller: Controller, index: number) => (
                                                            <Fieldset
                                                                key={index}
                                                                className="mb-3"
                                                                legend={
                                                                    <span className="flex align-items-center gap-3">
                                                                        {`Contrôleur ${controller.id} — ${controller.controllerTopic || ''}`}
                                                                        <Button
                                                                            icon="pi pi-pen-to-square"
                                                                            rounded
                                                                            text
                                                                            tooltip="Modifier le topic et le mappage des canaux"
                                                                            tooltipOptions={{ position: 'top' }}
                                                                            onClick={() => setEditedController({ system, controller })}
                                                                        />
                                                                    </span>
                                                                }
                                                            >
                                                                <Lockers
                                                                    lockers={controller.lockers}
                                                                    controller={controller}
                                                                    loading={isLoading}
                                                                    mutateLink={MUTATE_KEY}
                                                                />
                                                            </Fieldset>
                                                        ))}
                                                        <Button
                                                            label="Ajouter un contrôleur"
                                                            icon="pi pi-plus"
                                                            outlined
                                                            onClick={() => setNewControllerSystem(system)}
                                                        />
                                                    </>
                                                ) : (
                                                    <Lockers
                                                        lockers={controllers.flatMap((controller: Controller) => controller.lockers)}
                                                        loading={isLoading}
                                                        mutateLink={MUTATE_KEY}
                                                    />
                                                )
                                            }
                                        </TabPanel>
                                    );
                                })
                            }
                        </TabView>
                    </div>
                </div>
            </div>
            {newControllerSystem && (
                <ControllerForm
                    system={newControllerSystem}
                    visible={!!newControllerSystem}
                    onHide={() => setNewControllerSystem(null)}
                    mutateKey={MUTATE_KEY}
                />
            )}
            {editedController && (
                <ControllerForm
                    system={editedController.system}
                    controller={editedController.controller}
                    visible={!!editedController}
                    onHide={() => setEditedController(null)}
                    mutateKey={MUTATE_KEY}
                />
            )}
        </>
    );
}
