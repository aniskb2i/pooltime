import React from 'react';
import { Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';

// Enregistrer les composants nécessaires de Chart.js
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const DailyIncomeChart = ({ data }: { data: any }) => {
    // Données constantes
    const chartData = {
        labels: data.labels,
        datasets: [
            {
                label: 'Income',
                data: data.data, // Fréquentation par jour
                borderColor: 'rgba(75, 192, 192, 1)', // Couleur de la courbe
                backgroundColor: 'rgba(75, 192, 192, 0.2)', // Remplissage sous la courbe
                tension: 0.4, // Courbure de la ligne
                fill: true,
            },
        ],
    };

    // Options pour personnaliser le graphique
    const options = {
        responsive: true,
        plugins: {
            legend: {
                display: true, // Afficher ou masquer la légende
            },
            /*title: {
                display: true,
                text: 'Daily Attendance',
            },*/
        },
        scales: {
            y: {
                beginAtZero: true, // Le graphique commence à 0 sur l'axe des Y
            },
        },
    };

    return (
        <Line data={chartData} options={options} />
    );
};

export default DailyIncomeChart;