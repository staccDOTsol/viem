import type { Chain } from '../../types/chain.js'
import type { RpcSchema } from '../../types/eip1193.js'
import type { HttpRpcClientOptions } from '../../utils/rpc/http.js'

import { type HttpTransport, type HttpTransportConfig, http } from './http.js'

export const HOLOSOL_EVM_BASE_URL = 'https://holosol.xyz'
export const HOLOSOL_X402_VERSION = 2
export const HOLOSOL_PAYMENT_REQUIRED_HEADER = 'PAYMENT-REQUIRED'
export const HOLOSOL_PAYMENT_SIGNATURE_HEADER = 'PAYMENT-SIGNATURE'
export const HOLOSOL_PAYMENT_RESPONSE_HEADER = 'PAYMENT-RESPONSE'

/**
 * Default mainnet x402 v2 facilitators (PayAI, Kobaru, Ultravioleta).
 */
export const HOLOSOL_PREFERRED_FACILITATORS = [
  'https://facilitator.payai.network',
  'https://facilitator.kobaru.io',
  'https://facilitator.ultravioletadao.xyz',
] as const

export type HolosolEvmChainInfo = Readonly<{
  slug: HolosolEvmChainSlug
  chainId: number
  caip2: `eip155:${number}`
  name: string
}>

/**
 * All 13 EVM chains served by Holosol x402 v2 SuperRPC (`https://holosol.xyz/evm/{chain}`).
 */
export const HOLOSOL_EVM_CHAINS = {
  ethereum: {
    slug: 'ethereum',
    chainId: 1,
    caip2: 'eip155:1',
    name: 'Ethereum',
  },
  base: {
    slug: 'base',
    chainId: 8453,
    caip2: 'eip155:8453',
    name: 'Base',
  },
  arbitrum: {
    slug: 'arbitrum',
    chainId: 42161,
    caip2: 'eip155:42161',
    name: 'Arbitrum One',
  },
  optimism: {
    slug: 'optimism',
    chainId: 10,
    caip2: 'eip155:10',
    name: 'OP Mainnet',
  },
  polygon: {
    slug: 'polygon',
    chainId: 137,
    caip2: 'eip155:137',
    name: 'Polygon PoS',
  },
  avalanche: {
    slug: 'avalanche',
    chainId: 43114,
    caip2: 'eip155:43114',
    name: 'Avalanche C-Chain',
  },
  bnb: {
    slug: 'bnb',
    chainId: 56,
    caip2: 'eip155:56',
    name: 'BNB Chain',
  },
  monad: {
    slug: 'monad',
    chainId: 143,
    caip2: 'eip155:143',
    name: 'Monad',
  },
  sei: {
    slug: 'sei',
    chainId: 1329,
    caip2: 'eip155:1329',
    name: 'Sei EVM',
  },
  xlayer: {
    slug: 'xlayer',
    chainId: 196,
    caip2: 'eip155:196',
    name: 'X Layer',
  },
  hyperevm: {
    slug: 'hyperevm',
    chainId: 999,
    caip2: 'eip155:999',
    name: 'HyperEVM',
  },
  elysium: {
    slug: 'elysium',
    chainId: 99901,
    caip2: 'eip155:99901',
    name: 'Elysium',
  },
  robinhood: {
    slug: 'robinhood',
    chainId: 4663,
    caip2: 'eip155:4663',
    name: 'Robinhood Chain',
  },
} as const satisfies Record<
  string,
  Readonly<{
    slug: string
    chainId: number
    caip2: `eip155:${number}`
    name: string
  }>
>

export type HolosolEvmChainSlug = keyof typeof HOLOSOL_EVM_CHAINS

export const HOLOSOL_EVM_CHAIN_BY_ID: Readonly<
  Record<number, HolosolEvmChainSlug>
> = Object.fromEntries(
  Object.values(HOLOSOL_EVM_CHAINS).map((info) => [info.chainId, info.slug]),
)

export type HolosolEvmChainInput =
  | HolosolEvmChainSlug
  | '4663'
  | number
  | Pick<Chain, 'id'>

export type HolosolPaymentRequirements = Readonly<{
  scheme: string
  network: string
  amount: string
  asset: string
  payTo: string
  maxTimeoutSeconds: number
  extra?: Readonly<Record<string, unknown>> | undefined
}>

export type HolosolPaymentResource = Readonly<{
  url: string
  description?: string | undefined
  mimeType?: string | undefined
  serviceName?: string | undefined
  tags?: readonly string[] | undefined
}>

export type HolosolPaymentRequired = Readonly<{
  x402Version: number
  error?: string | undefined
  resource?: HolosolPaymentResource | undefined
  accepts: readonly HolosolPaymentRequirements[]
  extensions?: Readonly<Record<string, unknown>> | undefined
}>

export type HolosolPaymentPayload = Readonly<{
  x402Version: number
  resource?: HolosolPaymentResource | undefined
  accepted: HolosolPaymentRequirements
  payload: Readonly<Record<string, unknown>>
  extensions?: Readonly<Record<string, unknown>> | undefined
}>

export type HolosolPaymentResponse = Readonly<{
  success: boolean
  transaction?: string | undefined
  network?: string | undefined
  payer?: string | undefined
  creditsCharged?: number | undefined
  creditsRemaining?: number | undefined
  sessionToken?: string | undefined
  errorReason?: string | undefined
}>

export type HolosolPaymentMetrics = Readonly<{
  execUs: number
  actualCredits: number
  creditsRemaining?: number | undefined
}>

export type HolosolPaymentPayHandler = (
  required: HolosolPaymentRequired,
  selectedRequirement: HolosolPaymentRequirements,
) => Promise<HolosolPaymentPayload> | HolosolPaymentPayload

export type HolosolRequirementSelectorOptions = {
  /** Optional hard cap on atomic `amount` accepted before invoking `payHandler`. */
  maxAmount?: bigint | number | string | undefined
  /** Prefer gasless rails advertising `extra.feePayer` or EIP-3009 `exact` (defaults to `true`). */
  preferGasless?: boolean | undefined
  /** Ordered facilitator URLs or substrings to prefer (defaults to PayAI, Kobaru, Ultravioleta). */
  preferredFacilitators?: readonly string[] | undefined
  /** Optional CAIP-2 network allowlist (e.g. `['eip155:8453']`). */
  preferredNetworks?: readonly string[] | undefined
  /** Optional scheme allowlist (e.g. `['exact']`). */
  preferredSchemes?: readonly string[] | undefined
}

export type HolosolX402FetchOptions = HolosolRequirementSelectorOptions & {
  /** Optional dApp identifier attached as `?app=<appId>` when not already present. */
  appId?: string | undefined
  /** Underlying fetch implementation (defaults to `globalThis.fetch`). */
  baseFetch?: HttpRpcClientOptions['fetchFn'] | undefined
  /** Optional hook fired whenever HTTP 402 is received and decoded. */
  onPaymentRequired?:
    | ((
        required: HolosolPaymentRequired,
        selectedRequirement: HolosolPaymentRequirements,
      ) => void)
    | undefined
  /** Optional hook fired whenever `PAYMENT-RESPONSE` is returned. */
  onPaymentResponse?:
    | ((
        response: HolosolPaymentResponse,
        metrics: HolosolPaymentMetrics,
      ) => void)
    | undefined
  /** Async callback invoked on HTTP 402 to produce a signed x402 v2 `PAYMENT-SIGNATURE` payload. */
  payHandler?: HolosolPaymentPayHandler | undefined
  /** Optional funded session token reused via `Authorization: Bearer <token>`. */
  sessionToken?: string | undefined
}

export type HolosolHttpTransportConfig<
  rpcSchema extends RpcSchema | undefined = undefined,
  raw extends boolean = false,
> = HttpTransportConfig<rpcSchema, raw> &
  Omit<HolosolX402FetchOptions, 'baseFetch'> & {
    /** Override Holosol gateway origin (defaults to `https://holosol.xyz`). */
    baseUrl?: string | undefined
  }

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof globalThis.btoa === 'function') {
    let binary = ''
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]!)
    }
    return globalThis.btoa(binary)
  }
  return Buffer.from(bytes).toString('base64')
}

function base64ToBytes(encoded: string): Uint8Array {
  const normalized = encoded.trim().replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(
    normalized.length + ((4 - (normalized.length % 4)) % 4),
    '=',
  )
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return bytes
  }
  return new Uint8Array(Buffer.from(padded, 'base64'))
}

export function encodeHolosolBase64Json(value: unknown): string {
  return bytesToBase64(new TextEncoder().encode(JSON.stringify(value)))
}

export function decodeHolosolBase64Json<T>(encoded: string): T {
  return JSON.parse(new TextDecoder().decode(base64ToBytes(encoded))) as T
}

export function resolveHolosolEvmChain(
  chain: HolosolEvmChainInput,
): HolosolEvmChainInfo {
  if (typeof chain === 'number') {
    const slug = HOLOSOL_EVM_CHAIN_BY_ID[chain]
    if (!slug) {
      throw new Error(
        `Unsupported Holosol EVM chain ID "${chain}". Supported IDs: ${Object.keys(HOLOSOL_EVM_CHAIN_BY_ID).join(', ')}`,
      )
    }
    return HOLOSOL_EVM_CHAINS[slug]
  }
  if (typeof chain === 'object' && chain !== null && 'id' in chain) {
    return resolveHolosolEvmChain(chain.id)
  }
  const normalized = String(chain).trim().toLowerCase()
  if (normalized === '4663') {
    return HOLOSOL_EVM_CHAINS.robinhood
  }
  if (normalized in HOLOSOL_EVM_CHAINS) {
    return HOLOSOL_EVM_CHAINS[normalized as HolosolEvmChainSlug]
  }
  const numericId = Number(normalized)
  if (Number.isInteger(numericId) && numericId in HOLOSOL_EVM_CHAIN_BY_ID) {
    return HOLOSOL_EVM_CHAINS[HOLOSOL_EVM_CHAIN_BY_ID[numericId]!]
  }
  throw new Error(
    `Unsupported Holosol EVM chain "${String(chain)}". Supported chains: ${Object.keys(HOLOSOL_EVM_CHAINS).join(', ')}`,
  )
}

/**
 * Resolves the Holosol x402 v2 SuperRPC endpoint URL for any of the 13 supported EVM chains
 * (`https://holosol.xyz/evm/{chain}`).
 */
export function resolveHolosolEvmUrl(
  chain: HolosolEvmChainInput,
  baseUrl = HOLOSOL_EVM_BASE_URL,
  appId?: string,
): string {
  const info = resolveHolosolEvmChain(chain)
  const origin = baseUrl.replace(/\/$/, '')
  const url = new URL(`${origin}/evm/${info.slug}`)
  if (appId) {
    url.searchParams.set('app', appId)
  }
  return url.toString()
}

function getFacilitatorUrl(req: HolosolPaymentRequirements): string {
  const facilitator = req.extra?.facilitator
  return typeof facilitator === 'string' ? facilitator.toLowerCase() : ''
}

function hasGaslessFeePayer(req: HolosolPaymentRequirements): boolean {
  const feePayer = req.extra?.feePayer
  return typeof feePayer === 'string' && feePayer.length > 0
}

function scoreRequirement(
  req: HolosolPaymentRequirements,
  preferredFacilitators: readonly string[],
  preferGasless: boolean,
): number {
  let score = 0
  if (preferGasless && hasGaslessFeePayer(req)) {
    score += 1000
  }
  const facilitator = getFacilitatorUrl(req)
  if (facilitator) {
    const idx = preferredFacilitators.findIndex((f) =>
      facilitator.includes(f.toLowerCase()),
    )
    if (idx !== -1) {
      score += 500 - idx * 50
    }
  }
  if (req.scheme === 'exact') {
    score += 25
  }
  return score
}

/**
 * Picks the highest-priority x402 v2 payment requirement from `PAYMENT-REQUIRED.accepts[]`.
 */
export function selectHolosolPaymentRequirement(
  required: HolosolPaymentRequired,
  options: HolosolRequirementSelectorOptions = {},
): HolosolPaymentRequirements {
  const {
    maxAmount,
    preferGasless = true,
    preferredFacilitators = HOLOSOL_PREFERRED_FACILITATORS,
    preferredNetworks,
    preferredSchemes,
  } = options

  let candidates = [...required.accepts]
  if (candidates.length === 0) {
    throw new Error('Holosol x402 PAYMENT-REQUIRED contains no accepts entries')
  }

  if (preferredNetworks && preferredNetworks.length > 0) {
    const networkMatches = candidates.filter((req) =>
      preferredNetworks.includes(req.network),
    )
    if (networkMatches.length > 0) {
      candidates = networkMatches
    }
  }

  if (preferredSchemes && preferredSchemes.length > 0) {
    const schemeMatches = candidates.filter((req) =>
      preferredSchemes.includes(req.scheme),
    )
    if (schemeMatches.length > 0) {
      candidates = schemeMatches
    }
  }

  candidates.sort(
    (a, b) =>
      scoreRequirement(b, preferredFacilitators, preferGasless) -
      scoreRequirement(a, preferredFacilitators, preferGasless),
  )

  const selected = candidates[0]!
  if (maxAmount !== undefined) {
    const maxAtomic = BigInt(maxAmount)
    const reqAtomic = BigInt(selected.amount)
    if (reqAtomic > maxAtomic) {
      throw new Error(
        `Holosol x402 payment amount ${reqAtomic.toString()} exceeds configured maxAmount ${maxAtomic.toString()}`,
      )
    }
  }

  return selected
}

function hasAuthHeader(headers: Headers): boolean {
  return headers.has('authorization') || headers.has('x-api-key')
}

/**
 * Creates a fetch function that negotiates Holosol x402 v2 HTTP `402 PAYMENT-REQUIRED`
 * challenges and caches `PAYMENT-RESPONSE.sessionToken` for Bearer session reuse.
 */
export function createHolosolX402Fetch(
  options: HolosolX402FetchOptions = {},
): NonNullable<HttpRpcClientOptions['fetchFn']> {
  const {
    appId,
    baseFetch,
    maxAmount,
    onPaymentRequired,
    onPaymentResponse,
    payHandler,
    preferGasless,
    preferredFacilitators,
    preferredNetworks,
    preferredSchemes,
  } = options

  let sessionToken = options.sessionToken

  return async (input, init) => {
    const rawFetch = baseFetch ?? globalThis.fetch

    let targetInput = input
    if (appId && (typeof input === 'string' || input instanceof URL)) {
      try {
        const parsed = new URL(input.toString())
        if (!parsed.searchParams.has('app')) {
          parsed.searchParams.set('app', appId)
        }
        targetInput = input instanceof URL ? parsed : parsed.toString()
      } catch {
        targetInput = input
      }
    }

    const buildHeaders = (
      extraHeaders?: Readonly<Record<string, string>>,
      useCachedSession = true,
    ): Headers => {
      const headers = new Headers(
        input instanceof Request ? input.headers : undefined,
      )
      if (init?.headers) {
        new Headers(init.headers).forEach((value, key) => {
          headers.set(key, value)
        })
      }
      if (useCachedSession && sessionToken && !hasAuthHeader(headers)) {
        headers.set('authorization', `Bearer ${sessionToken}`)
      }
      if (extraHeaders) {
        for (const [key, value] of Object.entries(extraHeaders)) {
          headers.set(key, value)
        }
      }
      return headers
    }

    let response = await rawFetch(targetInput, {
      ...init,
      headers: buildHeaders(),
    })

    if (response.status === 402 && payHandler) {
      const paymentRequiredHeader = response.headers.get(
        HOLOSOL_PAYMENT_REQUIRED_HEADER,
      )
      if (paymentRequiredHeader) {
        const required = decodeHolosolBase64Json<HolosolPaymentRequired>(
          paymentRequiredHeader,
        )
        const selectedRequirement = selectHolosolPaymentRequirement(required, {
          maxAmount,
          preferGasless,
          preferredFacilitators,
          preferredNetworks,
          preferredSchemes,
        })
        onPaymentRequired?.(required, selectedRequirement)
        const paymentPayload = await payHandler(required, selectedRequirement)
        const encodedSignature = encodeHolosolBase64Json(paymentPayload)

        sessionToken = undefined
        response = await rawFetch(targetInput, {
          ...init,
          headers: buildHeaders(
            {
              [HOLOSOL_PAYMENT_SIGNATURE_HEADER]: encodedSignature,
            },
            false,
          ),
        })
      }
    }

    const sessionHeader = response.headers.get('x-holosol-session')
    if (sessionHeader && sessionHeader.trim().length > 0) {
      sessionToken = sessionHeader.trim()
    }

    const paymentResponseHeader = response.headers.get(
      HOLOSOL_PAYMENT_RESPONSE_HEADER,
    )
    if (paymentResponseHeader) {
      const decoded = decodeHolosolBase64Json<HolosolPaymentResponse>(
        paymentResponseHeader,
      )
      if (
        typeof decoded.sessionToken === 'string' &&
        decoded.sessionToken.length > 0
      ) {
        sessionToken = decoded.sessionToken
      }
      if (onPaymentResponse) {
        const execUs = Number(response.headers.get('x-holosol-exec-us') ?? '0')
        const actualCredits = Number(
          response.headers.get('x-holosol-credits-charged') ??
            response.headers.get('x-holosol-actual-credits') ??
            '0',
        )
        const remainingRaw = response.headers.get('x-holosol-credits-remaining')
        const creditsRemaining =
          remainingRaw !== null
            ? Number(remainingRaw)
            : decoded.creditsRemaining
        onPaymentResponse(decoded, {
          actualCredits,
          creditsRemaining,
          execUs,
        })
      }
    }

    return response
  }
}

/**
 * @description Creates a Holosol x402 v2 SuperRPC HTTP transport for any of the 13
 * Holosol EVM chains (`https://holosol.xyz/evm/{chain}`, including Robinhood `4663`,
 * Base, Ethereum, Arbitrum, Optimism, Polygon, BNB, Avalanche, Monad, Sei, X Layer,
 * HyperEVM, and Elysium), with automatic HTTP `402 PAYMENT-REQUIRED` handling and
 * `PAYMENT-RESPONSE` session token reuse.
 */
export function holosolHttp<
  rpcSchema extends RpcSchema | undefined = undefined,
  raw extends boolean = false,
>(
  /** Holosol EVM chain slug, numeric chain ID (e.g. `4663`), viem `Chain`, or omitted to infer from client `chain`. */
  chain?: HolosolEvmChainInput | undefined,
  config: HolosolHttpTransportConfig<rpcSchema, raw> = {},
): HttpTransport<rpcSchema, raw> {
  const {
    appId,
    baseUrl = HOLOSOL_EVM_BASE_URL,
    fetchFn,
    key = 'holosolHttp',
    maxAmount,
    name = 'Holosol x402 HTTP JSON-RPC',
    onPaymentRequired,
    onPaymentResponse,
    payHandler,
    preferGasless,
    preferredFacilitators,
    preferredNetworks,
    preferredSchemes,
    sessionToken,
    ...httpConfig
  } = config

  return (params) => {
    const resolvedInput = chain ?? params.chain
    if (resolvedInput === undefined) {
      throw new Error(
        'holosolHttp() requires a Holosol EVM chain slug, chain ID, or client chain configuration.',
      )
    }
    const chainInfo = resolveHolosolEvmChain(resolvedInput)
    const url = resolveHolosolEvmUrl(chainInfo.slug, baseUrl, appId)

    const wrappedFetch =
      payHandler || sessionToken || onPaymentResponse || onPaymentRequired
        ? createHolosolX402Fetch({
            baseFetch: fetchFn,
            maxAmount,
            onPaymentRequired,
            onPaymentResponse,
            payHandler,
            preferGasless,
            preferredFacilitators,
            preferredNetworks: preferredNetworks ?? [chainInfo.caip2],
            preferredSchemes,
            sessionToken,
          })
        : fetchFn

    return http<rpcSchema, raw>(url, {
      ...httpConfig,
      fetchFn: wrappedFetch,
      key,
      name,
    })(params)
  }
}
