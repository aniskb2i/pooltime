'use client';
import { Card } from '@/types/app';
import { Button } from 'primereact/button';
import { DataView } from 'primereact/dataview';
import { InputText } from 'primereact/inputtext';
import React, { useEffect, useState } from 'react'
import CardForm from './CardForm';
import useApi from '@/useApi';
import { mutate } from 'swr';

export default function Cards({ systemId, loading }: { systemId: number, loading: boolean }) {
    const [dataViewValue, setDataViewValue] = useState<Card[]>([]);
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [filteredValue, setFilteredValue] = useState<Card[] | null>(null);
    const [layout, setLayout] = useState<'grid' | 'list' | (string & Record<string, unknown>)>('grid');
    //const [sortKey, setSortKey] = useState(null);
    const [sortOrder, setSortOrder] = useState<0 | 1 | -1 | null>(null);
    const [sortField, setSortField] = useState('');
    const [selectedCard, setSelectedCard] = useState<Card | null>(null);
    const { fetchData } = useApi();
    const { data: cards } = fetchData('/cards', { params: { system_id: systemId } });

    useEffect(() => {
        if (systemId)
            refresh();
    }, [systemId]);

    const refresh = () => {
        mutate('/cards', {}, { revalidate: true });
    }

    /*const sortOptions = [
        { label: 'Price High to Low', value: '!price' },
        { label: 'Price Low to High', value: 'price' }
    ];*/

    useEffect(() => {
        if (cards) {
            setDataViewValue(cards);
            setGlobalFilterValue('');
        }
    }, [cards]);

    useEffect(() => {
        setGlobalFilterValue('');
    }, []);

    const newCard = () => {
        setSelectedCard({
            code: '',
            systemId: systemId
        });
    }

    const editCard = (card: Card) => {
        setSelectedCard(card);
    }

    const onFilter = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setGlobalFilterValue(value);
        if (value.length === 0) {
            setFilteredValue(null);
        } else {
            const filtered = dataViewValue?.filter((card: Card) => {
                const productNameLowercase = card.code;
                const searchValueLowercase = value.toLowerCase();
                return productNameLowercase.includes(searchValueLowercase);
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
            <Button label='Ajouter une carte' icon="pi pi-plus" onClick={() => newCard()} />
            <span className="p-input-icon-left">
                <i className="pi pi-search" />
                <InputText
                    value={globalFilterValue} onChange={onFilter} placeholder="Recherche par code" />
            </span>
            {/*<DataViewLayoutOptions layout={layout} onChange={(e) => setLayout(e.value)} />*/}
        </div>
    );

    const dataviewGridItem = (data: Card) => {
        return (
            <div className="col-12 lg:col-3">
                <div className="card m-3 border-1 surface-border">
                    <div className="flex flex-row gap-2 align-items-center justify-content-between mb-2">
                        <div className="flex align-items-center">
                            <img src={`/layout/images/rfid.png`} alt="rfid" className="w-2 my-0 mx-0" />
                        </div>
                        <span className={`product-badge status-${data.status === 'available' ? 'instock' : 'outofstock'}`}>{data.status === 'available' ? 'Disponible' : data.status === 'used' ? 'Utilisée' : 'Bloquée'}</span>
                    </div>
                    <div className="flex flex-column align-items-center text-center my-5"></div>
                    <div className="flex align-items-center justify-content-between">
                        <Button icon="pi pi-pen-to-square" onClick={() => editCard(data)} />
                        <strong className='text-xl text-blue-700'>{data.code}</strong>
                    </div>
                </div>
            </div>
        );
    };
    const itemTemplate = (data: Card, layout: 'grid' | 'list' | (string & Record<string, unknown>)) => {
        if (!data) {
            return;
        }
        return dataviewGridItem(data);
    };
    return (
        <>
            <DataView value={filteredValue || dataViewValue} loading={loading} layout={layout} paginator rows={16} sortOrder={sortOrder} sortField={sortField} itemTemplate={itemTemplate} header={dataViewHeader} id='cards-dataview'></DataView>
            {selectedCard && <CardForm visible={!!selectedCard} card={selectedCard} onHide={() => setSelectedCard(null)} header={selectedCard.id ? 'Modification de carte' : 'Nouvelle carte'} refresh={refresh} />}
        </>
    )
}
