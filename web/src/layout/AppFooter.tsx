import React, { useContext } from 'react';
import { Button } from 'primereact/button';
import { LayoutContext } from './context/layoutcontext';
import Image from 'next/image';

const AppFooter = () => {
    const { layoutConfig } = useContext(LayoutContext);

    return (
        <div className="layout-footer">
            <Image src={`/layout/images/logo/footer-${layoutConfig.colorScheme === 'light' ? 'ultima' : 'ultima-dark'}.png`} width={168} height={38} alt="ultima-footer-layout" />
            <div className="flex gap-2">
                <Button type="button" icon="pi pi-github" rounded text className="p-button-plain"></Button>
                <Button type="button" icon="pi pi-facebook" rounded text className="p-button-plain"></Button>
                <Button type="button" icon="pi pi-twitter" rounded text className="p-button-plain"></Button>
            </div>
        </div>
    );
};

export default AppFooter;
