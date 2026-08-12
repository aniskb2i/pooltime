'use client';
import React, { useEffect, useState } from 'react';
import useApi from '@/useApi';
import Cards from '@/components/Cards';

export default function CardsList() {
    const { fetchData } = useApi();
    const { data: systems, isLoading } = fetchData('/systems', {});
    const [selectedSystem, setSelectedsystem] = useState<any>(null);
    const [loading, setLoading] = useState<boolean>(false);

    useEffect(() => {
        console.log(systems);
        if (systems && systems.length > 0)
            setSelectedsystem(systems[0])
    }, [systems]);

    return (
        <div className="grid">
            {
                systems && systems.length > 1 &&
                <div className="col-2">
                    <div className="card h-full">
                        <div className="text-900 text-xl font-semibold mb-3">Meubles</div>
                        <ul className="list-none p-0 m-0">
                            {
                                systems.map((system: any, index: number) => (
                                    <li
                                        key={index}
                                        className="p-3 mb-3 flex align-items-center justify-content-between cursor-pointer border-round bg-indigo-50 text-indigo-900"
                                        onClick={() => setSelectedsystem(system)}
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
            {
                systems &&
                <div className={systems.length > 1 ? 'col-12 lg:col-10' : 'col-12'}>
                    <div className='card'>
                        {
                            selectedSystem &&
                            <>
                                <h5>{selectedSystem.establishmentName}</h5>
                                <Cards systemId={selectedSystem.id} loading={loading} />
                            </>
                        }
                    </div>
                </div>
            }
        </div>
    )
}
