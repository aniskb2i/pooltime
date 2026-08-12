'use client';
import React from 'react';
import useApi from '@/useApi';
import Lockers from '@/components/Lockers';
import { TabPanel, TabView } from 'primereact/tabview';
import { Fieldset } from 'primereact/fieldset';
import { Controller } from '@/types/app';
import { useSession } from 'next-auth/react';

export default function LockersPage() {
    const { data: session } = useSession();
    const { fetchData, postData } = useApi();
    const { data, isLoading } = fetchData('/systems', {}, { revalidateOnFocus: true, refreshInterval: 500 });
    return (
        <>
            <div className="grid">
                <div className="col-12">
                    <div className="card">
                        <h5>Casiers</h5>
                        <TabView>
                            {
                                session && data &&
                                data.map((system: any, index: number) => (
                                    <TabPanel key={index} header={system.code}>
                                        {
                                            session?.user?.role === 'SUPER_ADMIN' ?
                                                system.controllers.map((controller: Controller, index: number) => (
                                                    <Fieldset key={index} className='mb-3'>
                                                        <Lockers lockers={controller.lockers} controller={controller} loading={isLoading} mutateLink="/systems" />
                                                    </Fieldset>
                                                )) :
                                                <Lockers lockers={system.controllers.flatMap((controller: Controller) => controller.lockers)} loading={isLoading} mutateLink="/systems" />
                                        }
                                    </TabPanel>
                                ))
                            }
                        </TabView>
                    </div>
                </div>
            </div>
        </>
    )
}
