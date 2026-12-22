import { quantityToHex, toHex, type Account } from '@masknet/shared-base'
import { queryClient } from '@masknet/shared-base-ui'
import { ERC20Abi } from '@masknet/web3-contracts/types/ERC20.js'
import {
    createNonFungibleTokenContract,
    type FungibleToken,
    type NonFungibleTokenContract,
    type TransactionStatusType,
} from '@masknet/web3-shared-base'
import {
    AccountTransaction,
    AddressType,
    createAccount,
    createERC20Token,
    EthereumMethodType,
    getEthereumConstant,
    getTokenConstant,
    getTransactionStatusType,
    isEmptyHex,
    isEIP7702Delegation,
    isNativeTokenAddress,
    isValidAddress,
    parseStringOrBytes32,
    SchemaType,
    type Block,
    type ChainId,
    type NetworkType,
    type ProviderType,
    type Signature,
    type Transaction,
    type TransactionDetailed,
    type TransactionReceipt,
    type TransactionSignature,
} from '@masknet/web3-shared-evm'
import { first, omit } from 'lodash-es'
import {
    decodeFunctionResult,
    encodeFunctionData,
    multicall3Abi,
    type Address,
    type BlockTag,
    type Hash,
    type GetFeeHistoryParameters,
} from 'viem'
import type { BaseConnectionOptions } from '../../../entry-types.js'
import type { BaseConnection } from '../../Base/apis/Connection.js'
import type { ConnectionOptionsProvider } from '../../Base/apis/ConnectionOptions.js'
import type { EVMConnectionOptions } from '../types/index.js'
import { ConnectionOptionsReadonlyAPI } from './ConnectionOptionsReadonlyAPI.js'
import { EVMContractReadonlyAPI } from './ContractReadonlyAPI.js'
import { EVMRequestReadonlyAPI } from './RequestReadonlyAPI.js'
import { EVMChainResolver } from './ResolverAPI.js'

/** Canonical Multicall3 deployment, same address on every chain it exists on. */
const MULTICALL3_ADDRESS = '0xcA11bde05977b3631167028862bE2a173976CA11'

export class EVMConnectionReadonlyAPI
    implements
        BaseConnection<
            ChainId,
            AddressType,
            SchemaType,
            ProviderType,
            Signature,
            Transaction,
            TransactionReceipt,
            TransactionDetailed,
            TransactionSignature
        >
{
    static Default = new EVMConnectionReadonlyAPI()

    constructor(protected options?: EVMConnectionOptions) {
        this.Contract = new EVMContractReadonlyAPI(this.options)
        this.Request = new EVMRequestReadonlyAPI(this.options)
        this.ConnectionOptions = new ConnectionOptionsReadonlyAPI(this.options)
    }

    protected Request
    protected Contract
    protected ConnectionOptions: ConnectionOptionsProvider<ChainId, ProviderType, NetworkType, Transaction>

    getWeb3Provider(initial?: EVMConnectionOptions) {
        return this.Request.getWeb3Provider(initial)
    }

    async connect(initial?: EVMConnectionOptions): Promise<Account<ChainId>> {
        throw new Error('Method not implemented.')
    }

    async disconnect(initial?: EVMConnectionOptions): Promise<void> {
        throw new Error('Method not implemented.')
    }

    async renameWallet(address: string, name: string, initial?: EVMConnectionOptions): Promise<void> {
        throw new Error('Method not implemented.')
    }

    async removeWallet(address: string, password?: string, initial?: EVMConnectionOptions): Promise<void> {
        throw new Error('Method not implemented.')
    }

    async resetAllWallets(initial?: EVMConnectionOptions): Promise<void> {
        throw new Error('Method not implemented.')
    }

    async approveFungibleToken(
        address: string,
        recipient: string,
        amount: string,
        initial?: EVMConnectionOptions,
    ): Promise<string> {
        throw new Error('Method not implemented.')
    }

    async transferFungibleToken(
        address: string,
        recipient: string,
        amount: string,
        memo?: string,
        initial?: EVMConnectionOptions,
    ): Promise<string> {
        throw new Error('Method not implemented.')
    }

    async getGasPrice(initial?: EVMConnectionOptions): Promise<string> {
        return (await this.Request.getViem(initial).getGasPrice()).toString()
    }

    getFeeHistory(initial: EVMConnectionOptions, options: GetFeeHistoryParameters) {
        return this.Request.getViem(initial).getFeeHistory(options)
    }

    async getAddressType(address: string, initial?: EVMConnectionOptions): Promise<AddressType | undefined> {
        if (!isValidAddress(address)) return
        const code = await this.getCode(address, initial)
        // EIP-7702 delegated EOA: still an EOA, not a contract.
        if (isEIP7702Delegation(code)) return AddressType.ExternalOwned
        return isEmptyHex(code) ? AddressType.ExternalOwned : AddressType.Contract
    }

    async getSchemaType(address: string, initial?: EVMConnectionOptions): Promise<SchemaType | undefined> {
        const ERC165_INTERFACE_ID = '0x01ffc9a7'
        const EIP5516_INTERFACE_ID = '0x8314f22b'
        const EIP5192_INTERFACE_ID = '0xb45a3c0e'
        const ERC721_INTERFACE_ID = '0x80ac58cd'
        const ERC1155_INTERFACE_ID = '0xd9b67a26'

        try {
            const options = this.ConnectionOptions.fill(initial)
            const erc165Contract = this.Contract.getERC165Contract(address)

            const [isERC165, isERC721] = await Promise.all([
                this.Contract.readContract(erc165Contract, 'supportsInterface', [ERC165_INTERFACE_ID], options),
                this.Contract.readContract(erc165Contract, 'supportsInterface', [ERC721_INTERFACE_ID], options),
            ])

            if (isERC165 && isERC721) return SchemaType.ERC721

            const isERC1155 = await this.Contract.readContract(
                erc165Contract,
                'supportsInterface',
                [ERC1155_INTERFACE_ID],
                options,
            )
            if (isERC165 && isERC1155) return SchemaType.ERC1155

            const [isEIP5516, isEIP5192] = await Promise.all([
                this.Contract.readContract(erc165Contract, 'supportsInterface', [EIP5516_INTERFACE_ID], options),
                this.Contract.readContract(erc165Contract, 'supportsInterface', [EIP5192_INTERFACE_ID], options),
            ])

            if (isEIP5516 || isEIP5192) return SchemaType.SBT

            const isERC20 = await this.getCode(address, options)
            if (!isEmptyHex(isERC20)) return SchemaType.ERC20

            return
        } catch {
            return
        }
    }

    async getNonFungibleTokenContract(
        address: string,
        schema?: SchemaType,
        initial?: EVMConnectionOptions,
    ): Promise<NonFungibleTokenContract<ChainId, SchemaType>> {
        const options = this.ConnectionOptions.fill(initial)
        const actualSchema = schema ?? (await this.getSchemaType(address, options))

        // ERC1155
        if (actualSchema === SchemaType.ERC1155) {
            const contractERC721 = this.Contract.getERC721Contract(address)
            const results = await Promise.allSettled([
                this.Contract.readContract(contractERC721, 'name', [], options),
                this.Contract.readContract(contractERC721, 'symbol', [], options),
            ])

            const [name, symbol] = results.map((result) =>
                result.status === 'fulfilled' ? String(result.value ?? '') : '',
            )

            return createNonFungibleTokenContract(
                options.chainId,
                SchemaType.ERC1155,
                address,
                name ?? 'Unknown Token',
                symbol ?? 'UNKNOWN',
            )
        }

        // ERC721
        const contract = this.Contract.getERC721Contract(address)
        const results = await Promise.allSettled([
            this.Contract.readContract(contract, 'name', [], options),
            this.Contract.readContract(contract, 'symbol', [], options),
        ])

        const [name, symbol] = results.map((result) =>
            result.status === 'fulfilled' ? String(result.value ?? '') : '',
        )

        return createNonFungibleTokenContract<ChainId, SchemaType.ERC721>(
            options.chainId,
            SchemaType.ERC721,
            address,
            name ?? 'Unknown Token',
            symbol ?? 'UNKNOWN',
        )
    }

    createAccount(initial?: BaseConnectionOptions<ChainId, ProviderType, Transaction>): Account<ChainId> {
        const options = this.ConnectionOptions.fill(initial)
        const account = createAccount()
        return {
            account: account.address,
            chainId: options.chainId,
            privateKey: account.privateKey,
        }
    }

    async switchChain(chainId: ChainId, initial?: EVMConnectionOptions): Promise<void> {
        throw new Error('Method not implemented.')
    }

    async getNativeTokenBalance(initial?: EVMConnectionOptions): Promise<string> {
        const options = this.ConnectionOptions.fill(initial)
        if (!isValidAddress(options.account)) return '0'
        return this.getBalance(options.account, options)
    }

    async getFungibleTokenBalance(
        address: string,
        schema?: SchemaType,
        initial?: EVMConnectionOptions,
    ): Promise<string> {
        const options = this.ConnectionOptions.fill(initial)

        // Native
        if (!address || isNativeTokenAddress(address)) return this.getNativeTokenBalance(options)

        // ERC20
        const contract = this.Contract.getERC20Contract(address)
        return (
            (
                await this.Contract.readContract(contract, 'balanceOf', [options.account as Address], options)
            )?.toString() ?? '0'
        )
    }

    async getFungibleTokensBalance(
        listOfAddress: string[],
        initial?: EVMConnectionOptions,
    ): Promise<{ [property: string]: string }> {
        if (!listOfAddress.length) return {}

        const options = this.ConnectionOptions.fill(initial)
        const NATIVE_TOKEN_ADDRESS = getTokenConstant(options.chainId, 'NATIVE_TOKEN_ADDRESS')
        const entities: Array<[string, string]> = []

        if (listOfAddress.some(isNativeTokenAddress)) {
            entities.push([NATIVE_TOKEN_ADDRESS ?? '', await this.getBalance(options.account, options)])
        }
        const listOfNonNativeAddress = listOfAddress.filter((x) => !isNativeTokenAddress(x))
        const BALANCE_CHECKER_ADDRESS = getEthereumConstant(options.chainId, 'BALANCE_CHECKER_ADDRESS')

        if (listOfNonNativeAddress.length) {
            // the balance checker is not deployed on every chain (Robinhood, Zora,
            // Pulse, ...): fall back to batched balanceOf reads through Multicall3
            const balances =
                BALANCE_CHECKER_ADDRESS ?
                    await this.getBalancesInChunks(
                        BALANCE_CHECKER_ADDRESS,
                        options.account as Address,
                        listOfNonNativeAddress as Address[],
                        options,
                    )
                :   await this.getBalancesWithMulticall3(options.account, listOfNonNativeAddress, options)
            listOfNonNativeAddress.forEach((x, i) => {
                entities.push([x, balances[i]?.toString() ?? '0'])
            })
        }
        return Object.fromEntries(entities)
    }

    /**
     * The balance checker reverts as a whole when a single token reverts (dead
     * contracts are common on long token lists), and oversized batches can hit
     * the node's eth_call gas cap. Query in chunks and bisect failing chunks,
     * zeroing out individually reverting tokens.
     */
    private async getBalancesInChunks(
        balanceCheckerAddress: string,
        account: Address,
        tokens: Address[],
        options: EVMConnectionOptions,
    ): Promise<readonly bigint[]> {
        const contract = this.Contract.getBalanceCheckerContract(balanceCheckerAddress)
        const readBalances = async (chunk: Address[]): Promise<readonly bigint[]> => {
            if (!chunk.length) return []
            try {
                return ((await this.Contract.readContract(
                    contract,
                    'balances',
                    [[account], chunk],
                    // cannot check the sender's balance in the same contract
                    { ...options, from: undefined },
                )) ?? []) as readonly bigint[]
            } catch {
                if (chunk.length === 1) return [0n]
                const mid = Math.floor(chunk.length / 2)
                const [left, right] = await Promise.all([
                    readBalances(chunk.slice(0, mid)),
                    readBalances(chunk.slice(mid)),
                ])
                return [...left, ...right]
            }
        }
        const CHUNK_SIZE = 100
        const chunks = Array.from({ length: Math.ceil(tokens.length / CHUNK_SIZE) }, (_, i) =>
            tokens.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
        )
        return (await Promise.all(chunks.map(readBalances))).flat()
    }

    /**
     * Fallback for chains without a deployed balance checker: batch balanceOf
     * reads through the canonical Multicall3 contract. Individual token calls
     * may fail, but RPC and Multicall3 failures must propagate to the caller.
     */
    private async getBalancesWithMulticall3(
        account: string,
        tokens: string[],
        options: EVMConnectionOptions,
    ): Promise<readonly bigint[]> {
        const readBalances = async (chunk: string[]): Promise<readonly bigint[]> => {
            if (!chunk.length) return []
            const callData = encodeFunctionData({
                abi: ERC20Abi,
                functionName: 'balanceOf',
                args: [account as Address],
            })
            const results = await this.Request.getViem(options).readContract({
                // descriptor-built chains are absent from viem's chain registry, resolve Multicall3 ourselves
                address: MULTICALL3_ADDRESS,
                abi: multicall3Abi,
                functionName: 'aggregate3',
                args: [
                    chunk.map((target) => ({
                        target: target as Address,
                        allowFailure: true,
                        callData,
                    })),
                ],
            })
            return results.map(({ success, returnData }) => {
                if (!success) return 0n
                try {
                    return decodeFunctionResult({
                        abi: ERC20Abi,
                        functionName: 'balanceOf',
                        data: returnData,
                    })
                } catch {
                    // Non-standard tokens may return malformed data even when the low-level call succeeds.
                    return 0n
                }
            })
        }
        const CHUNK_SIZE = 100
        const chunks = Array.from({ length: Math.ceil(tokens.length / CHUNK_SIZE) }, (_, i) =>
            tokens.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
        )
        return (await Promise.all(chunks.map(readBalances))).flat()
    }

    getNativeToken(initial?: EVMConnectionOptions): Promise<FungibleToken<ChainId, SchemaType>> {
        const options = this.ConnectionOptions.fill(initial)
        const token = EVMChainResolver.nativeCurrency(options.chainId)
        if (!token) throw new Error('Failed to create native token.')
        return Promise.resolve(token)
    }

    async getFungibleToken(
        address: string,
        initial?: EVMConnectionOptions,
    ): Promise<FungibleToken<ChainId, SchemaType>> {
        const options = this.ConnectionOptions.fill(initial)

        // Native
        if (!address || isNativeTokenAddress(address)) return this.getNativeToken(options)

        // ERC20
        const contract = this.Contract.getERC20Contract(address)
        const bytes32Contract = this.Contract.getERC20Bytes32Contract(address)
        const results = await queryClient.fetchQuery({
            staleTime: 600_000,

            queryKey: ['fungibleToken', options.chainId, address, contract, options, bytes32Contract],
            queryFn: async () => {
                return Promise.allSettled([
                    this.Contract.readContract(contract, 'name', [], options),
                    this.Contract.readContract(bytes32Contract, 'name', [], options),
                    this.Contract.readContract(contract, 'symbol', [], options),
                    this.Contract.readContract(bytes32Contract, 'symbol', [], options),
                    this.Contract.readContract(contract, 'decimals', [], options),
                ])
            },
        })
        const [name, nameBytes32, symbol, symbolBytes32, decimals] = results.map((result) =>
            result.status === 'fulfilled' ? result.value : '',
        ) as string[]
        return createERC20Token(
            options.chainId,
            address,
            parseStringOrBytes32(name, toHex(nameBytes32), 'Unknown Token'),
            parseStringOrBytes32(symbol, toHex(symbolBytes32), 'UNKNOWN'),
            typeof decimals === 'string' ? Number.parseInt(decimals || '0', 10) : decimals,
        )
    }

    async getAccount(initial?: EVMConnectionOptions) {
        const options = this.ConnectionOptions.fill(initial)
        const accounts = await this.Request.request<string[]>(
            {
                method: EthereumMethodType.eth_accounts,
                params: [],
            },
            options,
        )
        return first(accounts) ?? ''
    }

    async getChainId(initial?: EVMConnectionOptions) {
        const options = this.ConnectionOptions.fill(initial)
        const chainId = await this.Request.request<string>(
            {
                method: EthereumMethodType.eth_chainId,
                params: [],
            },
            options,
        )
        return Number.parseInt(chainId, 16)
    }

    getBlockTag(blockTag: BlockTag, initial?: EVMConnectionOptions): Promise<Block | null> {
        return this.Request.getViem(initial).getBlock({ blockTag })
    }

    getBlockNumber(initial?: EVMConnectionOptions) {
        return this.Request.getViem(initial).getBlockNumber().then(Number)
    }

    getBalance(address: string, initial?: EVMConnectionOptions) {
        return this.Request.getViem(initial)
            .getBalance({ address: address as Address, blockTag: 'latest' })
            .then((balance) => balance.toString())
    }

    getCode(address: string, initial?: EVMConnectionOptions) {
        return this.Request.getViem(initial)
            .getCode({ address: address as Address })
            .then((code) => code ?? '0x')
    }

    async getTransaction(hash: string, initial?: EVMConnectionOptions) {
        try {
            return await this.Request.getViem(initial).getTransaction({ hash: hash as Hash })
        } catch {
            return null
        }
    }

    async estimateTransaction(transaction: Transaction, fallback = 21_000, initial?: EVMConnectionOptions) {
        try {
            const options = this.ConnectionOptions.fill(initial)
            return await this.Request.request<string>(
                {
                    method: EthereumMethodType.eth_estimateGas,
                    params: [
                        new AccountTransaction({
                            from: options.account,
                            chainId: options.chainId,
                            ...transaction,
                        }).fill(omit(options.overrides, ['gas', 'gasPrice', 'maxPriorityFeePerGas', 'maxFeePerGas'])),
                    ],
                },
                options,
            )
        } catch {
            return quantityToHex(fallback)
        }
    }

    getTransactionReceipt(hash: string, initial?: EVMConnectionOptions) {
        return this.Request.getViem(initial)
            .getTransactionReceipt({ hash: hash as Hash })
            .catch(() => null) as Promise<TransactionReceipt | null>
    }

    async getTransactionStatus(hash: string, initial?: EVMConnectionOptions): Promise<TransactionStatusType> {
        const receipt = await this.getTransactionReceipt(hash, initial)
        return getTransactionStatusType(receipt)
    }

    async getTransactionNonce(address: string, initial?: EVMConnectionOptions) {
        return this.Request.getViem(initial).getTransactionCount({ address: address as Address, blockTag: 'latest' })
    }

    signMessage(
        type: 'message' | 'typedData' | Omit<string, 'message' | 'typedData'>,
        message: string,
        initial?: EVMConnectionOptions,
    ): Promise<string> {
        throw new Error('Method not implemented.')
    }

    async signTransaction(transaction: Transaction, initial?: EVMConnectionOptions): Promise<string> {
        throw new Error('Method not implemented.')
    }

    signTransactions(transactions: Transaction[], initial?: EVMConnectionOptions): Promise<string[]> {
        throw new Error('Method not implemented.')
    }

    async sendTransaction(transaction: Transaction, initial?: EVMConnectionOptions): Promise<string> {
        throw new Error('Method not implemented.')
    }

    sendSignedTransaction(signature: string, initial?: EVMConnectionOptions) {
        return this.Request.request<string>(
            {
                method: EthereumMethodType.eth_sendRawTransaction,
                params: [signature],
            },
            initial,
        )
    }
}

export const EVMWeb3Readonly = EVMConnectionReadonlyAPI.Default
