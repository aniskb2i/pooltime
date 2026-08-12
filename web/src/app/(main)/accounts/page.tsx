'use client';
import useApi from '@/useApi';
import { DataView } from 'primereact/dataview';
import { Account } from '@/types/app';
import { Button } from 'primereact/button';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { useContext, useState } from 'react';
import { useRouter } from 'next/navigation';
import { confirmDialog } from 'primereact/confirmdialog';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { mutate } from 'swr';
import Link from 'next/link';
import AccountForm from '@/components/AccountForm';

export default function Accounts() {
    const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
    const { fetchData, patchData, deleteData } = useApi();
    const { data, error, isLoading } = fetchData('/accounts', {});
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [filteredValue, setFilteredValue] = useState<Account[] | null>(null);
    const [layout, setLayout] = useState<'grid' | 'list' | (string & Record<string, unknown>)>('grid');
    const router = useRouter();
    const { toast } = useContext(LayoutContext);

    const onFilter = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setGlobalFilterValue(value);
        if (value.length === 0) {
            setFilteredValue(null);
        } else {
            const filtered = data?.filter((account: Account) => {
                if (account?.companyName) {
                    const productNameLowercase = account?.companyName.toLowerCase();
                    const searchValueLowercase = value.toLowerCase();
                    return productNameLowercase.includes(searchValueLowercase);
                }
            });
            setFilteredValue(filtered);
        }
    };

    const dataViewHeader = (
        <div className="flex flex-column md:flex-row md:justify-content-between gap-2">
            <Button outlined icon="pi pi-plus" label="Ajouter un compte" onClick={() => setSelectedAccount({
                companyName: '',
                address: '',
                telephone: '',
                email: '',
                files: undefined
            })} />
            <span className="p-input-icon-left w-3">
                <i className="pi pi-search" />
                <InputText value={globalFilterValue} onChange={onFilter} placeholder="Recherche par nom" className='w-full' />
            </span>
            {/*<DataViewLayoutOptions layout={layout} onChange={(e) => setLayout(e.value)} />*/}
        </div>
    );

    const dataviewListItem = (item: Account) => {
        return (
            <div className="col-12">
                <div className="flex flex-column md:flex-row md:justify-content-between align-items-center p-3 w-full">
                    <img src={item.logo ? (item.logo.startsWith("http") ? item.logo : `${process.env.NEXT_PUBLIC_ROOT_URL}/${item.logo}`) : '/layout/images/logo-placeholder.jpg'} alt={item.companyName} className="my-4 md:my-0 w-9 md:w-10rem shadow-2 mr-5" />
                    <div className="flex-1 flex flex-column align-items-center text-center md:text-left">
                        <div className="font-bold text-2xl">{item.companyName}</div>
                        <div className="mb-2">{item.address}</div>
                        <div className="flex align-items-center">
                            <i className="pi pi-tag mr-2 text-xl" />
                            <span className="font-semibold text-xl">points</span>
                        </div>
                    </div>
                    <div className="flex flex-row md:flex-column justify-content-between w-full md:w-auto align-items-center md:align-items-end mt-5 md:mt-0">
                        <Button icon="pi pi-pencil" label="Modifier" rounded size="small" className="mb-2" style={{ width: '100px' }} onClick={(e) => router.push(`/accounts/${item.id}/edit`)}></Button>
                        <Button icon="pi pi-trash" label="Supprimer" rounded outlined severity="danger" size="small" className="mb-2" style={{ width: '100px' }} onClick={(e) => removeAccount(item.id)}></Button>
                    </div>
                </div>
            </div>
        );
    };

    const dataviewGridItem = (item: Account) => {
        return (
            <div className="col-12 lg:col-4">
                <div className="card m-3 border-1 surface-border">
                    <div className="flex flex-wrap gap-2 align-items-center justify-content-between mb-2">
                        <div className="flex align-items-center">
                        </div>
                        <span className="status-instock text-xl">
                            <i className="pi pi-phone mr-2 text-xl"></i>
                            <span>{item.telephone}</span>
                        </span>
                    </div>
                    <div className="flex flex-column align-items-center text-center mb-1">
                        <Link href={`/accounts/${item.id}`}>
                            <img
                                src={item.logo ? (item.logo.startsWith("http") ? item.logo : `${process.env.NEXT_PUBLIC_ROOT_URL}/${item.logo}`) : '/layout/images/logo-placeholder.jpg'}
                                alt={item.companyName}
                                className="shadow-2 my-3 mx-0"
                                style={{ maxHeight: '6rem' }}
                            />
                        </Link>
                        <div className="text-2xl font-bold mb-2">{item.companyName}</div>
                        <div className="mb-2" style={{ minHeight: '2vw' }}>
                            {item.address}
                        </div>
                    </div>
                    <div className="flex align-items-center justify-content-between">
                        <div className="flex align-items-center">
                            <i className="pi pi-envelope mr-2 text-xl" />
                            <span className="text-xl">{item.email}</span>
                        </div>
                        <div>
                            <Button rounded icon="pi pi-pencil" className="mr-1" tooltip="Modifier" tooltipOptions={{ position: 'top' }} onClick={(e) => setSelectedAccount(item)} />
                            <Button rounded outlined severity="danger" icon="pi pi-times" tooltip="Supprimer" tooltipOptions={{ position: 'top' }} onClick={(e) => removeAccount(item.id)} />
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const itemTemplate = (Account: Account, layout: 'grid' | 'list' | (string & Record<string, unknown>)) => {
        if (!Account) {
            return;
        }

        if (layout === 'list') {
            return dataviewListItem(Account);
        } else if (layout === 'grid') {
            return dataviewGridItem(Account);
        }
    }

    const removeAccount = (id: number | null | undefined) => {
        //e.stopPropagation();
        if (id)
            confirmDialog({
                message: 'Etes-vous sûre de vouloir supprimer ce compte?',
                header: "Confirmation",
                icon: 'pi pi-exclamation-triangle',
                acceptLabel: "Confirmer",
                accept: () => acceptRemove(id),
                rejectLabel: "Annuler"
                //reject: () =>
            });
    };

    const acceptRemove = (id: number | null | undefined) => {
        if (id)
            deleteData(`/accounts/${id}`, {})
                .then((res: any) => {
                    mutate('/accounts');
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: "Données supprimés avec succès", life: 3000 });
                })
                .catch((error) => {
                    console.log(error);
                    toast.current?.show({ severity: 'error', summary: error.error, detail: "Echec de suppression des données", life: 3000 });
                });
        else toast.current?.show({ severity: 'error', summary: error.error, detail: "Echec de suppression des données", life: 3000 });
    };

    return (
        <>
            <DataView value={filteredValue || data} loading={isLoading} layout={layout} paginator rows={9} itemTemplate={itemTemplate} header={dataViewHeader}></DataView>
            {selectedAccount && <AccountForm account={selectedAccount} visible={!!selectedAccount} onHide={() => setSelectedAccount(null)} />}
        </>
    );
}