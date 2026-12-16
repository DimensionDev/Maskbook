import type { Manifest } from 'webextension-polyfill'

export const CanRequestDynamically: Manifest.OptionalPermission[] = [
    'clipboardRead',
    'clipboardWrite',
    'notifications',
    'webRequestBlocking',
]
