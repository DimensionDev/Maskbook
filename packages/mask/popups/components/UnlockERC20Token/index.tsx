import { memo, useMemo, useState } from 'react'
import { Box, Button, Link, TextField, Typography, useTheme } from '@mui/material'
import { makeStyles } from '@masknet/theme'
import { NUMERIC_INPUT_REGEXP_PATTERN, NetworkPluginID } from '@masknet/shared-base'
import { useChainContext, useChainIdSupport, useFungibleToken, useFungibleTokenBalance } from '@masknet/web3-hooks-base'
import { EVMExplorerResolver } from '@masknet/web3-providers'
import { CopyButton, TokenIcon } from '@masknet/shared'
import { Icons } from '@masknet/icons'
import { BigNumber } from 'bignumber.js'
import { isGreaterThan, isZero, leftShift, rightShift } from '@masknet/web3-shared-base'
import { GasSettingMenu } from '../GasSettingMenu/index.js'
import type { TransactionDetail } from '../../pages/Wallet/type.js'
import type { GasConfig } from '@masknet/web3-shared-evm'
import { Trans, useLingui } from '@lingui/react/macro'

const useStyles = makeStyles()((theme) => ({
    title: {
        fontSize: 18,
        fontWeight: 700,
        textAlign: 'center',
        lineHeight: '22px',
    },
    tips: {
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        color: theme.vars.palette.maskColor.second,
        marginTop: theme.spacing(1.25),
    },
    tokenInfo: {
        background: theme.vars.palette.maskColor.modalTitleBg,
        padding: theme.spacing(1),
        marginTop: theme.spacing(1.25),
        display: 'flex',
        alignItems: 'center',
        borderRadius: 99,
    },
    name: {
        fontSize: 12,
        fontWeight: 700,
        lineHeight: '16px',
    },
    address: {
        fontSize: 12,
        transform: 'scale(0.8333)',
        color: theme.vars.palette.maskColor.second,
        fontWeight: 400,
        transformOrigin: 'left',
    },
    link: {
        width: 16,
        height: 16,
        color: theme.vars.palette.maskColor.main,
    },
    amountInfo: {
        marginTop: theme.spacing(3.25),
        padding: theme.spacing(1.5),
        borderRadius: 8,
        border: `1px solid ${theme.vars.palette.maskColor.line}`,
        display: 'flex',
        flexDirection: 'column',
        rowGap: 10,
    },
    input: {
        paddingRight: '0px !important',
        background: theme.vars.palette.maskColor.input,
    },
    max: {
        fontWeight: 400,
        textTransform: 'uppercase',
    },
    spender: {
        color: theme.vars.palette.maskColor.second,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: '16px',
        display: 'flex',
        flexDirection: 'column',
    },
    spenderAddress: {
        marginTop: 4,
        color: theme.vars.palette.maskColor.main,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: '16px',
        display: 'flex',
        alignItems: 'center',
        columnGap: 4,
    },
    gasFeeTitle: {
        fontSize: 14,
        fontWeight: 700,
        color: theme.vars.palette.maskColor.second,
    },
}))

interface UnlockERC20TokenProps {
    transaction: TransactionDetail
    handleChange: (amount: string) => void
    onConfigChange: (config: GasConfig) => void
}

export const UnlockERC20Token = memo<UnlockERC20TokenProps>(function UnlockERC20Token({
    transaction,
    handleChange,
    onConfigChange,
}) {
    const { t } = useLingui()
    const { classes } = useStyles()
    const theme = useTheme()
    const [value, setValue] = useState('')

    const { chainId } = useChainContext<NetworkPluginID.PLUGIN_EVM>()
    const isSupport1559 = useChainIdSupport(NetworkPluginID.PLUGIN_EVM, 'EIP1559', chainId)

    const { data: token } = useFungibleToken(
        NetworkPluginID.PLUGIN_EVM,
        transaction.formattedTransaction?.tokenInAddress,
        undefined,
        { chainId },
    )

    const { data: balance = '0' } = useFungibleTokenBalance(
        NetworkPluginID.PLUGIN_EVM,
        transaction.formattedTransaction?.tokenInAddress,
    )

    const initConfig = useMemo(() => {
        if (!transaction?.computedPayload) return
        if (isSupport1559) {
            if (transaction.computedPayload.maxFeePerGas && transaction.computedPayload.maxPriorityFeePerGas)
                return {
                    maxFeePerGas: transaction.computedPayload.maxFeePerGas,
                    maxPriorityFeePerGas: transaction.computedPayload.maxPriorityFeePerGas,
                }
            return
        }

        if (!transaction.computedPayload.gasPrice) return

        return {
            gasPrice: transaction.computedPayload.gasPrice,
        }
    }, [transaction?.computedPayload, isSupport1559])

    const tips = useMemo(() => {
        if (isZero(value)) {
            return <Trans>The approval for this contract will be revoked in case of the amount is 0.</Trans>
        }
        if (isGreaterThan(value, leftShift(balance, token?.decimals))) {
            return (
                <Trans>
                    This allows the third party to spend all your token balance until it reaches the cap or you revoke
                    the spending cap. If this is not intended, consider setting a lower spending cap.
                </Trans>
            )
        }

        return (
            <Trans>
                This allows the third party to spend {value} {String(token?.symbol)} from your current balance.
            </Trans>
        )
    }, [value, balance, token])

    if (!transaction.formattedTransaction) return null

    return (
        <Box>
            <Typography className={classes.title}>
                <Trans>
                    Give permission to access <br /> your {token?.symbol || ''}?
                </Trans>
            </Typography>
            <Typography className={classes.tips}>
                <Trans>
                    By granting permission, you are allowing the following <br /> contract to access your funds
                </Trans>
            </Typography>
            <Box className={classes.tokenInfo}>
                <TokenIcon address={token?.address ?? ''} chainId={chainId} name={token?.name} size={24} disableBadge />
                <Box sx={{ width: '262px', mr: '18px', ml: 1 }}>
                    <Typography className={classes.name}>{token?.symbol}</Typography>
                    <Typography className={classes.address}>{token?.address}</Typography>
                </Box>
                {token?.address ?
                    <Box sx={{ display: 'flex', columnGap: 1, alignItems: 'center' }}>
                        <CopyButton text={token.address} size={16} />
                        <Link
                            href={EVMExplorerResolver.addressLink(chainId, token.address)}
                            className={classes.link}
                            target="_blank"
                            rel="noopener noreferrer">
                            <Icons.LinkOut size={16} />
                        </Link>
                    </Box>
                :   null}
            </Box>
            <Box className={classes.amountInfo}>
                <TextField
                    fullWidth
                    placeholder={t`Enter Max spend limit`}
                    value={value}
                    onChange={(e) => {
                        const nextValue = e.target.value
                        setValue(nextValue)
                        const trimmed = nextValue.trim()
                        if (!trimmed) {
                            handleChange('')
                            return
                        }
                        const shifted = rightShift(trimmed, token?.decimals)
                        handleChange(
                            shifted.isFinite() && !shifted.isNegative() ? shifted.toFixed(0, BigNumber.ROUND_DOWN) : '',
                        )
                    }}
                    slotProps={{
                        input: {
                            endAdornment: (
                                <Button
                                    variant="text"
                                    className={classes.max}
                                    onClick={() => {
                                        setValue(leftShift(balance, token?.decimals).toString())
                                        handleChange(balance)
                                    }}>
                                    <Trans>Max</Trans>
                                </Button>
                            ),
                            disableUnderline: true,
                            className: classes.input,
                            type: 'number',
                            inputProps: {
                                pattern: NUMERIC_INPUT_REGEXP_PATTERN,
                                min: 0,
                            },
                        },
                    }}
                />
                {value ?
                    <Typography
                        sx={{
                            fontSize: 12,
                            fontWeight: 700,
                            color:
                                isGreaterThan(value, leftShift(balance, token?.decimals)) ?
                                    theme.vars.palette.maskColor.danger
                                :   theme.vars.palette.maskColor.warn,
                        }}>
                        {tips}
                    </Typography>
                :   null}
                <Typography className={classes.name}>
                    <Trans>Spend limit requested by</Trans>
                </Typography>
                {transaction.formattedTransaction.popup?.spender ?
                    <Typography className={classes.spender} component="div">
                        <Trans>Contract</Trans>:
                        <Typography className={classes.spenderAddress}>
                            {transaction.formattedTransaction.popup?.spender}{' '}
                            <Link
                                target="_blank"
                                rel="noopener noreferrer"
                                href={EVMExplorerResolver.addressLink(
                                    chainId,
                                    transaction.formattedTransaction.popup.spender,
                                )}
                                className={classes.link}
                                style={{ color: theme.vars.palette.maskColor.second }}>
                                <Icons.LinkOut size={16} />
                            </Link>
                        </Typography>
                    </Typography>
                :   null}
            </Box>
            <Box sx={{ mt: 3.75, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography className={classes.gasFeeTitle}>
                    <Trans>Gas Fee</Trans>
                </Typography>
                {transaction.computedPayload.gas && initConfig ?
                    <GasSettingMenu
                        defaultGasLimit={transaction.computedPayload.gas}
                        defaultGasConfig={initConfig}
                        onChange={onConfigChange}
                    />
                :   null}
            </Box>
        </Box>
    )
})
