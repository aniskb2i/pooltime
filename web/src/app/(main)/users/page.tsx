'use client';
import AppUserForm from '@/components/UserForm';
import { User } from '@/types/app';
import useApi from '@/useApi';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import React, { useState } from 'react'

export default function Users() {
    const { fetchData, deleteData } = useApi();
    const { data, isLoading } = fetchData('/users', {});
    const [selectedUser, setSelectedUser] = useState<User | null>(null);

    const newUser = () => {
        setSelectedUser({
            username: '',
            password: '',
            firstName: '',
            lastName: '',
            role: ''
        })
    }

    const deleteUser = (userId: number) => {
        deleteData(`/users/${userId}`, {})
            .then(() => {

            });
    }

    const tableHeader = () => {
        return (
            <div className='flex justify-content-start'>
                <Button label='Add user' icon='pi pi-plus' onClick={() => newUser()} />
            </div>
        )
    }
    const actionsBody = (data: User) => (
        <div>
            <Button icon='pi pi-pen-to-square' label='Edit' className='mr-2' />
            <Button severity='danger' icon='pi pi-times' label='Delete' onClick={() => alert(data.fullName)} />
        </div>
    )

    return (
        <div className="grid">
            <div className="col-12">
                <div className="card">
                    <h5>Users</h5>
                    <DataTable value={data} paginator rows={10} loading={isLoading} header={tableHeader}>
                        <Column header="ID" field='id' />
                        <Column header="Nom d'utilisateur" field='username' />
                        <Column header="Mot de passe" body={() => <FontAwesomeIcon icon={['fas', 'lock']} />} />
                        <Column header="Prénom" field='firstName' />
                        <Column header="Nom de famille" field='lastName' />
                        <Column header="Actions" body={actionsBody} />
                    </DataTable>
                    {selectedUser && <AppUserForm visible={!!selectedUser} user={selectedUser} header={selectedUser.id ? 'Edit User' : 'New user'} onHide={() => setSelectedUser(null)} />}
                </div>
            </div>
        </div>
    )
}
