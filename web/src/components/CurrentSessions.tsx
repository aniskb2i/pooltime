'use client';
import React, { useContext, useEffect, useRef, useState } from 'react';
import useApi from '@/useApi';
import { DataView } from 'primereact/dataview';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { GameSession } from '@/types/app';
import moment from 'moment';
import { Tag } from 'primereact/tag';
import PaymentMethods from '@/components/PaymentMethods';
import { InputSwitch } from "primereact/inputswitch";
import { confirmDialog } from 'primereact/confirmdialog';
import { Menu } from 'primereact/menu';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { mutate } from 'swr';
import CustomAmountDialog from '@/components/CustomAmountDialog';

export default function CurrentSessions({ systemId, loading }: { systemId: number, loading: boolean }) {
    const { fetchData, postData, patchData } = useApi();
    const { data: settings } = fetchData(`/systems/${systemId}`, {}, { refreshInterval: 1000 });
    const { data: sessions } = fetchData(`/game-sessions/current`, { params: { system_id: systemId } }, { refreshInterval: 1000 });
    const [dataViewValue, setDataViewValue] = useState<GameSession[]>([]);
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [filteredValue, setFilteredValue] = useState<GameSession[] | null>(null);
    const [layout, setLayout] = useState<'grid' | 'list' | (string & Record<string, unknown>)>('grid');
    //const [sortKey, setSortKey] = useState(null);
    const [sortOrder, setSortOrder] = useState<0 | 1 | -1 | null>(null);
    const [sortField, setSortField] = useState('');
    const [selectedSession, setSelectedSession] = useState<GameSession | null>(null);
    const [enableSessions, setenableSessions] = useState(false);
    const [forceUpdate, setForceUpdate] = useState(0);
    const { toast } = useContext(LayoutContext);
    const statusMap = {
        playing: 'Jeu en cours',
        processing: 'Jeu terminé',
        pending: 'A vérifier',
        completed: 'Terminée'
    }
    type StatusKey = keyof typeof statusMap;

    useEffect(() => {
        const interval = setInterval(() => {
            setForceUpdate((prev) => prev + 1); // Force la mise à jour en changeant la valeur de l'état
        }, 1000); // Toutes les secondes

        return () => clearInterval(interval); // Nettoie l'intervalle lors de la destruction du composant
    }, []);

    useEffect(() => {
        if (systemId) {
            console.log("System changed id", systemId);
            mutate('/game-sessions/current', {}, { revalidate: true });
        }
    }, [systemId]);

    useEffect(() => {
        if (settings) {
            setenableSessions(settings.enableSessions);
        }
    }, [settings]);

    /*const sortOptions = [
        { label: 'Price High to Low', value: '!price' },
        { label: 'Price Low to High', value: 'price' }
    ];*/

    useEffect(() => {
        if (sessions) {
            setDataViewValue(sessions);
            setGlobalFilterValue('');
        }
    }, [sessions]);

    useEffect(() => {
        setGlobalFilterValue('');
    }, []);

    const handleFinalizeSession = (action: string, sessionId: number, amount?: number) => {
        confirmDialog({
            header: 'Confirmation',
            message: `Voulez-vous vraiement mettre fin à ce jeu?`,
            acceptLabel: 'Oui',
            rejectLabel: 'Annuler',
            accept: () => {
                let data: any = { sessionId: sessionId, action: action };
                if (amount) data.amount = amount;
                postData('/payments/finalize-session', data, {})
                    .then((res: any) => {
                        if (res.data.success)
                            toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'Données enregistrés avec succès', life: 3000 });
                        else
                            toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Erreur de finalisation du jeu.', life: 3000 });
                        mutate('/game-sessions/current');
                    })
                    .catch((error: any) => {
                        console.log("Erreur", error.message);
                        toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Erreur de finalisation du jeu.', life: 3000 });
                    });
            }
        });

    }

    const onFilter = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setGlobalFilterValue(value);
        if (value.length === 0) {
            setFilteredValue(null);
        } else {
            const filtered = dataViewValue?.filter((session: GameSession) => {
                const productNameLowercase = session.card?.code || session.fingerprint;
                const searchValueLowercase = value.toLowerCase();
                return productNameLowercase?.includes(searchValueLowercase);
            });
            setFilteredValue(filtered);
        }
    };

    const toggleSessionLaunchActivation = (value: boolean) => {
        confirmDialog({
            header: 'Confirmation',
            message: `Voulez-vous ${value ? 'activer' : 'désactiver'} le lancement des parties?`,
            acceptLabel: 'Oui',
            rejectLabel: 'Annuler',
            acceptIcon: 'pi pi-check',
            rejectIcon: 'pi pi-times',
            accept: () => {
                confirmToggleSessionLaunchActivation(value);
            },
            reject: () => { }
        });
    }

    const confirmToggleSessionLaunchActivation = (value: boolean) => {
        patchData(`/systems/${settings.id}/toggle-session-start`, { enableSessions: value }, {})
            .then(res => {
                if (res.data.success) {
                    setenableSessions(value ?? false);
                }
            })
            .catch(err => {
                console.error(err);
                alert('Une erreur est survenue lors de la mise à jour des paramètres.');
            });
    }

    const isLockerOpenForTooLong = (locker: any) => {
        const twoMinutes = 2 * 60 * 1000; // 2 minutes en millisecondes
        if (locker.opened && locker.lastOpenDatetime) {
            const timeSinceOpen = new Date().getTime() - new Date(locker.lastOpenDatetime).getTime();
            if (locker.lastCloseDatetime && new Date(locker.lastCloseDatetime) >= new Date(locker.lastOpenDatetime)) {
                return false; // Le casier a été fermé après son ouverture
            }
            return timeSinceOpen > twoMinutes;
        }
        return false;
    };

    /*const onSortChange = (event: DropdownChangeEvent) => {
        const value = event.value;

        if (value.indexOf('!') === 0) {
            setSortOrder(-1);
            setSortField(value.substring(1, value.length));
            setSortKey(value);
        } else {
            setSortOrder(1);
            setSortField(value);
            setSortKey(value);
        }
    };*/

    const dataViewHeader = (
        <div className="flex flex-column md:flex-row md:justify-content-between gap-2">
            <span className="p-input-icon-left">
                <i className="pi pi-search" />
                <InputText value={globalFilterValue} onChange={onFilter} placeholder="Recherche par carte RFID" autoFocus />
            </span>
            <div className='flex align-items-center'>
                <strong>{enableSessions ? 'Désactiver' : 'Activer'} le lancement des parties</strong>
                <InputSwitch
                    checked={enableSessions}
                    onChange={(e) => toggleSessionLaunchActivation(e.value)}
                    className='ml-3'
                />
            </div>
        </div>
    );

    const dataviewGridItem = (data: GameSession) => {
        const menu = useRef<Menu>(null);
        const lockerTooLongOpen = isLockerOpenForTooLong(data.locker);
        const toggleMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
            menu.current?.toggle(event);
        };
        const createMenuItems = (session: any) => {
            console.log("Game session", session);
            let menuItems: any[] = [];
            if (session.stripePaymentIntentId !== null) {
                if (session.status === 'playing')
                    menuItems.push(
                        {
                            label: 'Débiter la caution',
                            icon: 'pi pi-credit-card',
                            command: (e: any) => {
                                handleFinalizeSession('caution_debit', session.id);
                            }
                        },
                        {
                            label: 'Débiter uniquement le temps de jeu',
                            icon: 'pi pi-stopwatch',
                            command: (e: any) => {
                                handleFinalizeSession('time_played', session.id);
                            }
                        },
                        {
                            label: 'Débiter un montant personnalisé',
                            icon: 'pi pi-calculator',
                            command: (e: any) => {
                                setSelectedSession(session);
                            }
                        },
                        {
                            label: 'Annuler la partie et le paiement',
                            icon: 'pi pi-minus-circle',
                            command: (e: any) => {
                                handleFinalizeSession('cancel', session.id);
                            }
                        }
                    );
                if (session.status === 'pending' && settings.enableCapture) {
                    menuItems.push(
                        {
                            label: 'Clôturer',
                            icon: 'pi pi-minus-circle',
                            command: (e: any) => {
                                handleFinalizeSession('normal', session.id);
                            }
                        }
                    );
                }
            } else {
                menuItems.push(
                    {
                        label: 'Clôturer',
                        icon: 'pi pi-minus-circle',
                        command: (e: any) => {
                            handleFinalizeSession('normal', session.id);
                        }
                    }
                );
            }

            return menuItems;
        };

        const getDurationColor = (): React.CSSProperties => {
            if (data.endDatetime)
                return {};
            const duration = moment(new Date()).diff(data.startDatetime, 'minutes');
            if (duration < settings.sessionMaxDuration && data.status === 'playing') {
                if (duration < settings.sessionMaxDuration - 5)
                    return { color: "green" };
                else
                    return { color: "blue" };
            } else {
                //return { color: "darkred" };
                return {};
            }
        }

        return (
            <div className="col-12 md:col-6 lg:col-4 h-full">
                <div className="card m-3 border-1 surface-border">
                    <div className="flex flex-wrap gap-2 align-items-center justify-content-between mb-2">
                        <div className="flex align-items-center">
                            <i className="pi pi-tag mr-2" />
                            <span className="font-semibold">{data.id}</span>
                        </div>
                        <Tag icon={data.locker.opened ? 'pi pi-lock-open mr-2' : 'pi pi-lock mr-2'} value={`Casier n° ${data.locker.code}`} severity={data.locker.opened && !lockerTooLongOpen ? 'danger' : 'success'} className={`text-lg ${lockerTooLongOpen ? 'locker-open-too-long' : ''}`}></Tag>
                    </div>
                    <div className="flex flex-column align-items-center text-center mb-3">
                        <img src={`/layout/images/ball-pool-${data.locker.full ? 'full' : 'empty'}.png`} alt="Billard balls" className="w-4 my-4 mx-0" />
                        <ul className="list-none p-0 m-0 w-full">
                            <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Type</div>
                                <div className="w-6 md:w-8 flex justify-content-end">
                                    <strong>{data.card ? 'Carte RFID' : 'Carte bancaire'}</strong>
                                </div>
                            </li>
                            <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Heure début</div>
                                <div className="w-6 md:w-8 flex justify-content-end">
                                    <strong>{moment(data.startDatetime).format('HH:mm')}</strong>
                                </div>
                            </li>
                            <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Heure fin</div>
                                <div className="w-6 md:w-8 flex justify-content-end">
                                    <strong>{data.endDatetime ? moment(data.endDatetime).format('HH:mm') : 'Partie en cours'}</strong>
                                </div>
                            </li>
                            <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Durée</div>
                                <div className="w-6 md:w-8 flex justify-content-end">
                                    {settings && <strong className={data.status === 'playing' && moment(new Date()).diff(data.startDatetime, 'minutes') > settings.sessionMaxDuration ? 'session-max-duration' : ''} style={getDurationColor()}>{data.duration || data.duration === 0 ? data.duration + ' minutes' : moment(new Date()).diff(data.startDatetime, 'minutes') + ' minutes'}</strong>}
                                </div>
                            </li>
                            <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Montant</div>
                                <div className="w-6 md:w-8 flex justify-content-end">
                                    <strong>{data.amount ? data.amount + ' €' : 'Partie en cours'}</strong>
                                </div>
                            </li>
                            {
                                data.card ? (
                                    <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                        <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Carte RFID</div>
                                        <div className="w-6 md:w-8 flex justify-content-end">
                                            <strong>{data.card?.code}</strong>
                                        </div>
                                    </li>
                                ) :
                                    (
                                        <li className="flex justify-content-between align-items-center py-2 px-2 border-top-1 border-300 flex-wrap">
                                            <div className="text-500 w-6 md:w-4 font-medium flex justify-content-start">Caution</div>
                                            <div className="w-6 md:w-8 flex justify-content-end">
                                                <strong>{data.reservedAmount + ' €'}</strong>
                                            </div>
                                        </li>
                                    )
                            }
                        </ul>
                    </div>
                    <div className="flex align-items-center justify-content-between">
                        <span className={`product-badge py-2 status-${data.status === 'pending' ? 'outofstock' : 'instock'}`}>{statusMap[data.status as StatusKey]}</span>
                        {
                            data.endDatetime && data.status === 'processing' && data.card ?
                                <Button label='Encaisser' icon="pi pi-money-bill" severity='danger' onClick={() => displayPaymentMethods(data)} /> :
                                <div>
                                    <Menu ref={menu} model={createMenuItems(data)} popup style={{ width: '20rem' }} />
                                    <Button type="button" label="Mettre fin au jeu" outlined severity='danger' raised icon="pi pi-angle-down" onClick={toggleMenu} style={{ width: 'auto' }} />
                                </div>
                        }
                    </div>
                </div>
            </div>
        );
    };
    const itemTemplate = (data: GameSession, layout: 'grid' | 'list' | (string & Record<string, unknown>)) => {
        if (!data) {
            return;
        }
        return dataviewGridItem(data);
    };

    const displayPaymentMethods = (data: GameSession) => {
        /*confirmDialog({
            header: "Confirmation",
            message: "Encaisser le montant pour cette partie?",
            acceptLabel: "Confirmer",
            rejectLabel: "Annuler",
            accept: () => {
                alert('OK');
            },
            reject: () => { }
        });*/
        setSelectedSession(data);
    }

    return (
        <>
            <DataView
                value={filteredValue || dataViewValue}
                loading={loading}
                layout={layout} paginator
                rows={16}
                sortOrder={sortOrder}
                sortField={sortField}
                itemTemplate={itemTemplate}
                header={dataViewHeader}
                id='sessions-dataview'
                emptyMessage='Aucune partie en cours'
            ></DataView>
            {
                selectedSession && selectedSession.status === 'processing' &&
                <PaymentMethods visible={!!selectedSession} gameSession={selectedSession} systemId={systemId} onHide={() => setSelectedSession(null)} />
            }
            {
                selectedSession && selectedSession.status === 'playing' &&
                <CustomAmountDialog sessionId={selectedSession.id} visible={!!selectedSession && selectedSession.status === 'playing'} onValidate={handleFinalizeSession} onHide={() => setSelectedSession(null)} />
            }
        </>
    )
}
