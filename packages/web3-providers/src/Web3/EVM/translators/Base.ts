import { BigNumber } from 'bignumber.js'
import { GasOptionType, isLessThan, toFixed } from '@masknet/web3-shared-base'
import { ChainId, formatWeiToGwei, PayloadEditor, ProviderType, type Translator } from '@masknet/web3-shared-evm'
import type { ConnectionContext } from '../libs/ConnectionContext.js'
import { EVMHub } from '../apis/HubAPI.js'
import { EVMChainResolver } from '../apis/ResolverAPI.js'
import { quantityToHex } from '@masknet/shared-base'

export abstract class BaseTranslator implements Translator<ConnectionContext> {
    async encode(context: ConnectionContext) {
        const config = context.config
        if (!config || !PayloadEditor.fromPayload(context.request).gasConsuming) return

        // #region polyfill transaction config
        try {
            // add gas margin
            if (config.gas) {
                if (context.providerType === ProviderType.Firefly) {
                    config.gas = quantityToHex(config.gas)
                } else {
                    const gas = quantityToHex(
                        BigNumber.max(
                            quantityToHex(config.gas),
                            context.chainId === ChainId.Optimism ? 25_000 : 21_000,
                        ).toFixed(0),
                    )
                    config.gas = gas
                }
            }

            // add gas price
            const options = await EVMHub.getGasOptions(context.chainId, {
                chainId: context.chainId,
            })
            const slowOption = options?.[GasOptionType.SLOW]
            const normalOption = options?.[GasOptionType.NORMAL]

            // TODO: this field seems like not documented anywhere. should we just stop changing gasPrice?
            const legacyTransactionUsed = config.type === '0x0'

            if (!legacyTransactionUsed && EVMChainResolver.isFeatureSupported(context.chainId, 'EIP1559')) {
                delete config.gasPrice

                if (
                    slowOption?.suggestedMaxFeePerGas &&
                    normalOption &&
                    isLessThan(
                        config.maxPriorityFeePerGas ? formatWeiToGwei(config.maxPriorityFeePerGas) : 0,
                        slowOption.suggestedMaxPriorityFeePerGas,
                    )
                ) {
                    config.maxFeePerGas = quantityToHex(toFixed(normalOption.suggestedMaxFeePerGas, 0))
                    config.maxPriorityFeePerGas = quantityToHex(toFixed(normalOption.suggestedMaxPriorityFeePerGas, 0))
                }
            } else {
                delete config.maxFeePerGas
                delete config.maxPriorityFeePerGas

                if (slowOption && normalOption && isLessThan(config.gasPrice ?? 0, slowOption.suggestedMaxFeePerGas)) {
                    config.gasPrice = quantityToHex(toFixed(normalOption.suggestedMaxFeePerGas, 0))
                }
            }
        } catch (err) {
            console.error(err)
        }

        const overrideMaxFeePerGas = context.requestOptions.overrides?.maxFeePerGas
        const overrideMaxPriorityFeePerGas = context.requestOptions.overrides?.maxPriorityFeePerGas
        const overrideGasPrice = context.requestOptions.overrides?.gasPrice

        context.config = {
            ...config,
            maxFeePerGas: overrideMaxFeePerGas ? quantityToHex(overrideMaxFeePerGas) : config.maxFeePerGas,
            maxPriorityFeePerGas:
                overrideMaxPriorityFeePerGas ?
                    quantityToHex(overrideMaxPriorityFeePerGas)
                :   config.maxPriorityFeePerGas,
            gasPrice: overrideGasPrice ? quantityToHex(overrideGasPrice) : config.gasPrice,
        }
        // #endregion
    }

    async decode(context: ConnectionContext) {}
}
export class DefaultTranslator extends BaseTranslator {}
