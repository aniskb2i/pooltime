'use client';
import { forwardRef, useContext, useImperativeHandle, useRef } from 'react';
import { LayoutContext } from './context/layoutcontext';
import type { AppTopbarRef } from '@/types';
import Link from 'next/link';
import { StyleClass } from 'primereact/styleclass';
import { useRouter } from 'next/navigation';
import { Ripple } from 'primereact/ripple';
import { signOut, useSession } from 'next-auth/react';
import { MegaMenu } from 'primereact/megamenu';
import { Divider } from 'primereact/divider';

const AppTopbar = forwardRef<AppTopbarRef>((props, ref) => {
    const { onMenuToggle, showRightSidebar, onTopbarMenuToggle } = useContext(LayoutContext);
    const router = useRouter();
    const menubuttonRef = useRef(null);
    const searchInputRef = useRef(null);
    const mobileButtonRef = useRef(null);
    const closeBtnRef = useRef(null);
    const searchRef = useRef(null);
    const bellRef = useRef(null);
    const avatarRef = useRef(null);
    const tableRef = useRef(null);

    const { data: session } = useSession();

    const onMenuButtonClick = () => {
        onMenuToggle();
    };

    const onRightMenuButtonClick = () => {
        showRightSidebar();
    };

    const onMobileTopbarMenuButtonClick = () => {
        onTopbarMenuToggle();
    };

    const focusSearchInput = () => {
        setTimeout(() => {
            (searchInputRef.current as any).focus();
        }, 0);
    };

    useImperativeHandle(ref, () => ({
        menubutton: menubuttonRef.current
    }));

    const model = [
        {
            label: 'RAPPORTS',
            items: [
                [
                    {
                        label: "CHIFFRE D'AFFAIRES",
                        items: [
                            {
                                label: 'Par jour',
                                icon: 'pi pi-fw pi-file',
                                command: () => router.push('/reports/sales/day')
                            },
                            {
                                label: 'Par mois',
                                icon: 'pi pi-fw pi-file',
                                command: () => router.push('/reports/sales/month')
                            },
                            {
                                label: 'Z de caisse',
                                icon: 'pi pi-fw pi-file',
                                command: () => router.push('/reports/zcaisse')
                            }
                        ]
                    }
                ]
            ]
        }
    ];

    return (
        <div className="layout-topbar">
            <div className="layout-topbar-start">
                <Link className="layout-topbar-logo" href="/">
                    <img src="/layout/images/logo/logo-img.png" style={{ width: '167px', height: '32px' }} className="layout-topbar-logo-full" />
                    <img src="/layout/images/logo/logo-img.png" style={{ width: '62px', height: '44px' }} className="layout-topbar-logo-slim" />
                </Link>
                <a ref={menubuttonRef} className="p-ripple layout-menu-button" onClick={onMenuButtonClick}>
                    <i className="pi pi-chevron-right"></i>
                    <Ripple />
                </a>

                <a ref={mobileButtonRef} className="p-ripple layout-topbar-mobile-button" onClick={onMobileTopbarMenuButtonClick}>
                    <i className="pi pi-ellipsis-v"></i>
                    <Ripple />
                </a>
            </div>
            <div className="layout-topbar-end">
                <div className="layout-topbar-actions-start">
                    {
                        session?.user?.role && ['SUPER_ADMIN', 'ACCOUNT_ADMIN'].includes(session?.user?.role) &&
                        <MegaMenu model={model} className="layout-megamenu" />
                    }
                </div>
            </div>
            <div className="layout-topbar-end justify-content-end">
                <div className="layout-topbar-actions-end">
                    <ul className="layout-topbar-items">
                        <li>
                            <StyleClass nodeRef={avatarRef} selector="@next" enterClassName="hidden" enterActiveClassName="px-scalein" leaveToClassName="hidden" leaveActiveClassName="px-fadeout" hideOnOutsideClick>
                                <a className="p-ripple" ref={avatarRef}>
                                    <img src="/layout/images/user.png" alt="avatar" style={{ width: '2.5rem', height: '2.5rem' }} />
                                    <Ripple />
                                </a>
                            </StyleClass>
                            <div className="hidden">
                                <ul className="list-none p-0 m-0">
                                    <li>
                                        <p className='h-full ml-3'>{session?.user.fullName}</p>
                                    </li>
                                    <Divider />
                                    <li>
                                        <a className="p-ripple cursor-pointer flex align-items-center py-2 hover:surface-hover transition-duration-150 transition-all px-3 py-2" onClick={() => signOut({ redirectTo: '/login?signout' })}>
                                            <i className="pi pi-power-off mr-2"></i>
                                            <span>Déconnexion</span>
                                            <Ripple />
                                        </a>
                                    </li>
                                </ul>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
});

AppTopbar.displayName = 'AppTopbar';

export default AppTopbar;
