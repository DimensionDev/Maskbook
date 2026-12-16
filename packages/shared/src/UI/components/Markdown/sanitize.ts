import { resolveIPFS_URL } from '@masknet/web3-shared-base'
import { defaultUrlTransform, type UrlTransform } from 'react-markdown'

interface HastNode {
    type: string
    value?: string
    tagName?: string
    properties?: { [property: string]: unknown }
    children?: HastNode[]
}

const ALLOWED_TAGS = new Set([
    'a',
    'abbr',
    'b',
    'bdi',
    'bdo',
    'blockquote',
    'br',
    'caption',
    'center',
    'cite',
    'code',
    'col',
    'colgroup',
    'dd',
    'del',
    'details',
    'dfn',
    'div',
    'dl',
    'dt',
    'em',
    'figcaption',
    'figure',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'i',
    'img',
    'ins',
    'kbd',
    'li',
    'mark',
    'ol',
    'p',
    'pre',
    'q',
    'rp',
    'rt',
    'ruby',
    's',
    'samp',
    'small',
    'span',
    'strike',
    'strong',
    'sub',
    'summary',
    'sup',
    'table',
    'tbody',
    'td',
    'tfoot',
    'th',
    'thead',
    'time',
    'tr',
    'tt',
    'u',
    'ul',
    'var',
    'wbr',
])

// Elements whose subtrees must be dropped completely (never unwrapped into text/DOM).
const STRIP_SUBTREE_TAGS = new Set([
    'applet',
    'audio',
    'base',
    'button',
    'canvas',
    'dialog',
    'embed',
    'fieldset',
    'form',
    'frame',
    'frameset',
    'head',
    'iframe',
    'label',
    'link',
    'math',
    'meta',
    'noembed',
    'noframes',
    'noscript',
    'object',
    'optgroup',
    'option',
    'portal',
    'script',
    'select',
    'style',
    'svg',
    'template',
    'textarea',
    'title',
    'video',
    'xmp',
])

const GLOBAL_ATTRIBUTES = new Set(['title', 'dir', 'lang', 'ariaHidden', 'ariaLabel'])

const TAG_ATTRIBUTES: { [tag: string]: ReadonlySet<string> } = {
    a: new Set(['href']),
    blockquote: new Set(['cite']),
    caption: new Set(['align']),
    col: new Set(['align', 'span']),
    colgroup: new Set(['align', 'span']),
    del: new Set(['dateTime']),
    details: new Set(['open']),
    div: new Set(['align']),
    h1: new Set(['align']),
    h2: new Set(['align']),
    h3: new Set(['align']),
    h4: new Set(['align']),
    h5: new Set(['align']),
    h6: new Set(['align']),
    hr: new Set(['align']),
    img: new Set(['src', 'alt', 'width', 'height', 'loading', 'decoding', 'align']),
    ins: new Set(['dateTime']),
    li: new Set(['value']),
    ol: new Set(['start', 'type', 'reversed']),
    p: new Set(['align']),
    q: new Set(['cite']),
    table: new Set(['align']),
    tbody: new Set(['align']),
    td: new Set(['align', 'colSpan', 'rowSpan', 'scope']),
    tfoot: new Set(['align']),
    th: new Set(['align', 'colSpan', 'rowSpan', 'scope']),
    thead: new Set(['align']),
    time: new Set(['dateTime']),
    tr: new Set(['align']),
}

const URL_ATTRIBUTES = new Set(['href', 'src', 'cite'])
const DIR_VALUES = new Set(['ltr', 'rtl', 'auto'])
const ALIGN_VALUES = new Set(['left', 'right', 'center', 'justify'])
const LOADING_VALUES = new Set(['lazy', 'eager'])
const DECODING_VALUES = new Set(['sync', 'async', 'auto'])
const SCOPE_VALUES = new Set(['row', 'col', 'rowgroup', 'colgroup'])
const OL_TYPE_VALUES = new Set(['1', 'a', 'A', 'i', 'I'])
const INTEGER_ATTRIBUTES = new Set(['colSpan', 'rowSpan', 'span', 'start', 'value'])
const DIMENSION_ATTRIBUTES = new Set(['width', 'height'])
const DIMENSION_RE = /^\d+(?:px|%)?$/u
const INTEGER_RE = /^\d+$/u
const CODE_LANGUAGE_RE = /^language-[\da-z_+-]+$/iu
const IPFS_PROTOCOL_RE = /^ip[fn]s:\/\//iu

function stripControlChars(input: string): string {
    let result = ''
    for (let i = 0; i < input.length; i += 1) {
        const code = input.codePointAt(i)!
        if (code > 0x1f && code !== 0x7f) {
            result += input[i]
        }
    }
    return result.trim()
}

function isAllowedPreTransformUrl(raw: string): boolean {
    const normalized = stripControlChars(raw)
    if (!normalized) return false
    if (IPFS_PROTOCOL_RE.test(normalized)) return true
    return defaultUrlTransform(normalized) !== ''
}

function sanitizeSafeUrl(raw: string): string {
    const normalized = stripControlChars(raw)
    if (!normalized) return ''
    return defaultUrlTransform(normalized)
}

function defaultResolveUrl(src: string): string {
    return resolveIPFS_URL(src) ?? ''
}

/**
 * Wraps a caller-supplied (or default IPFS) URL transform with strict protocol checks
 * before and after resolution so unsafe schemes such as `javascript:` or `data:` cannot
 * survive sanitization or bypass `react-markdown`'s default filter.
 */
export function createSafeUrlTransform(customTransform?: UrlTransform | null): UrlTransform {
    const resolver = customTransform ?? defaultResolveUrl
    return (value, key, node) => {
        if (!isAllowedPreTransformUrl(value)) return ''
        const resolved = resolver(value, key, node)
        return typeof resolved === 'string' ? sanitizeSafeUrl(resolved) : ''
    }
}

function sanitizeClassName(tagName: string, raw: unknown): string[] | undefined {
    const tokens =
        Array.isArray(raw) ? raw.filter((item): item is string => typeof item === 'string')
        : typeof raw === 'string' ? raw.split(/\s+/u).filter(Boolean)
        : []
    if (tokens.length === 0) return undefined

    let filtered: string[] = []
    if (tagName === 'ul') filtered = tokens.filter((token) => token === 'contains-task-list')
    else if (tagName === 'li') filtered = tokens.filter((token) => token === 'task-list-item')
    else if (tagName === 'code') filtered = tokens.filter((token) => CODE_LANGUAGE_RE.test(token))

    return filtered.length > 0 ? filtered : undefined
}

function sanitizeAttributeValue(key: string, value: unknown): string | number | boolean | undefined {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        return undefined
    }
    if (URL_ATTRIBUTES.has(key)) {
        if (typeof value !== 'string') return undefined
        const normalized = stripControlChars(value)
        return isAllowedPreTransformUrl(normalized) ? normalized : undefined
    }
    if (key === 'dir') {
        return typeof value === 'string' && DIR_VALUES.has(value.toLowerCase()) ? value.toLowerCase() : undefined
    }
    if (key === 'align') {
        return typeof value === 'string' && ALIGN_VALUES.has(value.toLowerCase()) ? value.toLowerCase() : undefined
    }
    if (key === 'loading') {
        return typeof value === 'string' && LOADING_VALUES.has(value.toLowerCase()) ? value.toLowerCase() : undefined
    }
    if (key === 'decoding') {
        return typeof value === 'string' && DECODING_VALUES.has(value.toLowerCase()) ? value.toLowerCase() : undefined
    }
    if (key === 'scope') {
        return typeof value === 'string' && SCOPE_VALUES.has(value.toLowerCase()) ? value.toLowerCase() : undefined
    }
    if (key === 'type') {
        return typeof value === 'string' && OL_TYPE_VALUES.has(value) ? value : undefined
    }
    if (INTEGER_ATTRIBUTES.has(key)) {
        if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? value : undefined
        return typeof value === 'string' && INTEGER_RE.test(value.trim()) ? value.trim() : undefined
    }
    if (DIMENSION_ATTRIBUTES.has(key)) {
        if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : undefined
        return typeof value === 'string' && DIMENSION_RE.test(value.trim()) ? value.trim() : undefined
    }
    if (key === 'open' || key === 'reversed') {
        return Boolean(value)
    }
    return value
}

function sanitizeNode(node: HastNode): HastNode[] {
    if (node.type === 'text') return [node]
    if (node.type !== 'element' || typeof node.tagName !== 'string') return []

    const tagName = node.tagName.toLowerCase()
    const rawProps = node.properties ?? {}

    if (tagName === 'input') {
        const type = typeof rawProps.type === 'string' ? rawProps.type.toLowerCase() : ''
        if (type !== 'checkbox') return []
        return [
            {
                type: 'element',
                tagName: 'input',
                properties: {
                    type: 'checkbox',
                    disabled: true,
                    checked: Boolean(rawProps.checked),
                },
                children: [],
            },
        ]
    }

    if (STRIP_SUBTREE_TAGS.has(tagName)) return []

    const sanitizedChildren = (node.children ?? []).flatMap((child) => sanitizeNode(child))

    if (!ALLOWED_TAGS.has(tagName)) {
        return sanitizedChildren
    }

    const allowedForTag = TAG_ATTRIBUTES[tagName]
    const nextProps: { [property: string]: unknown } = {}

    for (const [key, rawValue] of Object.entries(rawProps)) {
        if (key === 'className') {
            const safeClasses = sanitizeClassName(tagName, rawValue)
            if (safeClasses) nextProps.className = safeClasses
            continue
        }
        if (!GLOBAL_ATTRIBUTES.has(key) && !allowedForTag?.has(key)) continue
        const safeValue = sanitizeAttributeValue(key, rawValue)
        if (safeValue !== undefined) nextProps[key] = safeValue
    }

    return [
        {
            type: 'element',
            tagName,
            properties: nextProps,
            children: sanitizedChildren,
        },
    ]
}

function sanitizeTree(tree: HastNode) {
    if (!Array.isArray(tree.children)) return
    tree.children = tree.children.flatMap((child) => sanitizeNode(child))
}

/**
 * Default-deny HAST sanitizer plugin intended to run after `rehype-raw`.
 * Prevents ShadowRoot-escaping React 19 hoistable tags (`script`, `meta`, `link`, `title`,
 * `style`), active containers (`iframe`, `form`, `object`, `svg`, `math`), event handlers,
 * inline styles, DOM clobbering (`id`/`name`), and unsafe URL protocols.
 */
export function rehypeSanitizeMarkdown() {
    return sanitizeTree
}
