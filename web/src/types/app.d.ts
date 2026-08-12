export interface Account {
    id?: number | undefined;
    companyName?: string;
    address?: string;
    telephone?: string;
    email?: string;
    logo?: AppImage;
    files?: File[];
}

export interface System {
    id?: number | undefined;
    name: string;
    address?: string;
    telephone?: string;
    email?: string;
    logo?: string;
    reservedAmountValue?: number;
    unitAmountValue?: number;
    minAmountValue?: number;
    sessionMinDuration?: number;
    sessionMaxDuration?: number;
    preSessionDelay?: number;
    postSessionDelay?: number;
    enableSessions?: boolean;
    enableCapture?: boolean;
    controllers: Controller[];
}

export interface Controller {
    id?: number,
    code: string,
    terminalId: string,
    systemTopic: string,
    deviceTopic: string,
    account?: Account,
    lockers: Locker[]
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