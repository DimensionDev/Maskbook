import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
    sendTransaction: vi.fn(),
    signTransaction: vi.fn(),
    personalSign: vi.fn(),
    signTypedDataV4: vi.fn(),
}))

vi.mock('../../src/Firefly/EmbeddedWalletClient.js', () => ({
    FireflyEmbeddedWalletClient: mocks,
}))

const { createFireflyEmbeddedWallet, FireflyEmbeddedProvider } = await import(
    '../../src/Firefly/FireflyEmbeddedProvider.js'
)

const FROM = '0x1111111111111111111111111111111111111111'
const TO = '0x2222222222222222222222222222222222222222'

describe('FireflyEmbeddedProvider', () => {
    beforeEach(() => {
        mocks.sendTransaction.mockReset().mockResolvedValue('0xhash')
        mocks.signTransaction.mockReset().mockResolvedValue('0xsigned')
    })

    it.each([
        [137, '137'],
        [8453, '8453'],
        [56, '56'],
        [10n, '10'],
        ['0x89', '137'],
        ['0X2105', '8453'],
        ['42161', '42161'],
        [' 42220 ', '42220'],
    ])('preserves valid chainId %s as decimal %s for eth_sendTransaction', async (chainId, expected) => {
        const provider = new FireflyEmbeddedProvider(FROM)
        await provider.request({
            method: 'eth_sendTransaction',
            params: [{ from: FROM, to: TO, chainId, value: '0x1' }],
        })

        expect(mocks.sendTransaction).toHaveBeenCalledWith(
            expect.objectContaining({
                from: FROM,
                to: TO,
                chain_id: expected,
                value: '0x1',
            }),
        )
    })

    it('preserves numeric chainId for eth_signTransaction', async () => {
        const provider = new FireflyEmbeddedProvider(FROM)
        await provider.request({
            method: 'eth_signTransaction',
            params: [{ from: FROM, to: TO, chainId: 137 }],
        })

        expect(mocks.signTransaction).toHaveBeenCalledWith(
            expect.objectContaining({
                chain_id: '137',
            }),
        )
    })

    it.each([
        undefined,
        null,
        '',
        ' '.repeat(3),
        '0x',
        '0',
        '0x0',
        0,
        -1,
        1.5,
        NaN,
        Infinity,
        0n,
        -10n,
        '137abc',
        'NaN',
    ])('rejects missing or invalid chainId (%s) instead of falling back to mainnet', async (chainId) => {
        const wallet = createFireflyEmbeddedWallet(FROM)
        await wallet.switchChain(137 as never)
        const provider = await wallet.getEthereumProvider()

        await expect(
            provider.request({
                method: 'eth_sendTransaction',
                params: [{ from: FROM, to: TO, chainId }],
            }),
        ).rejects.toThrow(TypeError)

        await expect(
            provider.request({
                method: 'eth_signTransaction',
                params: [{ from: FROM, to: TO, chainId }],
            }),
        ).rejects.toThrow(TypeError)

        expect(mocks.sendTransaction).not.toHaveBeenCalled()
        expect(mocks.signTransaction).not.toHaveBeenCalled()
    })

    it('rejects missing transaction payload', async () => {
        const provider = new FireflyEmbeddedProvider(FROM)
        await expect(provider.request({ method: 'eth_sendTransaction', params: [] })).rejects.toThrow(TypeError)
        expect(mocks.sendTransaction).not.toHaveBeenCalled()
    })

    it('updates eth_chainId on wallet_switchEthereumChain without silently supplying tx chainId', async () => {
        const provider = new FireflyEmbeddedProvider(FROM)
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x89' }] })
        await expect(provider.request({ method: 'eth_chainId' })).resolves.toBe('0x89')
        await expect(
            provider.request({ method: 'eth_sendTransaction', params: [{ from: FROM, to: TO }] }),
        ).rejects.toThrow(TypeError)
    })
})
