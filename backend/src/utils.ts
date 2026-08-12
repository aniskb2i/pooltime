import moment from "moment";
import { MonthlyData, SystemSettings } from "./types";

export function getDateTime(): string {
    const datetime = moment().format('DD/MM/YYYY HH:mm:ss');
    return `[${datetime}]`;
}

export function getRandomElement<T>(arr: T[]): T {
    const randomIndex = Math.floor(Math.random() * arr.length);
    return arr[randomIndex];
}

export function calculateAmount(startDatetime: Date, endDatetime: Date, systemSettings: SystemSettings/*, preSessionDelay: number, postSessionDelay: number*/): any {
    let amount: number;
    let totalMinutes = moment(endDatetime).diff(moment(startDatetime), "minutes");
    if (totalMinutes <= systemSettings.sessionMinDuration)
        amount = systemSettings.minAmountValue * 100;
    else if (systemSettings.sessionMaxDuration && totalMinutes >= systemSettings.sessionMaxDuration)
        amount = systemSettings.reservedAmountValue * 100;
    else
        amount = systemSettings.unitAmountValue * totalMinutes * 100 / 60;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return {
        amount: (amount / 100).toFixed(2),
        duration: totalMinutes,
        minutes: minutes,
        hours: hours
    };
}

const getMaxNextLine = (input: any, maxChars: number) => {
    // Split the string into an array of words.
    const allWords = input.split(" ");
    let currentLine: string[] = [];
    let totalLength = 0;
    for (const word of allWords) {
        // Add 1 for the space between words (except for the first word).
        const wordLength = currentLine.length === 0 ? word.length : word.length + 1;
        // Check if adding this word exceeds the maxChars limit.
        if (totalLength + wordLength > maxChars) {
            break;
        }
        currentLine.push(word);
        totalLength += wordLength;
    }
    // Build the current line and determine the remaining characters.
    const line = currentLine.join(" ");
    const remainingChars = allWords.slice(currentLine.length).join(" ");
    return { line, remainingChars };
};

export function formatText(text: string, maxChars: number) {
    let output = [];
    let remainingChars = text;
    while (remainingChars.length > 0) {
        if (remainingChars.length >= maxChars) {
            const line = getMaxNextLine(remainingChars, maxChars);
            output.push(line.line);
            remainingChars = line.remainingChars;
        } else {
            output.push(remainingChars);
            remainingChars = "";
        }
    }
    return output;
};

export function interpolate(template: string, variables: Record<string, string | number>): string {
    return template.replace(/{(.*?)}/g, (_, key) => {
        return key in variables ? String(variables[key]) : `{${key}}`;
    });
}

export function closestVariable(x: number, variables: { raw_plus_one: number, raw_full: number, raw_minus_one: number, raw_empty: number }) {
    // Variables and their values
    const variableValues = {
        raw_plusone: variables.raw_plus_one,
        raw_full: variables.raw_full,
        raw_minusone: variables.raw_minus_one,
        raw_empty: variables.raw_empty,
    };
    //console.log(`Comparing ${x} to ${JSON.stringify(variableValues)}`);
    // Find the closest variable name
    let closest = null;
    let smallestDifference = Infinity;

    for (const [name, value] of Object.entries(variableValues)) {
        const difference = Math.abs(value - x);
        if (difference < smallestDifference) {
            smallestDifference = difference;
            closest = name;
        }
    }

    return closest;
}

export function sortArrayByAttribute<T>(array: T[], attribute: keyof T, order: 'ASC' | 'DESC' = 'DESC'): T[] {
    return array.sort((a, b) => {
        if (a[attribute] > b[attribute]) {
            return order === 'ASC' ? 1 : -1; // For ASC: a > b, for DESC: a > b
        } else if (a[attribute] < b[attribute]) {
            return order === 'ASC' ? -1 : 1; // For ASC: a < b, for DESC: a < b
        } else {
            return 0; // Keep them in the same order
        }
    });
}
export function getCurrentDatetime() {
    return `[${moment().format('DD-MM-yyyy HH:mm:ss')}]`;
}
export function getYearsFrom(year: number): number[] {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: currentYear - year + 1 }, (_, i) => year + i);
}

export function fillMissingMonths(year: number, data: Omit<MonthlyData, 'label'>[]): MonthlyData[] {
    const completeData: MonthlyData[] = [];
    // Array of month names for formatting
    const monthNames = [
        'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
        'Juillet', 'Aout', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
    ];
    for (let month = 1; month <= 12; month++) {
        const yearMonth = `${year}${month.toString().padStart(2, '0')}`;
        const label = `${monthNames[month - 1]}`; // Convert to "Month YYYY"
        // Find existing data for the month
        const existingData = data.find((entry) => String(entry.yearMonth) === yearMonth);
        // Use existing data if available, otherwise add a zeroed entry
        completeData.push(
            existingData
                ? { ...existingData, label }
                : { yearMonth, label, totalSessions: 0, totalBrut: 0, stripeFees: 0, totalNet: 0 }
        );
    }
    return completeData;
}

export function sumByKey<T>(array: T[], key: keyof T): number {
    return array.reduce((sum, item) => sum + (Number(item[key]) || 0), 0);
}

export function systemLog(systemCode: string) {
    return `[${systemCode} |${moment().format("DD/MM/yyyy HH:mm:ss")}]`;
}

export const cardErrorsMapping: Record<string, string> = {
    insufficient_funds: "Fonds insuffisants. Veuillez utiliser une autre carte.",
    expired_card: "Carte expirée. Veuillez insérer une carte valide.",
    authentication_required: "Authentification requise (3D Secure).",
    card_not_supported: "Carte non compatible avec ce paiement.",
    incorrect_number: "Numéro de carte invalide.",
    incorrect_cvc: "CVC invalide. Veuillez vérifier et réessayer.",
    incorrect_pin: "Code PIN incorrect. Réessayez.",
    online_or_offline_pin_required: "Veuillez insérer votre carte et saisir le code PIN.",
    offline_pin_required: "Veuillez insérer votre carte et saisir le code PIN.",
    lost_card: "Carte déclarée perdue. Veuillez utiliser une autre carte.",
    stolen_card: "Carte déclarée volée. Veuillez utiliser une autre carte.",
    do_not_honor: "Paiement refusé. Veuillez contacter la banque.",
    call_issuer: "Paiement refusé. Contactez votre banque.",
    try_again_later: "Problème temporaire. Merci de réessayer plus tard.",
    processing_error: "Erreur de traitement. Merci de réessayer.",
    duplicate_transaction: "Transaction en double. Vérifiez vos paiements récents.",
    // ajouter d'autres codes selon besoin...
};
