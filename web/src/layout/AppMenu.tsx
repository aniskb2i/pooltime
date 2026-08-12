import AppSubMenu from './AppSubMenu';
import type { MenuModel } from '@/types';

const AppMenu = () => {
    const model: MenuModel[] = [
        {
            label: 'Tableau de board',
            icon: 'home',
            to: '/',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR']
            /*items: [
                {
                    label: 'Dashboard',
                    icon: 'pi pi-fw pi-home',
                    to: '/'
                }
            ]*/
        },
        {
            label: 'Comptes Clients',
            icon: 'building-user',
            to: '/accounts',
            roles: ['SUPER_ADMIN']
        },
        {
            label: 'Meubles',
            icon: 'cubes',
            to: '/systems',
            roles: ['SUPER_ADMIN']
        },
        {
            label: 'Parties en cours',
            icon: 'gamepad',
            to: '/sessions',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN']
        },
        {
            label: 'Mobiliers & Casiers',
            icon: 'table-cells-large',
            to: '/lockers',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR']
        },
        {
            label: 'Historique',
            icon: 'clock',
            to: '/history',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN']
        },
        /*{
            label: 'Clients',
            icon: 'user-group',
            to: '/customers'
        },*/
        {
            label: 'Cartes de fidelité',
            icon: 'credit-card',
            to: '/cards',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR']
        },
        {
            label: 'Méthodes de paiement',
            icon: 'money-bill-1',
            to: '/payment-methods',
            roles: ['SUPER_ADMIN']
        },
        {
            label: 'Utilisateurs',
            icon: 'user-shield',
            to: '/users',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN']
        },
        {
            label: 'Transactions stripe',
            icon: 'right-left',
            to: '/stripe/transactions',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN']
        },
        {
            label: 'Configurations',
            icon: 'cog',
            to: '/settings',
            roles: ['SUPER_ADMIN', 'ACCOUNT_ADMIN']
        }
    ];

    return <AppSubMenu model={model} />;
};

export default AppMenu;
