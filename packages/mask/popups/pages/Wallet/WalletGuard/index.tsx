import { memo } from 'react'
import { Outlet } from 'react-router-dom'
import { ChainContextProvider, useAccount } from '@masknet/web3-hooks-base'
import { ConnectWalletEmptyState } from '../components/ConnectWalletEmptyState/index.js'
import { WalletHeader } from '../components/WalletHeader/index.js'

export const WalletGuard = memo(function WalletGuard() {
    const account = useAccount()

    if (!account) return <ConnectWalletEmptyState />

    return (
        <ChainContextProvider account={account}>
            <WalletHeader />
            <Outlet />
        </ChainContextProvider>
    )
})
