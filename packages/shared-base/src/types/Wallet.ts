export interface Wallet {
    id: string
    /** the user define wallet name. Default address.prefix(6) */
    name: string
    /** the address of wallet */
    address: string
    /** record created at */
    createdAt: Date
    /** only abstract wallet has owner */
    owner?: string
    /** record updated at */
    updatedAt: Date
    /** persona identifier */
    identifier?: string
}
