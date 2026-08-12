import useApi from '@/useApi';
import React from 'react'
import Counters from './Counters';
import LockerUseChart from './LockerUseChart';

export default function Graphics() {
    const { fetchData } = useApi();
    const { data: sessionsByLocker, isLoading: loadingSessionsByLocker } = fetchData('/reports/statistics?req=sessions_by_locker', {});
    const { data: durationsByLocker, isLoading: loadingDurationsByLocker } = fetchData('/reports/statistics?req=durations_by_locker', {});
    const { data: occupancyRate } = fetchData('/reports/statistics?req=occupancy_rate', {});
    const { data: dailyIncomes } = fetchData('/reports/statistics?req=daily_income', {});
    const { data: topCustomers, isLoading: loadingTopCustomers } = fetchData('/reports/statistics?req=top_customers', {});
    return (
        <div className="grid">
            <Counters />
            <div className="col-12 md:col-12 xl:col-6 mt-2">
                <div className="card">
                    <h5>Répartition des sessions par casier</h5>
                    {sessionsByLocker && durationsByLocker && <LockerUseChart sessionsData={sessionsByLocker} timeData={durationsByLocker} />}
                </div>
            </div>
            {/*<div className="col-12 md:col-12 xl:col-6 mt-2">
                <div className="card">
                    <h5>Daily pool tables occupancy rate</h5>
                    {occupancyRate && <LockerUseRateChart data={occupancyRate} />}
                </div>
            </div>
            <div className="col-12 md:col-12 xl:col-6 mt-2">
                <div className="card h-full">
                    <h5>Daily Income</h5>
                    {dailyIncomes && <DailyIncomeChart data={dailyIncomes} />}
                </div>
            </div>
            <div className="col-12 md:col-12 xl:col-6 mt-2">
                <div className="card h-full">
                    <h5>Top 10 customers</h5>
                    <DataTable value={topCustomers} loading={loadingTopCustomers}>
                        <Column header="Email" field='email' />
                        <Column header="Total time played (minutes)" field='totalTimePlayed' align="center" />
                    </DataTable>
                </div>
            </div>*/}
        </div>
    )
}
