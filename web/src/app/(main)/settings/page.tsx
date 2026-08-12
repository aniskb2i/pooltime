'use client';
import SystemSettings from '@/components/SystemSettings';
import useApi from '@/useApi';
import { useEffect, useState } from 'react';

export default function Settings() {
    const { fetchData } = useApi();
    const { data: systems, isLoading } = fetchData('/systems', {});
    const [selectedSystem, setSelectedSystem] = useState<any>(null);


    useEffect(() => {
        if (systems && systems.length > 0)
            setSelectedSystem(systems[0])
    }, [systems]);

    return (
        isLoading ? <div>Loading...</div> :
            (
                systems &&
                <div className="grid">
                    {
                        systems.length > 1 &&
                        <div className="col-2">
                            <div className="card h-full">
                                <div className="text-900 text-xl font-semibold mb-3">Etablissements</div>
                                <ul className="list-none p-0 m-0">
                                    {
                                        systems.map((system: any, index: number) => (
                                            <li
                                                key={index}
                                                className="p-3 mb-3 flex align-items-center justify-content-between cursor-pointer border-round bg-indigo-50 text-indigo-900"
                                                onClick={() => setSelectedSystem(system)}
                                            >
                                                <div className="flex align-items-center">
                                                    <i className="pi pi-image text-2xl mr-3"></i>
                                                    <span className="ext-lg font-medium">{system.establishmentName}</span>
                                                </div>
                                                <span className="text-lg font-bold"></span>
                                            </li>
                                        ))
                                    }
                                </ul>
                            </div>
                        </div>
                    }
                    <div className={systems.length > 1 ? 'col-12 lg:col-10' : 'col-12'}>
                        <div className="card">
                            <h5>{selectedSystem && selectedSystem.establishmentName}</h5>
                            {
                                selectedSystem && <SystemSettings systemId={selectedSystem.id} loading={isLoading} />
                            }
                        </div>
                    </div>
                </div>
            )
    )
}
