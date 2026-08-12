import React from 'react';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend } from 'chart.js';

// Enregistrer les composants nécessaires de Chart.js
ChartJS.register(BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

const LockerUseRateChart = ({ data }: { data: any }) => {
    // Données constantes pour le taux d'occupation
    const occupationData = {
        labels: data.labels, // Jours de la semaine
        datasets: [
            {
                label: 'Occupancy rate (%)',
                data: data.data, // Taux d'occupation pour chaque jour
                backgroundColor: 'rgba(54, 162, 235, 0.5)',
                borderColor: 'rgba(54, 162, 235, 1)',
                borderWidth: 2,
            },
        ],
    };

    // Options pour personnaliser le graphique
    const options = {
        responsive: true,
        plugins: {
            legend: {
                display: true,
                position: 'top' as const, // Utiliser "as const" pour forcer le type
            },
        },
        scales: {
            y: {
                beginAtZero: true,
                title: {
                    display: true,
                    text: 'Percentage (%)',
                },
            },
            x: {
                title: {
                    display: true,
                    text: 'Days of week',
                },
            },
        },
    };

    return (
        <Bar data={occupationData} options={options} />
    );
};

export default LockerUseRateChart;
