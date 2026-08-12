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
            message: `Etes-vous sûre de vouloir ${locker.enabled ? 'activer' : 'désactiver'} ce casier`,
            acceptLabel: "Confirmer",
            rejectLabel: "Annuler",
            header: "Confirmation",
            icon: 'pi pi-exclamation-triangle',
            accept: () => {
                patchData(`/lockers/${locker.id}`, { enabled: !locker.enabled }, {})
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
        return (
            <div className="col-12 lg:col-3">
                <div className="card m-3 border-1 surface-border">
                    <div className="flex flex-wrap gap-2 align-items-center justify-content-between mb-2">
                        <div className="flex align-items-center">
                            <span className="font-semibold text-xl text-blue-800"># {data.code}</span>
                        </div>
                        <span className={`product-badge py-2 status-${data.status === 'reserved' ? 'outofstock' : 'instock'}`}>{data.status === 'free' ? 'libre' : data.status === 'reserved' ? 'reservé' : 'endommagé'}</span>
                    </div>
                    <div className="flex flex-column align-items-center text-center mb-3">
                        <img src={`/layout/images/ball-pool-${data.full ? 'full' : 'empty'}.png`} alt="Billard balls" className="w-4 my-3 mx-0" />
                    </div>
                    <div className="flex align-items-center justify-content-between">
                        <Button
                            loading={lockerOpening == data.code}
                            icon={() => <FontAwesomeIcon icon={['fas', data.opened ? 'lock-open' : 'lock']} size='2x' color={data.opened ? 'red' : 'green'} />}
                            text
                            onDoubleClick={() => openLocker(data)}
                            tooltip="Double cliquer pour ouvrir ce casier"
                            tooltipOptions={{ position: 'top' }}
                        />
                        <InputSwitch checked={data.enabled} tooltip={`${data.enabled ? 'Désactiver' : 'Activer'} ce casier`} tooltipOptions={{ position: 'top' }} onChange={(e) => toggleActivation(data)} />
                        {
                            session && session?.user?.role == 'SUPER_ADMIN' &&
                            <Button
                                icon="pi pi-pen-to-square"
                                onClick={() => editLocker(data)}
                                tooltip='Modifier'
                                tooltipOptions={{ position: 'top' }}
                            />
                        }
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