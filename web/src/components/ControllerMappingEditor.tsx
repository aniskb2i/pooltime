'use client';
import { Button } from 'primereact/button';
import { InputNumber } from 'primereact/inputnumber';
import React from 'react';

type Mapping = { [channel: string]: number | null };

/**
 * Éditeur d'un mappage canal → code, tel que le backend le stocke: un objet indexé par numéro de
 * canal (`{"1":1,"2":2}`), et non un tableau. Les canaux sont numérotés à partir de 1, dans l'ordre
 * où la carte électronique les publie.
 *
 * Un canal laissé vide est enregistré à `null` et sera ignoré par le serveur: c'est le moyen de
 * déclarer un canal physiquement présent mais non raccordé.
 */
export default function ControllerMappingEditor({ label, help, value, onChange }: {
    label: string,
    help: string,
    value: Mapping,
    onChange: (mapping: Mapping) => void
}) {
    // Tri numérique: un tri de chaînes placerait le canal 10 avant le canal 2.
    const channels = Object.keys(value || {}).map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);

    const setChannel = (channel: number, code: number | null) => {
        onChange({ ...value, [String(channel)]: code });
    };

    const addChannel = () => {
        const next = channels.length > 0 ? Math.max(...channels) + 1 : 1;
        onChange({ ...value, [String(next)]: null });
    };

    const removeLastChannel = () => {
        if (channels.length === 0) return;
        const { [String(Math.max(...channels))]: removed, ...rest } = value;
        onChange(rest);
    };

    return (
        <div className="field col-12 md:col-4">
            <label className="font-bold">{label}</label>
            <small className="text-color-secondary block mb-2">{help}</small>
            {channels.length === 0 && (
                <small className="block mb-2 font-italic">Aucun canal déclaré.</small>
            )}
            {channels.map((channel) => (
                <div key={channel} className="flex align-items-center gap-2 mb-2">
                    <span className="text-color-secondary" style={{ minWidth: '5rem' }}>Canal {channel}</span>
                    <InputNumber
                        value={value[String(channel)] ?? null}
                        onValueChange={(e) => setChannel(channel, e.value ?? null)}
                        min={1}
                        max={99}
                        showButtons={false}
                        inputStyle={{ width: '5rem' }}
                        placeholder="—"
                    />
                </div>
            ))}
            <div className="flex gap-2 mt-2">
                <Button type="button" size="small" outlined icon="pi pi-plus" label="Canal" onClick={addChannel} />
                <Button type="button" size="small" outlined severity="danger" icon="pi pi-minus" onClick={removeLastChannel} disabled={channels.length === 0} />
            </div>
        </div>
    );
}
