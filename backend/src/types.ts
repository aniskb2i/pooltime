export interface SystemSettings {
    reservedAmountValue: number,
    unitAmountValue: number,
    minAmountValue: number,
    sessionMinDuration: number,
    sessionMaxDuration: number,
    preSessionDelay: number,
    postSessionDelay: number,
    enableSessions: boolean,
    enableCapture: boolean,
}

export interface RunningSession {
    controllerId: number,
    type: string,
    mode: string,
    step: number,
    code?: string
}

export enum SystemStatus {
    NEW = 'new',
    FUNCTIONAL = 'functional',
    NON_FUNCTIONAL = 'non_functional',
    //Meuble retiré définitivement: conservé en base pour l'historique, jamais réutilisable en exploitation
    RETIRED = 'retired'
}

export enum SessionStartMode {
    SCREEN_TOUCH = 'screen_touch',
    BUTTONS = 'buttons'
}

/**
 * Protocole MQTT parlé par un meuble.
 * - legacy   : un topic unique par entité, utilisé dans les deux sens
 * - nextpool : les sens sont séparés, <base>/action en commande et <base>/event en événement,
 *              et les charges utiles sont indexées par code de casier
 */
export enum SystemProtocol {
    LEGACY = 'legacy',
    NEXTPOOL = 'nextpool'
}

export enum ButtonOrder {
    OK_CANCEL = 'ok_cancel',
    CANCEL_OK = 'cancel_ok'
}

export enum LockerStatus {
    RESERVED = 'reserved',
    FREE = 'free',
    DAMAGED = 'damaged'
}

export enum SessionStatus {
    PLAYING = 'playing',
    PROCESSING = 'processing',
    PENDING = 'pending',
    COMPLETED = 'completed',
    CANCELED = 'canceled'
}

export enum CardStatus {
    AVAILABLE = 'available',
    USED = 'used',
    BLOCKED = 'blocked'
}

export enum LogType {
    PAYMENT_FAILED = 'payment_failed',
    SESSION_CANCELED = 'session_canceled',
    TIMEOUT = 'timeout',
    ERROR = 'error'
}

export enum UserRole {
    SUPER_ADMIN = 'SUPER_ADMIN',
    ACCOUNT_ADMIN = 'ACCOUNT_ADMIN',
    SYSTEM_ADMIN = 'SYSTEM_ADMIN',
    SUPERVISOR = "SUPERVISOR"
}

export enum PaymentMethodType {
    UNCAPPED = 'uncapped',
    CAPPED_TIME = 'capped_time',
    CAPPED_AMOUNT = 'capped_amount',
    VOUCHER = 'voucher'
}

export enum DirectionType {
    UP = 'up',
    DOWN = 'down',
    LEFT = 'left',
    RIGHT = 'right'
}

export enum ClosingMode {
    CAUTION_DEBIT = 'caution_debit',
    TIME_PLAYED_DEBIT = 'time_played',
    CUSTOM_AMOUNT_DEBIT = 'custom_amount',
    CANCEL = 'cancel'
}

export type MonthlyData = {
    yearMonth: string; // Format: YYYYMM
    label: string; // Format: "Month YYYY"
    totalSessions: number;
    totalBrut: number;
    stripeFees: number;
    totalNet: number;
};

