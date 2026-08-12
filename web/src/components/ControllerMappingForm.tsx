'use client';
import React, { useState } from "react";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { Button } from "primereact/button";
import { Card } from "primereact/card";
import { Fieldset } from "primereact/fieldset";

interface MappingItem {
    channel: number;
    locker?: number | null;
    balance?: number | null;
    led?: number | null;
}

const DEFAULT_LOCKER_CHANNELS = 6;
const DEFAULT_BALANCE_CHANNELS = 6;
const DEFAULT_LED_CHANNELS = 7;

const ControllerMappingForm: React.FC = () => {
    const [controllerTopic, setControllerTopic] = useState<string>("");
    const [lockerMapping, setLockerMapping] = useState<MappingItem[]>(
        Array.from({ length: DEFAULT_LOCKER_CHANNELS }, (_, i) => ({ channel: i + 1, locker: null }))
    );
    const [balanceMapping, setBalanceMapping] = useState<MappingItem[]>(
        Array.from({ length: DEFAULT_BALANCE_CHANNELS }, (_, i) => ({ channel: i + 1, balance: null }))
    );
    const [ledMapping, setLedMapping] = useState<MappingItem[]>(
        Array.from({ length: DEFAULT_LED_CHANNELS }, (_, i) => ({ channel: i + 1, led: null }))
    );

    const lockers = Array.from({ length: 10 }, (_, i) => ({ label: `Locker ${i + 1}`, value: i + 1 }));

    const handleMappingChange = (type: "locker" | "balance" | "led", channel: number, value: number | null) => {
        const updateMapping = (mapping: MappingItem[]): MappingItem[] => {
            return mapping.map((item) =>
                item.channel === channel ? { ...item, [type]: value } : item
            );
        };

        switch (type) {
            case "locker":
                setLockerMapping(updateMapping(lockerMapping));
                break;
            case "balance":
                setBalanceMapping(updateMapping(balanceMapping));
                break;
            case "led":
                setLedMapping(updateMapping(ledMapping));
                break;
            default:
                break;
        }
    };

    const handleSubmit = () => {
        const data = {
            controllerTopic,
            lockerMapping,
            balanceMapping,
            ledMapping,
        };
        console.log("Form Submitted:", data);
    };

    return (
        <Card title="Controller Mapping Form" className="p-4">
            <div className="p-field mb-4">
                <label htmlFor="controllerTopic">Controller Topic</label>
                <InputText
                    id="controllerTopic"
                    value={controllerTopic}
                    onChange={(e) => setControllerTopic(e.target.value)}
                    className="w-full"
                />
            </div>

            <div className="grid">
                {["locker", "balance", "led"].map((type, index) => (
                    <div className="col-12 lg:col-4 p-md-4" key={index}>
                        <Fieldset legend={type.charAt(0).toUpperCase() + type.slice(1) + 'Mapping'} className="h-full">
                            {(() => {
                                const mapping =
                                    type === "locker"
                                        ? lockerMapping
                                        : type === "balance"
                                            ? balanceMapping
                                            : ledMapping;
                                return (
                                    <table className="settings-table">
                                        <tbody>
                                            {
                                                mapping.map((item: any, index: number) => (
                                                    <tr key={index}>
                                                        <th>Channel {item.channel}</th>
                                                        <td className="p-field mb-3" key={item.channel}>
                                                            <Dropdown
                                                                id={`${type}-${item.channel}`}
                                                                value={item[type] ?? null}
                                                                options={lockers}
                                                                onChange={(e) => handleMappingChange(type as "locker" | "balance" | "led", item.channel, e.value)}
                                                                placeholder="Select"
                                                                className="w-full"
                                                            />
                                                        </td>
                                                    </tr>
                                                ))
                                            }
                                        </tbody>
                                    </table>
                                )
                            })()}
                        </Fieldset>
                    </div>
                ))}
            </div>

            <Button label="Submit" onClick={handleSubmit} className="mt-4" />
        </Card>
    );
};

export default ControllerMappingForm;

