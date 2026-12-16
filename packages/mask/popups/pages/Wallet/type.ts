export enum ReplaceType {
    CANCEL = 'CANCEL',
    SPEED_UP = 'SPEED_UP',
}

export enum ProfilePhotoType {
    Image = 'Image',
}

export enum ContactType {
    Recipient = 'Recipient',
}

export enum WalletAssetTabs {
    Tokens = 'Tokens',
    Activity = 'Activity',
}

export interface GasSetting {
    gasLimit?: string | undefined
    gasPrice?: string
    maxPriorityFeePerGas?: string
    maxFeePerGas?: string
    paymentToken?: string
}

export enum TransferTabType {
    Token = 'Token',
}
