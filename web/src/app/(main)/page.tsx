'use client';
import { useSession } from 'next-auth/react';
//import CurrentSessions from '@/components/CurrentSessions';
import Graphics from '@/components/dashboard/Graphics';
import { useEffect, useState } from 'react';
import { GameSession } from '@/types/app';
import { ApiService } from '@/api';
import CurrentSessions from '@/components/CurrentSessions';

function Dashboard() {
    const [sessions, setSessions] = useState<GameSession[] | null>(null);
    const [settings, setSettings] = useState<any>(null);
    const [loading, setLoading] = useState<boolean>(false);
    const { data: session } = useSession();
    const administrators = ['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN']

    useEffect(() => {
        if (session && session?.user?.role === 'SUPERVISOR') {
            Promise.all([
                ApiService.fetchData(`/systems/${session?.user?.systemId}`, { params: {} }),
                ApiService.fetchData('/game-sessions/current', { params: { system_id: session?.user?.systemId } })
            ]).then((res) => {
                console.log(res);
                setSettings(res[0].data);
                setSessions(res[1].data);
                setLoading(false);
            }).catch((error: any) => {
                console.log("Erreur", error.message);
            })
        }
    }, []);

    if (session?.user?.role && administrators.includes(session?.user?.role)) {
        return (
            <Graphics />
        )
    } else {
        return (
            session && session.user && session.user.systemId &&
            <CurrentSessions systemId={parseInt(session?.user?.systemId)} loading={loading} />
        )
    }
}

export default Dashboard;
