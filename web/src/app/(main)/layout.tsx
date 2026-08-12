import { Metadata } from 'next';
import Layout from '../../layout/layout';
import { SessionProvider } from 'next-auth/react';
import { auth } from '@/auth';

interface MainLayoutProps {
    children: React.ReactNode;
}

export const metadata: Metadata = {
    title: 'Pooltime',
    description: 'Application web de gestion de jeux billard.',
    robots: { index: false, follow: false },
    viewport: { initialScale: 1, width: 'device-width' },
    icons: {
        icon: '/favicon.ico'
    }
};

export default async function MainLayout({ children }: MainLayoutProps) {
    const session = await auth();
    console.log("session", session);
    return (
        <SessionProvider session={session}>
            <Layout>{children}</Layout>
        </SessionProvider>
    );
}
