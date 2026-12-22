import { Icons } from '@masknet/icons'
import { NetworkPluginID } from '@masknet/shared-base'
import { useChainContext } from '@masknet/web3-hooks-base'
import { getRegisteredWeb3Providers } from '@masknet/web3-providers'
import { memo, useMemo } from 'react'

interface Props {
    size?: number
    className?: string
}
export const WalletAvatar = memo<Props>(function WalletAvatar({ size = 30, className }) {
    const { providerType } = useChainContext<NetworkPluginID.PLUGIN_EVM>()

    const providerIcon = useMemo(
        () => getRegisteredWeb3Providers(NetworkPluginID.PLUGIN_EVM).find((x) => x.type === providerType)?.icon,
        [providerType],
    )

    if (providerIcon) return <img src={providerIcon} width={size} height={size} className={className} />
    return <Icons.MaskBlue size={size} className={className} />
})
