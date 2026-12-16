import { Convert } from 'pvtsutils'
import { toHex as viem_toHex, type ByteArray, type Hex } from 'viem'

export function fromBase64URL(x: string) {
    return new Uint8Array(Convert.FromBase64Url(x))
}

export function toBase64URL(x: BufferSource) {
    return Convert.ToBase64Url(x)
}

export function toBase64(x: BufferSource) {
    return Convert.ToBase64(x)
}

const HEX_QUANTITY_RE = /^0x[\da-f]+$/iu
const DECIMAL_INTEGER_RE = /^\d+$/u

export function toHex(value: string | number | bigint | boolean | ByteArray): Hex {
    if (typeof value === 'string') {
        if (HEX_QUANTITY_RE.test(value)) return value as Hex
        if (DECIMAL_INTEGER_RE.test(value)) return viem_toHex(BigInt(value))
    }
    return viem_toHex(value)
}

export function toBigInt(value: string | number | bigint | boolean | ByteArray): bigint {
    if (typeof value === 'bigint') return value
    if (typeof value === 'number') {
        if (!Number.isSafeInteger(value)) {
            throw new RangeError(`Expected a safe integer for bigint conversion, received: ${value}`)
        }
        return BigInt(value)
    }
    if (typeof value === 'boolean') return value ? 1n : 0n
    if (typeof value === 'string') {
        if (HEX_QUANTITY_RE.test(value) || DECIMAL_INTEGER_RE.test(value)) return BigInt(value)
        throw new RangeError(`Invalid integer string for bigint conversion: ${JSON.stringify(value)}`)
    }
    return BigInt(viem_toHex(value))
}

/**
 * Encodes an unsigned integer EVM quantity as a hex string without falling back to
 * UTF-8 text encoding for decimals, scientific notation, or arbitrary strings.
 */
export function quantityToHex(value: string | number | bigint): Hex {
    const parsed = toBigInt(value)
    if (parsed < 0n) {
        throw new RangeError(`Expected a non-negative integer quantity, received: ${parsed}`)
    }
    return viem_toHex(parsed)
}

export function fromHex(x: string) {
    if (x.startsWith('0x')) x = x.slice(2)
    return new Uint8Array(Convert.FromHex(x))
}
