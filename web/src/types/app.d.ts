export interface Account {
    id?: number | undefined;
    companyName?: string;
    address?: string;
    telephone?: string;
    email?: string;
    logo?: AppImage;
    files?: File[];
}

export type SystemStatus = 'new' | 'functional' | 'non_functional' | 'retired';

export interface System {
    id?: number | undefined;
    code?: string;
    establishmentName?: string;
    terminalId?: string;
    deviceTopic?: string;
    accountId?: number;
    account?: Account | null;
    address?: string;
    telephone?: string;
    email?: string;
    establishmentLogo?: string;
    sessionStartMode?: 'screen_touch' | 'buttons';
    buttonsOrder?: 'ok_cancel' | 'cancel_ok';
    controllerSoftwareVersion?: number;
    //legacy = un topic unique par entité; nextpool = <base>/action et <base>/event
    protocol?: 'legacy' | 'nextpool';
    reservedAmountValue?: number;
    unitAmountValue?: number;
    minAmountValue?: number;
    sessionMinDuration?: number;
    sessionMaxDuration?: number;
    preSessionDelay?: number;
    postSessionDelay?: number;
    enableSessions?: boolean;
    enableCapture?: boolean;
    //Exploitation: enabled = interrupteur réversible, status 'retired' = retrait définitif
    enabled?: boolean;
    status?: SystemStatus;
    retiredAt?: string | null;
    controllers?: Controller[];
}

/** Partie non clôturée renvoyée par l'API dans un 409 ACTIVE_SESSIONS */
export interface BlockingSession {
    id: number;
    lockerCode?: number;
    status: string;
    startDatetime: string;
}

export interface Controller {
    id?: number,
    //Topic MQTT de la carte électronique: c'est le champ réel de l'entité
    controllerTopic?: string,
    lockerMapping?: { [key: string]: number | null },
    scaleMapping?: { [key: string]: number | null },
    ledMapping?: { [key: string]: number | null },
    system?: System,
    lockers: Locker[],
    //Champs hérités d'un ancien schéma, conservés le temps de vérifier qui les utilise encore
    code?: string,
    terminalId?: string,
    systemTopic?: string,
    deviceTopic?: string,
    account?: Account
}

export interface Locker {
    id?: number,
    code: number,
    direction?: string,
    full?: boolean,
    opened?: boolean,
    enabled: boolean;
    rawEmpty: number | undefined,
    rawMinusOne: number | undefined,
    rawFull: number | undefined,
    rawPlusOne: number | undefined,
    status?: string
}

export interface LockerFormData {
    id?: number,
    code: number | undefined,
    direction?: string,
    rawEmpty?: number,
    rawMinusOne?: number,
    rawFull?: number,
    rawPlusOne?: number,
    controllerId?: number
}

export interface User {
    id?: number,
    firstName: string,
    lastName?: string,
    username: string,
    password: string,
    role: string,
    systemId?: number,
    fullName?: string
}

export interface Card {
    id?: number,
    code: string,
    system?: System,
    systemId?: number,
    status?: string,
    createdAt?: Date
}

export interface PaymentMethod {
    label: string;
    description: string;
    type: string;
    timeValue: number;
    amountValue: number;
    cashable: boolean;
    icon: string;
    order: string;
    visible: boolean;
}

export interface CardFormData {
    id?: number,
    code: string
}

export interface GameSession {
    id: number;
    locker: Locker;
    card?: Card;
    fingerprint?: string;
    stripePaymentIntentId: string;
    startDatetime: Date;
    endDatetime?: Date;
    reservedAmount: number;
    amount: number;
    duration: number;
    status: string;
}