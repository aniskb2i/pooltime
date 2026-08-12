import useApi from '@/useApi';
import { IconName } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useSession } from 'next-auth/react';
import React from 'react'

export default function Counters() {
    const { fetchData } = useApi();
    const { data: counters, error, isLoading } = fetchData('/reports/counters', {}, { refreshInterval: 5000 });
    const { data: session } = useSession();
    return (
        <>
            {
                session?.user?.role && counters && counters.map((data: any, index: number) => (
                    <div className={session?.user?.role === 'SUPERVISOR' ? 'col-12 md:col-6 lg:col-4' : 'col-12 md:col-6 lg:col-3'} key={index}>
                        <div className="card flex flex-column" style={{ backgroundColor: 'steelblue' }}>
                            <div className="flex align-items-start">
                                <h3 className="m-0 text-white">{data.label}</h3>
                            </div>
                            <div className="flex justify-content-between mt-6 flex-wrap">
                                <div className="flex flex-column justify-content-center">
                                    <h1 className="mb-1 text-5xl text-white">{data.value}</h1>
                                </div>
                                <div className="flex align-items-end">
                                    <FontAwesomeIcon icon={['fas', data.icon as IconName]} size="4x" style={{ color: 'gainsboro' }} />
                                </div>
                            </div>
                        </div>
                    </div>
                ))
            }
        </>
    )
}
