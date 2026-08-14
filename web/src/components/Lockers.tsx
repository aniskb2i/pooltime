'use client';
import React, { useContext, useEffect, useState } from 'react';
import useApi from '@/useApi';
import { DataView } from 'primereact/dataview';
import { InputText } from 'primereact/inputtext';
import { Controller, Locker, LockerFormData } from '@/types/app';
import { Button } from 'primereact/button';
import LockerForm from '@/components/LockerForm';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { confirmDialog } from 'primereact/confirmdialog';
import { useSession } from 'next-auth/react';
import { InputSwitch } from 'primereact/inputswitch';
import { mutate } from 'swr';

export default function Lockers({ lockers, controller, loading, mutateLink }: { lockers: Locker[], controller?: Controller, loading: boolean, mutateLink: string }) {
    const { postData, patchData } = useApi();
    const [lockerOpening, setLockerOpening] = useState<number | null>(null);
    const [dataViewValue, setDataViewValue] = useState<Locker[]>([]);
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [filteredValue, setFilteredValue] = useState<Locker[] | null>(null);
    const [layout, setLayout] = useState<'grid' | 'list' | (string & Record<string, unknown>)>('grid');
    const [sortOrder, setSortOrder] = useState<0 | 1 | -1 | null>(null);
    const [sortField, setSortField] = useState('');
    const [selectedLocker, setSelectedLocker] = useState<LockerFormData | null>(null);
    const { toast } = useContext(LayoutContext);
    const { data: session } = useSession();

    /*const sortOptions = [
        { label: 'Price High to Low', value: '!price' },
        { label: 'Price Low to High', value: 'price' }
    ];*/

    useEffect(() => {
        if (lockers) {
            setDataViewValue(lockers);
            setGlobalFilterValue('');
        }
    }, [lockers]);

    useEffect(() => {
        setGlobalFilterValue('');
    }, []);

    const openLocker = (locker: Locker) => {
        confirmDialog({
            header: 'Confirmation',
            message: `Voulez-vous ouvrir le casier n° ${locker.code}?`,
            acceptLabel: 'Oui',
            rejectLabel: 'Annuler',
            icon: 'pi pi-exclamation-triangle',
            accept: () => {
                setLockerOpening(locker.code);
                if (locker) postData(`/open-locker/${locker.id}`, {}, {})
                    .then((res: any) => {
                        toast.current?.show({ severity: 'success', summary: 'Succès', detail: `Le casier n° ${locker.code} est ouvert avec succès`, life: 3000 });
                    })
                    .catch((error: any) => {
                        toast.current?.show({ severity: 'error', summary: 'Erreur', detail: `Echec d'ouverture du casier n° ${locker.code}`, life: 3000 });
                    })
                    .finally(() => {
                        setLockerOpening(null);
                    });;
            }
        });
    }

    const toggleActivation = (locker: Locker) => {
        confirmDialog({
            message: `Voulez-vous ${locker.enabled ? 'désactiver' : 'activer'} le casier n° ${locker.code} ?`,
            acceptLabel: "Confirmer",
            rejectLabel: "Annuler",
            header: "Confirmation",
            icon: 'pi pi-exclamation-triangle',
            accept: () => {
                patchData(`/lockers/${locker.id}/state`, { enabled: !locker.enabled }, {})
                    .then(() => {
                        toast.current?.show({ severity: 'success', summary: 'Succès', detail: `Casier n° ${locker.code} ${locker.enabled ? 'désactivé' : 'activé'} avec succès`, life: 3000 });
                        mutate(mutateLink);
                    })
                    .catch((error) => {
                        toast.current?.show({ severity: 'error', summary: error.error, detail: `Echec ${locker.enabled ? 'de désactivation' : "d'activation"} du casier n° ${locker.code}`, life: 3000 });
                    });
            }
            //reject: () => {}
        });
    };

    /**
     * Mise hors service d'un casier: il sort de l'exploitation, sa LED s'éteint et il n'est plus
     * attribuable. Le serveur refuse (409) si une partie est en cours dessus.
     */
    const toggleOutOfService = (locker: Locker) => {
        const outOfService = locker.status === 'damaged';
        confirmDialog({
            message: outOfService
                ? `Remettre le casier n° ${locker.code} en service ?`
                : `Mettre le casier n° ${locker.code} hors service ? Il ne sera plus attribué et sa LED s'éteindra.`,
            acceptLabel: "Confirmer",
            rejectLabel: "Annuler",
            header: "Confirmation",
            icon: 'pi pi-exclamation-triangle',
            accept: () => {
                patchData(`/lockers/${locker.id}/state`, { status: outOfService ? 'free' : 'damaged' }, {})
                    .then(() => {
                        toast.current?.show({
                            severity: 'success',
                            summary: 'Succès',
                            detail: `Casier n° ${locker.code} ${outOfService ? 'remis en service' : 'mis hors service'}`,
                            life: 3000
                        });
                        mutate(mutateLink);
                    })
                    .catch((error) => {
                        toast.current?.show({
                            severity: 'error',
                            summary: 'Erreur',
                            detail: error?.response?.data?.message || `Echec du changement d'état du casier n° ${locker.code}`,
                            life: 5000
                        });
                    });
            }
        });
    };

    const newLocker = () => {
        setSelectedLocker({
            code: undefined,
            direction: '',
            rawEmpty: undefined,
            rawMinusOne: undefined,
            rawFull: undefined,
            rawPlusOne: undefined,
            controllerId: controller?.id
        });
    }

    const editLocker = (locker: Locker) => {
        setSelectedLocker(locker);
    }

    const onFilter = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setGlobalFilterValue(value);
        if (value.length === 0) {
            setFilteredValue(null);
        } else {
            const filtered = dataViewValue?.filter((locker: Locker) => {
                const productNameLowercase = locker.code;
                const searchValueLowercase = value.toLowerCase();
                return productNameLowercase?.toString().includes(searchValueLowercase);
            });
            setFilteredValue(filtered);
        }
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
            {
                session && session?.user?.role === 'SUPER_ADMIN' &&
                <Button label='Ajouter un casier' icon="pi pi-plus" onClick={() => newLocker()} />
            }
            <span className="p-input-icon-left">
                <i className="pi pi-search" />
                <InputText value={globalFilterValue} onChange={onFilter} placeholder="Recherche" />
            </span>
            {/*<DataViewLayoutOptions layout={layout} onChange={(e) => setLayout(e.value)} />*/}
        </div>
    );

    const dataviewGridItem = (data: Locker) => {
        // Un casier hors service ne se pilote plus depuis la console: fond grisé et commandes
        // inertes, pour que l'état se voie sans avoir à lire le badge.
        const outOfService = data.status === 'damaged';
        const isSuperAdmin = session?.user?.role === 'SUPER_ADMIN';
        return (
            <div className="col-12 lg:col-3">
                <div
                    className="card m-3 border-1 surface-border"
                    style={outOfService ? { backgroundColor: 'var(--surface-200)', opacity: 0.75 } : undefined}
                >
                    <div className="flex flex-wrap gap-2 align-items-center justify-content-between mb-2">
                        <div className="flex align-items-center">
                            <span className="font-semibold text-xl text-blue-800"># {data.code}</span>
                        </div>
                        <span className={`product-badge py-2 status-${data.status === 'reserved' ? 'outofstock' : outOfService ? 'lowstock' : 'instock'}`}>
                            {data.status === 'free' ? 'libre' : data.status === 'reserved' ? 'reservé' : 'hors service'}
                        </span>
                    </div>
                    <div className="flex flex-column align-items-center text-center mb-3">
                        <img src={`/layout/images/ball-pool-${data.full ? 'full' : 'empty'}.png`} alt="Billard balls" className="w-4 my-3 mx-0" style={outOfService ? { filter: 'grayscale(1)' } : undefined} />
                    </div>
                    <div className="flex align-items-center justify-content-between">
                        <Button
                            loading={lockerOpening == data.code}
                            disabled={outOfService}
                            icon={() => <FontAwesomeIcon icon={['fas', data.opened ? 'lock-open' : 'lock']} size='2x' color={outOfService ? 'gray' : data.opened ? 'red' : 'green'} />}
                            text
                            onDoubleClick={() => { if (!outOfService) openLocker(data); }}
                            tooltip={outOfService ? "Casier hors service" : "Double cliquer pour ouvrir ce casier"}
                            tooltipOptions={{ position: 'top' }}
                        />
                        <InputSwitch checked={data.enabled} disabled={outOfService} tooltip={outOfService ? "Casier hors service" : `${data.enabled ? 'Désactiver' : 'Activer'} ce casier`} tooltipOptions={{ position: 'top' }} onChange={(e) => toggleActivation(data)} />
                        {isSuperAdmin && (
                            <Button
                                icon="pi pi-wrench"
                                severity={outOfService ? 'success' : 'warning'}
                                outlined
                                onClick={() => toggleOutOfService(data)}
                                tooltip={outOfService ? 'Remettre en service' : 'Mettre hors service'}
                                tooltipOptions={{ position: 'top' }}
                            />
                        )}
                        {isSuperAdmin && (
                            <Button
                                icon="pi pi-pen-to-square"
                                onClick={() => editLocker(data)}
                                tooltip='Modifier'
                                tooltipOptions={{ position: 'top' }}
                            />
                        )}
                    </div>
                </div>
            </div>
        );
    };
    const itemTemplate = (data: Locker, layout: 'grid' | 'list' | (string & Record<string, unknown>)) => {
        if (!data) {
            return;
        }
        return dataviewGridItem(data);
    };
    return (
        <>
            <DataView value={filteredValue || dataViewValue} loading={loading} layout={layout} paginator rows={18} sortOrder={sortOrder} sortField={sortField} itemTemplate={itemTemplate} header={dataViewHeader} id='lockers-dataview'></DataView>
            {selectedLocker && <LockerForm visible={!!selectedLocker} locker={selectedLocker} onHide={() => setSelectedLocker(null)} header={selectedLocker.id ? 'Modification du casier' : 'Nouveau casier'} />}
        </>
    )
}