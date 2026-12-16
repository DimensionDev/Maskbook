import type { Subscription } from 'use-subscription'
import type { Emitter } from '@servie/events'
import type { ECKeyIdentifier, Account, Wallet, SignMessage } from '@masknet/shared-base'

export namespace WalletAPI {
    export interface ProviderEvents<ChainId, ProviderType> {
        /** Emit when the chain id changed. */
        chainId: [string]
        /** Emit when the accounts changed. */
        accounts: [string[]]
        /** Emit when the site connects with a provider. */
        connect: [Account<ChainId>]
        /** Emit when the site disconnect with a provider. */
        disconnect: [ProviderType]
    }

    export interface ProviderOptions<ChainId> {
        chainId: ChainId
        account?: string
    }

    export interface WalletConnectIOContext {
        /** Open walletconnect dialog */
        openWalletConnectDialog(uri: string): Promise<void>
        /** Close walletconnect dialog */
        closeWalletConnectDialog(): void
    }
    export type SignWithPersona = (
        message: SignMessage,
        identifier?: ECKeyIdentifier,
        silent?: boolean,
    ) => Promise<string>
    export interface IOContext {
        WalletConnectContext: WalletConnectIOContext
    }
    export interface Provider<ChainId, ProviderType> {
        readonly ready: boolean
        readonly readyPromise?: Promise<void> | undefined
        readonly emitter: Emitter<ProviderEvents<ChainId, ProviderType>>

        readonly subscription?: {
            account: Subscription<string>
            chainId: Subscription<ChainId>
            wallets: Subscription<Wallet[]>
        }

        /** connection status */
        readonly connected: boolean
        /** Post-constructor code */
        setup?(): void
        /** Switch to the designate chain. */
        switchChain(chainId: ChainId): Promise<void>
        /** Create the connection. */
        connect(chainId?: ChainId, address?: string, silent?: boolean): Promise<Account<ChainId>>
        /** Dismiss the connection. */
        disconnect(): Promise<void>
    }
}
