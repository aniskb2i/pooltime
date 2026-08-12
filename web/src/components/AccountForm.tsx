'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { Account } from '@/types/app';
import useApi from '@/useApi';
import { FormikContextType, useFormik } from 'formik';
import { Button } from 'primereact/button';
import { ProgressBar } from 'primereact/progressbar';
import React, { useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog } from 'primereact/dialog';
import { FileUpload, FileUploadFilesEvent } from 'primereact/fileupload';
import { InputText } from 'primereact/inputtext';
import * as Yup from 'yup';

export default function AccountForm({ account, visible, onHide }: { account: Account, visible: boolean, onHide: () => void }) {
    const [loading, setLoading] = useState(false);
    const { toast } = useContext(LayoutContext);
    const { postData, patchData } = useApi();
    const router = useRouter();
    const fileUploader = useRef<FileUpload | null>(null);

    const formik: FormikContextType<Account> = useFormik({
        initialValues: account,
        validationSchema: Yup.object().shape({
            companyName: Yup.string().required("Champ obloigatoire"),
            address: Yup.string().nullable(),
            telephone: Yup.string(),
            email: Yup.string(),
            files: Yup.mixed()
        }),
        onSubmit: (values) => {
            handleSubmit(values);
        }
    });
    useEffect(() => {
        if (formik.values) console.log('Form values', formik.values);
        if (formik.errors) console.log('Form errors', formik.errors);
    }, [formik]);

    useEffect(() => {
        if (account) console.log('Account', account);
    }, [account]);

    const handleSubmit = (data: Account) => {
        setLoading(true);
        const formData = new FormData();
        formData.append('companyName', data.companyName as string);
        formData.append('address', data.address as string);
        formData.append('telephone', String(data.telephone));
        formData.append('email', String(data.email));
        // Append files to FormData
        data.files?.forEach((file, index) => {
            formData.append('files', file);
        });

        if (account.id) {
            patchData(`accounts/${account.id}`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            })
                .then((res) => {
                    //mutate('/accounts');
                    router.push(`/accounts/${account.id}`);
                    toast.current?.show({ severity: 'success', summary: 'Succès', detail: "Données mises à jour avec succès", life: 3000 });
                })
                .catch((error) => {
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: "Echec de mise à jour des données", life: 3000 });
                });
        } else {
            console.log('Formdata', formData);
            postData('accounts', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data'
                }
            })
                .then((res) => {
                    if (res.data && res.data.id) {
                        //router.push(`/accounts/${res.data.id}`);
                        toast.current?.show({ severity: 'success', summary: "Success", detail: "Données enregisytrées avec succès", life: 3000 });
                    } else {
                        console.log("Erreur", res.data);
                    }
                })
                .catch((error) => {
                    console.log('post account error', error);
                    toast.current?.show({ severity: 'error', summary: 'Erreur', detail: "Echec d'enregistrement des données", life: 3000 });
                })
                .finally(() => setLoading(false));
        }
    };

    const handleFilesUpload = (e: FileUploadFilesEvent) => {
        const files = e.files;
        console.log('files', files);
        const oversizedFiles = files.filter((file) => file.size > 1000000);
        if (oversizedFiles.length > 0) {
            formik.setFieldError('files', "Nomre maximal des fichiers: 1");
        } else {
            formik.setFieldValue('files', files);
        }
    };

    return (
        <Dialog visible={visible} header={account.id ? "Modification de compte client" : "Nouveau compte client"} onHide={onHide} style={{ width: '60vw' }} closable={false}>
            <form className="mt-2" onSubmit={formik.handleSubmit}>
                <div className="grid">
                    <div className="col-12">
                        <div className="border-1 surface-border border-round mb-3 p-3">
                            <div className="grid p-fluid">
                                <div className="field col-12">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-building" />
                                        <InputText id="companyName" name="companyName" type="text" onChange={formik.handleChange} value={formik.values.companyName} autoFocus />
                                        <label htmlFor='companyName'>Nom de compagnie</label>
                                    </span>
                                    {formik.submitCount > 0 && formik.errors.companyName && (
                                        <small id="label-help" className="p-error">
                                            {formik.errors.companyName}
                                        </small>
                                    )}
                                </div>
                                <div className="field col-12">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-map-marker" />
                                        <InputText id="address" name="address" type="text" onChange={formik.handleChange} value={formik.values.address} autoFocus />
                                        <label htmlFor='address'>Adresse</label>
                                    </span>
                                    {formik.submitCount > 0 && formik.errors.address && (
                                        <small id="label-help" className="p-error">
                                            {formik.errors.address}
                                        </small>
                                    )}
                                </div>
                                <div className="field col-12 lg:col-6">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-phone" />
                                        <InputText id="telephone" name="telephone" type="text" onChange={formik.handleChange} value={formik.values.telephone} autoFocus />
                                        <label htmlFor='telephone'>Téléphone</label>
                                    </span>
                                    {formik.submitCount > 0 && formik.errors.telephone && (
                                        <small id="label-help" className="p-error">
                                            {formik.errors.telephone}
                                        </small>
                                    )}
                                </div>
                                <div className="field col-12 lg:col-6">
                                    <span className="p-float-label p-input-icon-left">
                                        <i className="pi pi-envelope" />
                                        <InputText id="email" name="email" type="text" onChange={formik.handleChange} value={formik.values.email} autoFocus />
                                        <label htmlFor='email'>Email</label>
                                    </span>
                                    {formik.submitCount > 0 && formik.errors.email && (
                                        <small id="label-help" className="p-error">
                                            {formik.errors.email}
                                        </small>
                                    )}
                                </div>
                                <div className="field col-12">
                                    <p className="text-md text-900">Logo</p>
                                    <FileUpload
                                        ref={fileUploader}
                                        //emptyTemplate={emptyTemplate}
                                        auto
                                        name="files"
                                        multiple={false}
                                        accept="file/*"
                                        maxFileSize={1000000}
                                        customUpload
                                        uploadHandler={handleFilesUpload}
                                        chooseLabel="Parcourir"
                                        className={formik.touched.files && formik.errors.files ? 'p-invalid' : ''}
                                    />
                                    {formik.touched.files && formik.errors.files && <small className="p-error">{formik.errors.files}</small>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                {loading && <ProgressBar mode="indeterminate" style={{ height: '10px' }}></ProgressBar>}
                <div className="grid justify-content-end">
                    <div className="col-6 md:col-3">
                        <Button type="button" outlined severity="danger" className="w-full" label="Annuler" icon="pi pi-times" onClick={() => onHide()} />
                    </div>
                    <div className="col-6 md:col-3">
                        <Button type="submit" className="w-full" label="Enregistrer" icon="pi pi-save" disabled={loading} />
                    </div>
                </div>
            </form>
        </Dialog>
    );
}