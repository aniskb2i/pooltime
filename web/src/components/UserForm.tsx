'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import useApi from '@/useApi';
import React, { useContext, useEffect, useState } from 'react'
import { useFormik } from 'formik';
import { userSchema } from '@/validation-schemas';
import { mutate } from 'swr';
import { Dialog } from 'primereact/dialog';
import { InputText } from 'primereact/inputtext';
import { ProgressBar } from 'primereact/progressbar';
import { Button } from 'primereact/button';
import { User } from '@/types/app';

export default function AppUserForm({ user, header, visible, onHide }: { user: User, header: string, visible: boolean, onHide: () => void }) {
    const [loading, setLoading] = useState(false);
    const { toast } = useContext(LayoutContext);
    const { fetchData, postData, patchData } = useApi();

    const formik = useFormik({
        initialValues: user,
        validationSchema: userSchema,
        onSubmit: (values) => {
            handleSubmit(values);
        }
    });

    useEffect(() => {
        if (user) console.log('user initial data', user);
    }, [user]);

    useEffect(() => {
        if (formik.errors) console.log('Formik errors', formik.errors);
    }, [formik]);

    const handleSubmit = (data: User) => {
        setLoading(true);
        if (user.id) {
            patchData(`/users/${user.id}`, data, {})
                .then((res) => {
                    onHide();
                    mutate('/users');
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'User data updated successfully.', life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: 'Failed to update user data', life: 3000 });
                });
        } else {
            postData('/users', data, {})
                .then((res) => {
                    onHide();
                    mutate('/users');
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: 'User added successfully.', life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: "Failed to add user!", life: 3000 });
                });
        }
    };

    return (
        <Dialog visible={visible} header={header} onHide={onHide} style={{ width: '40vw' }} closable={false}>
            <form className="flex flex-column gap-3 mt-2" onSubmit={formik.handleSubmit}>
                <div className="grid p-fluid">
                    <div className="field col-12">
                        <span className="p-float-label p-input-icon-left">
                            <i className="pi pi-pencil" />
                            <InputText id="fullName" name="fullName" type="text" onChange={formik.handleChange} value={formik.values.fullName} />
                            <label htmlFor="label">full name</label>
                        </span>
                        {formik.submitCount > 0 && formik.errors.fullName && (
                            <small id="username-help" className="p-error">
                                {formik.errors.fullName}
                            </small>
                        )}
                    </div>
                    <div className="field col-12">
                        <span className="p-float-label p-input-icon-left">
                            <i className="pi pi-qrcode" />
                            <InputText id="username" name="username" onChange={formik.handleChange} value={formik.values.username} />
                            <label htmlFor="username">Username</label>
                        </span>
                        {formik.submitCount > 0 && formik.errors.username && (
                            <small id="username-help" className="p-error">
                                {formik.errors.username}
                            </small>
                        )}
                    </div>
                    <div className="field col-12">
                        <span className="p-float-label p-input-icon-left">
                            <i className="pi pi-pencil" />
                            <InputText id="password" name="password" type="text" onChange={formik.handleChange} value={formik.values.password} />
                            <label htmlFor="label">Password</label>
                        </span>
                        {formik.submitCount > 0 && formik.errors.password && (
                            <small id="username-help" className="p-error">
                                {formik.errors.password}
                            </small>
                        )}
                    </div>
                </div>
                {loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>}
                <div className="grid">
                    <div className="col-12 md:col-6">
                        <Button type="button" outlined severity="danger" className="w-full" label="Cancel" icon="pi pi-times" onClick={() => onHide()} />
                    </div>
                    <div className="col-12 md:col-6">
                        <Button type="submit" className="w-full" label="Save" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}
