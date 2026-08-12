import React, { useState } from 'react';
import { Dialog } from 'primereact/dialog';
import { Button } from 'primereact/button';
import { InputText } from 'primereact/inputtext';
import { Divider } from 'primereact/divider';

const CustomAmountDialog = ({ sessionId, visible, onHide, onValidate }: { sessionId: number, visible: boolean, onHide: () => void, onValidate: (action: string, sessionId: number, amount: number) => void }) => {
    const [amount, setAmount] = useState('');
    const [inputValue, setInputValue] = useState('');

    const handleButtonClick = (value: string | number) => {
        if (value === 'c') {
            setInputValue(''); // Clear input
        } else if (value === '.' && inputValue.includes('.')) {
            // Prevent multiple decimal points
            return;
        } else {
            setInputValue((prevValue) => prevValue + value);
        }
    };

    const handleEnter = () => {
        onValidate('custom_amount', sessionId, parseFloat(inputValue));
        setInputValue('');
        onHide();
        console.log("Amount", inputValue);
    };

    const inputs = [
        { id: 1, label: "1", value: 1, onClick: () => handleButtonClick(1), size: 1 },
        { id: 2, label: "2", value: 2, onClick: () => handleButtonClick(2), size: 1 },
        { id: 3, label: "3", value: 3, onClick: () => handleButtonClick(3), size: 1 },
        { id: 4, label: "4", value: 4, onClick: () => handleButtonClick(4), size: 1 },
        { id: 5, label: "5", value: 5, onClick: () => handleButtonClick(5), size: 1 },
        { id: 6, label: "6", value: 6, onClick: () => handleButtonClick(6), size: 1 },
        { id: 7, label: "7", value: 7, onClick: () => handleButtonClick(7), size: 1 },
        { id: 8, label: "8", value: 8, onClick: () => handleButtonClick(8), size: 1 },
        { id: 9, label: "Effacer", value: "c", onClick: () => handleButtonClick("c"), background: "red", size: 1, outlined: true },
        { id: 10, label: "9", value: 9, onClick: () => handleButtonClick(9), size: 1 },
        { id: 11, label: "0", value: 0, onClick: () => handleButtonClick(0), size: 1 },
        { id: 12, label: "Annuler", value: "cancel", onClick: () => onHide(), background: "red", size: 1, outlined: true },
        { id: 13, label: ".", value: ".", onClick: () => handleButtonClick("."), size: 1 },
        { id: 14, label: "Valider", value: "enter", onClick: handleEnter, icon: "pi pi-check", background: "green", size: 2 }
    ]

    return (
        <Dialog header="Montant à payer" visible={visible} onHide={onHide} style={{ width: '25vw' }} closable={false} draggable={false}>
            <div className="grid">
                <div className="col-12">
                    <InputText value={inputValue} readOnly className='w-full' />
                </div>
                <div className="col-12">
                    <Divider />
                </div>
                {inputs.map((input) => (
                    <div className={`col-${4 * input.size}`} key={input.id}>
                        <Button icon={input.icon} label={input.label} onClick={input.onClick} size='large' className='w-full' style={{ backgroundColor: input.outlined ? '' : input.background }} severity={input.outlined ? "danger" : undefined} raised outlined={input.outlined} />
                    </div>
                ))}
            </div>
        </Dialog >
    );
};

export default CustomAmountDialog;