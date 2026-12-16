import { ChainId } from '@masknet/web3-shared-evm'
import type { ConnectionContext } from '../libs/ConnectionContext.js'
import { BaseTranslator } from './Base.js'
import { quantityToHex } from '@masknet/shared-base'

export class AstarTranslator extends BaseTranslator {
    override async encode(context: ConnectionContext): Promise<void> {
        await super.encode(context)
        if (context.chainId !== ChainId.Astar) return
        if (!context.config) return

        context.config = {
            ...context.config,
            maxFeePerGas: context.config.maxFeePerGas ? quantityToHex(context.config.maxFeePerGas) : undefined,
            maxPriorityFeePerGas:
                context.config.maxPriorityFeePerGas ? quantityToHex(context.config.maxPriorityFeePerGas) : undefined,
            // rpc hack, alchemy rpc must pass gas parameter
            gas: '0x135168',
        }
    }
}
