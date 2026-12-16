import { Trans } from '@lingui/react/macro'
import { Icons } from '@masknet/icons'
import { NetworkPluginID, toHex } from '@masknet/shared-base'
import { makeStyles } from '@masknet/theme'
import { useAccount, useChainContext, usePrivyWallet, useWeb3State } from '@masknet/web3-hooks-base'
import { GasOptionType, MessageStateType, TransactionDescriptorType } from '@masknet/web3-shared-base'
import {
    ChainId,
    createJsonRpcRequest,
    createJsonRpcResponse,
    ErrorEditor,
    formatEthereumAddress,
    PayloadEditor,
    type GasConfig,
} from '@masknet/web3-shared-evm'
import { Box, Button, Typography } from '@mui/material'
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { produce } from 'immer'
import { compact, mapValues, omit } from 'lodash-es'
import { useCallback, useEffect, useState } from 'react'
import { useLatest } from 'react-use'
import { TransactionPreview } from '../../../components/TransactionPreview/index.js'
import { UnlockERC20Token } from '../../../components/UnlockERC20Token/index.js'
import type { TransactionDetail } from '../type.js'
import type { InteractionItemProps } from './interaction.js'
import { decodeAbiParameters, encodeAbiParameters, hexToBigInt } from 'viem'

const useStyles = makeStyles()((theme) => ({
    text: {
        fontSize: 12,
        fontWeight: 700,
        lineHeight: '16px',
    },
    arrowIcon: {
        transition: 'transform 150ms cubic-bezier(0.4, 0, 0.2, 1) 0ms',
        marginLeft: 0.5,
    },
    expand: {
        transform: 'rotate(180deg)',
    },
    transactionDetail: {
        padding: theme.spacing(1.5),
        margin: theme.spacing(2, 0),
        border: `1px solid ${theme.vars.palette.maskColor.line}`,
        borderRadius: 8,
        display: 'flex',
        flexDirection: 'column',
        rowGap: 10,
    },
    document: {
        color: theme.vars.palette.maskColor.second,
    },
    data: {
        fontSize: 12,
        fontWeight: 700,
        color: theme.vars.palette.maskColor.second,
        wordBreak: 'break-all',
    },
    itemTitle: {
        fontSize: 12,
        fontWeight: 700,
        color: theme.vars.palette.maskColor.second,
    },
    itemValue: {
        fontSize: 12,
        fontWeight: 700,
    },
}))
const approveParametersType = [
    {
        name: 'spender',
        type: 'address',
    },
    {
        name: 'value',
        type: 'uint256',
    },
] as const

let mockingPrivyPid = Date.now() // Use unix timestamp as pid to avoid duplicate mocking
export function TransactionRequest(props: InteractionItemProps) {
    const account = useAccount()
    const privyWallet = usePrivyWallet(account)
    const { currentRequest: request, setConfirmAction } = props
    const { classes, cx } = useStyles()
    const [gasConfig, _setGasConfig] = useState<GasConfig | undefined>()
    const [approvedAmount, setApproveAmount] = useState('')
    const { Message, TransactionFormatter } = useWeb3State(NetworkPluginID.PLUGIN_EVM)
    const { chainId } = useChainContext<NetworkPluginID.PLUGIN_EVM>()

    let transaction: TransactionDetail
    {
        const client = useQueryClient()
        const queryKey = ['popup', 'wallet', 'interaction', request.ID, chainId]
        // eslint-disable-next-line @tanstack/query/exhaustive-deps
        ;({ data: transaction } = useSuspenseQuery({
            queryKey,
            networkMode: 'always',
            queryFn: async (): Promise<TransactionDetail> => {
                const payload = createJsonRpcRequest(0, request.request.arguments)
                const computedPayload = PayloadEditor.fromPayload(payload).config
                const formattedTransaction = await TransactionFormatter?.formatTransaction(chainId, computedPayload)

                const transactionContext = await TransactionFormatter?.createTransactionContext(
                    chainId,
                    computedPayload,
                )

                return {
                    ...request.request.options,
                    payload,
                    computedPayload,
                    formattedTransaction,
                    transactionContext,
                }
            },
        }))
        const latest = useLatest(queryKey)
        useEffect(() => {
            client.refetchQueries({ queryKey: latest.current })
        }, [TransactionFormatter, client])
    }

    setConfirmAction(async () => {
        let params = structuredClone(request.request.arguments.params)
        if (approvedAmount) {
            if (!transaction.formattedTransaction?._tx.data) return

            const [spender, _approvedAmount] = decodeAbiParameters(
                approveParametersType,
                `0x${transaction.formattedTransaction._tx.data.slice(10)}`,
            )

            const parametersString = encodeAbiParameters(approveParametersType, [
                spender,
                approvedAmount.startsWith('0x') ? hexToBigInt(approvedAmount as `0x${string}`) : BigInt(approvedAmount),
            ]).slice(2)

            const result = `${transaction.formattedTransaction._tx.data.slice(0, 10)}${parametersString}`

            params = compact(
                request.request.arguments.params.map((x) =>
                    x === 'latest' ?
                        chainId === ChainId.Celo ?
                            undefined
                        :   x
                    :   {
                            ...x,
                            data: result,
                        },
                ),
            )
        }

        params = compact(
            params.map((x) => {
                if (x === 'latest') {
                    if (chainId === ChainId.Celo) return
                    return x
                }

                const gasLimit = gasConfig?.gas ?? x.gas ?? x.gasLimit
                return {
                    ...x,
                    ...(gasConfig &&
                        mapValues(omit(gasConfig, 'gasOptionType'), (value, key) => {
                            if (key === 'gasCurrency' || !value) return
                            return toHex(value)
                        })),
                    gasLimit: gasLimit === undefined ? undefined : toHex(gasLimit),
                    chainId: toHex(x.chainId ?? chainId),
                    nonce: x.nonce === undefined ? undefined : toHex(x.nonce),
                }
            }),
        )

        const updatedArguments = {
            ...request.request.arguments,
            params,
        }

        if (privyWallet) {
            const provider = await privyWallet.getEthereumProvider()
            const result: string = await provider.request(updatedArguments)
            // TODO:
            // eslint-disable-next-line react-compiler/react-compiler
            mockingPrivyPid += 1
            await Message?.updateMessage(request.ID, {
                request: {
                    ...request.request,
                    arguments: updatedArguments,
                },
                response: createJsonRpcResponse(mockingPrivyPid, result),
                state: MessageStateType.APPROVED,
            })
            return
        }

        const response = await Message?.approveAndSendRequest(request.ID, {
            arguments: updatedArguments,
            options: {
                ...request.request.options,
            },
        })
        const editor = response ? ErrorEditor.from(null, response) : undefined
        if (editor?.presence) throw editor.error
    })

    const setGasConfig = useCallback(
        (gasConfig: GasConfig) => {
            _setGasConfig(gasConfig)
            Message?.updateMessage(
                request.ID,
                produce(request, (draft) => {
                    if (gasConfig.gasOptionType) draft.request.options.gasOptionType = gasConfig.gasOptionType
                    if (gasConfig.gasOptionType === GasOptionType.CUSTOM) {
                        draft.request.options.gas = gasConfig.gas
                        if ('gasPrice' in gasConfig) {
                            if (gasConfig.gasPrice) draft.request.options.gasPrice = gasConfig.gasPrice
                        } else {
                            if (gasConfig.maxFeePerGas) draft.request.options.maxFeePerGas = gasConfig.maxFeePerGas
                            if (gasConfig.maxPriorityFeePerGas)
                                draft.request.options.maxPriorityFeePerGas = gasConfig.maxPriorityFeePerGas
                        }
                    } else if (gasConfig.gasOptionType) {
                        // remove them to use new default next time.
                        delete draft.request.options.gas
                        delete draft.request.options.gasPrice
                        delete draft.request.options.maxFeePerGas
                        delete draft.request.options.maxPriorityFeePerGas
                    }
                }),
            )
        },
        [Message],
    )

    const isUnlockERC20 = transaction.formattedTransaction?.popup?.spender

    const [expand, setExpand] = useState(
        transaction.formattedTransaction?.type === TransactionDescriptorType.DEPLOYMENT,
    )
    const FullTransactionDetails =
        expand ?
            <Box className={classes.transactionDetail} sx={{ marginBottom: 16 }}>
                {transaction.formattedTransaction?.popup?.spender && approvedAmount ?
                    <>
                        <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 1.25 }}>
                            <Typography className={classes.itemTitle}>
                                <Trans>Approve amount</Trans>
                            </Typography>
                            <Typography className={classes.itemValue}>{approvedAmount}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', columnGap: 1.25 }}>
                            <Trans>
                                <Typography className={classes.itemTitle}>Granted to </Typography>
                                <Typography className={classes.itemValue}>
                                    {formatEthereumAddress(transaction.formattedTransaction.popup.spender, 4)}
                                </Typography>
                            </Trans>
                        </Box>
                    </>
                :   null}
                <Box sx={{ display: 'flex', columnGap: 0.5, alignItems: 'center' }}>
                    <Icons.Documents className={classes.document} size={16} />
                    <Typography className={classes.text}>
                        <Trans>Data</Trans>
                    </Typography>
                </Box>
                {transaction.formattedTransaction?.popup?.method ?
                    <Typography className={classes.text}>
                        <Trans>Function: {transaction.formattedTransaction.popup.method}</Trans>
                    </Typography>
                :   null}
                {transaction.formattedTransaction?._tx.data ?
                    <Typography className={classes.data}>{transaction.formattedTransaction._tx.data}</Typography>
                :   null}
            </Box>
        :   null
    const hasTransactionDetails = Boolean(
        (transaction.formattedTransaction?.popup?.spender && approvedAmount) ||
            transaction.formattedTransaction?.popup?.method ||
            transaction.formattedTransaction?._tx.data,
    )
    const ViewFullTransactionDetailsButton =
        hasTransactionDetails ?
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', mt: 2 }}>
                <Button variant="text" onClick={() => setExpand(!expand)}>
                    <Typography className={classes.text}>
                        <Trans>View full transaction details</Trans>
                    </Typography>
                    <Icons.ArrowDrop size={16} className={cx(classes.arrowIcon, expand ? classes.expand : undefined)} />
                </Button>
            </Box>
        :   null

    const main =
        isUnlockERC20 ?
            <UnlockERC20Token onConfigChange={setGasConfig} transaction={transaction} handleChange={setApproveAmount} />
        :   <TransactionPreview transaction={transaction} onConfigChange={setGasConfig} />
    return (
        <>
            {main}
            {ViewFullTransactionDetailsButton}
            {FullTransactionDetails}
        </>
    )
}
