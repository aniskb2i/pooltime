import React from 'react';
import { Pie } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, ArcElement, Title, Tooltip, Legend } from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';

// Enregistrer les composants nécessaires de Chart.js
ChartJS.register(CategoryScale, LinearScale, ArcElement, Title, Tooltip, Legend, ChartDataLabels);

const LockerUseChart = ({ sessionsData, timeData }: { sessionsData: any, timeData: any }) => {
    // Données constantes pour le nombre de sessions
    const sessionsChartData = {
        labels: sessionsData.labels, // Noms des casiers
        datasets: [
            {
                label: 'Nombre de sessions',
                data: sessionsData.data, // Nombre de sessions par casier
                backgroundColor: [
                    'rgba(54, 162, 235, 0.6)',
                    'rgba(255, 99, 132, 0.6)',
                    'rgba(75, 192, 192, 0.6)',
                    'rgba(255, 206, 86, 0.6)',
                    'rgba(153, 102, 255, 0.6)',
                    'rgba(208, 111, 46, 0.6)',
                    'rgba(5, 42, 94, 0.6)',
                    'rgba(8, 78, 38, 0.6)',
                    'rgba(203, 173, 64, 0.6)',
                    'rgba(73, 35, 10, 0.6)',
                    'rgba(233, 25, 205, 0.6)',
                    'rgba(15, 145, 201, 0.6)',
                ],
                borderColor: [
                    'rgba(54, 162, 235, 1)',
                    'rgba(255, 99, 132, 1)',
                    'rgba(75, 192, 192, 1)',
                    'rgba(255, 206, 86, 1)',
                    'rgba(153, 102, 255, 1)',
                    'rgba(208, 111, 46, 0.6)',
                    'rgba(5, 42, 94, 0.6)',
                    'rgba(8, 78, 38, 0.6)',
                    'rgba(203, 173, 64, 0.6)',
                    'rgba(73, 35, 10, 0.6)',
                    'rgba(233, 25, 205, 0.6)',
                    'rgba(15, 145, 201, 0.6)',

                ],
                borderWidth: 1,
            },
        ],
    };

    // Données constantes pour le temps d'occupation
    const occupancyChartData = {
        labels: timeData.labels, // Noms des casiers
        datasets: [
            {
                label: 'Temps d\'occupation (heures)',
                data: timeData.data, // Temps d'occupation par casier
                backgroundColor: [
                    'rgba(54, 162, 235, 0.6)',
                    'rgba(255, 99, 132, 0.6)',
                    'rgba(75, 192, 192, 0.6)',
                    'rgba(255, 206, 86, 0.6)',
                    'rgba(153, 102, 255, 0.6)',
                ],
                borderColor: [
                    'rgba(54, 162, 235, 1)',
                    'rgba(255, 99, 132, 1)',
                    'rgba(75, 192, 192, 1)',
                    'rgba(255, 206, 86, 1)',
                    'rgba(153, 102, 255, 1)',
                ],
                borderWidth: 1,
            },
        ],
    };

    // Options pour personnaliser les graphiques
    const options = {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: {
                display: true,
            },
            datalabels: {
                display: true, // Afficher les étiquettes
                color: 'white', // Couleur des étiquettes
                backgroundColor: '#333',
                formatter: (value: number, context: any) => {
                    const total = context.chart.data.datasets[0].data.reduce((acc: number, val: number) => acc + val, 0);
                    const percentage = ((value / total) * 100).toFixed(1); // Calculer le pourcentage
                    const label = context.chart.data.labels[context.dataIndex]; // Obtenir le nom du casier
                    return `Casier n° ${label} | ${percentage}%`; // Afficher le nom et le pourcentage
                },
                font: {
                    size: 12, // Taille de la police des étiquettes
                }
            },
            title: {
                display: true,
                text: 'Number of sessions',
            },
        },
    };
    const options2 = {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
            legend: {
                display: true,
            },

            datalabels: {
                display: true, // Afficher les étiquettes
                color: 'white', // Couleur des étiquettes
                backgroundColor: '#333',
                formatter: (value: number, context: any) => {
                    const total = context.chart.data.datasets[0].data.reduce((acc: number, val: number) => acc + val, 0);
                    const percentage = ((value / total) * 100).toFixed(1); // Calculer le pourcentage
                    return `Casier n° : ${percentage}%`; // Afficher le nom et le pourcentage
                },
                font: {
                    size: 12, // Taille de la police des étiquettes
                },
            },
            title: {
                display: true,
                text: 'Time occupancy (hours)',
            },
        },
    };

    return (
        <div className='grid'>
            {/* Pie Chart pour le nombre de sessions */}
            <div className='col-12 lg:col-12'>
                <Pie data={sessionsChartData} options={options} />
            </div>

            {/* Pie Chart pour le temps d'occupation */}
            {/*<div className='col-12 lg:col-6'>
                <Pie data={occupancyChartData} options={options2} />
            </div>*/}
        </div>
    );
};

export default LockerUseChart;