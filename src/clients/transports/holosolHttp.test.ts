import { describe, expect, test, vi } from 'vitest'

import { createPublicClient } from '../createPublicClient.js'
import {
  createHolosolX402Fetch,
  decodeHolosolBase64Json,
  encodeHolosolBase64Json,
  HOLOSOL_EVM_CHAINS,
  HOLOSOL_PAYMENT_REQUIRED_HEADER,
  HOLOSOL_PAYMENT_RESPONSE_HEADER,
  HOLOSOL_PAYMENT_SIGNATURE_HEADER,
  HOLOSOL_X402_VERSION,
  type HolosolPaymentPayload,
  type HolosolPaymentRequired,
  holosolHttp,
  resolveHolosolEvmUrl,
  selectHolosolPaymentRequirement,
} from './holosolHttp.js'

const ALL_13_CHAINS = [
  ['ethereum', 1],
  ['base', 8453],
  ['arbitrum', 42161],
  ['optimism', 10],
  ['polygon', 137],
  ['avalanche', 43114],
  ['bnb', 56],
  ['monad', 143],
  ['sei', 1329],
  ['xlayer', 196],
  ['hyperevm', 999],
  ['elysium', 99901],
  ['robinhood', 4663],
] as const

function makeSampleEvmPaymentRequired(
  slug: string,
  chainId: number,
): HolosolPaymentRequired {
  return {
    x402Version: HOLOSOL_X402_VERSION,
    error: 'PAYMENT-SIGNATURE header or funded session token required',
    resource: {
      url: `https://holosol.xyz/evm/${slug}`,
      serviceName: 'Holosol x402 SuperRPC',
      description: `EVM JSON-RPC (${slug})`,
      mimeType: 'application/json',
    },
    accepts: [
      {
        scheme: 'exact',
        network: 'eip155:1',
        amount: '100',
        asset: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
        payTo: '0x8A193833B5a78dB53E70e3a4a4f9bbb5975F3FC1',
        maxTimeoutSeconds: 60,
        extra: {
          facilitator: 'https://facilitator.ultravioletadao.xyz',
          symbol: 'USDC',
          decimals: 6,
        },
      },
      {
        scheme: 'exact',
        network: `eip155:${chainId}`,
        amount: '100',
        asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        payTo: '0x8A193833B5a78dB53E70e3a4a4f9bbb5975F3FC1',
        maxTimeoutSeconds: 60,
        extra: {
          facilitator: 'https://facilitator.payai.network',
          symbol: 'USDC',
          decimals: 6,
        },
      },
    ],
  }
}

describe('holosolHttp', () => {
  test('resolves all 13 Holosol EVM chains by slug, chainId, and Chain object', () => {
    expect(Object.keys(HOLOSOL_EVM_CHAINS)).toHaveLength(13)

    for (const [slug, chainId] of ALL_13_CHAINS) {
      const expected = `https://holosol.xyz/evm/${slug}`
      expect(resolveHolosolEvmUrl(slug)).toBe(expected)
      expect(resolveHolosolEvmUrl(chainId)).toBe(expected)
      expect(resolveHolosolEvmUrl({ id: chainId })).toBe(expected)
    }

    // Robinhood 4663 string alias + appId parameter
    expect(resolveHolosolEvmUrl('4663')).toBe(
      'https://holosol.xyz/evm/robinhood',
    )
    expect(resolveHolosolEvmUrl(4663, undefined, 'viem-demo')).toBe(
      'https://holosol.xyz/evm/robinhood?app=viem-demo',
    )
  })

  test('rejects unsupported chains with clear error', () => {
    expect(() => resolveHolosolEvmUrl(99999999)).toThrow(
      /Unsupported Holosol EVM chain ID/i,
    )
    expect(() => holosolHttp()({})).toThrow(/requires a Holosol EVM chain/i)
  })

  test('selects matching EVM chain requirement and enforces maxAmount', () => {
    const required = makeSampleEvmPaymentRequired('base', 8453)
    const selected = selectHolosolPaymentRequirement(required, {
      preferredNetworks: ['eip155:8453'],
    })
    expect(selected.network).toBe('eip155:8453')
    expect(selected.extra?.facilitator).toBe(
      'https://facilitator.payai.network',
    )
    expect(() =>
      selectHolosolPaymentRequirement(required, { maxAmount: 50 }),
    ).toThrow(/exceeds configured maxAmount/i)
  })

  test('negotiates HTTP 402 -> sign -> retry -> 200 and reuses sessionToken via createPublicClient', async () => {
    const required = makeSampleEvmPaymentRequired('robinhood', 4663)
    const seenUrls: string[] = []
    const seenAuths: Array<string | null> = []
    const onPaymentResponse = vi.fn()

    const fetchFn = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url
        const headers = new Headers(init?.headers)
        seenUrls.push(url)
        seenAuths.push(headers.get('authorization'))

        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
          id: number
          method: string
        }

        if (headers.get('authorization') === 'Bearer viem_sess_4663') {
          return new Response(
            JSON.stringify({
              jsonrpc: '2.0',
              id: parsedBody.id,
              result: '0x1238',
            }),
            {
              status: 200,
              headers: {
                'content-type': 'application/json',
                [HOLOSOL_PAYMENT_RESPONSE_HEADER]: encodeHolosolBase64Json({
                  success: true,
                  transaction: 'session-debit',
                  network: 'eip155:4663',
                  creditsCharged: 2,
                  creditsRemaining: 98,
                  sessionToken: 'viem_sess_4663',
                }),
                'x-holosol-exec-us': '390',
                'x-holosol-actual-credits': '2',
                'x-holosol-credits-remaining': '98',
              },
            },
          )
        }

        const sigHdr = headers.get(HOLOSOL_PAYMENT_SIGNATURE_HEADER)
        if (!sigHdr) {
          return new Response(JSON.stringify({ error: 'Payment Required' }), {
            status: 402,
            statusText: 'Payment Required',
            headers: {
              'content-type': 'application/json',
              [HOLOSOL_PAYMENT_REQUIRED_HEADER]:
                encodeHolosolBase64Json(required),
            },
          })
        }

        const payload = decodeHolosolBase64Json<HolosolPaymentPayload>(sigHdr)
        expect(payload.x402Version).toBe(2)
        expect(payload.accepted.network).toBe('eip155:4663')
        expect(payload.payload.signature).toBe('0xmock_eip3009_sig')

        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: parsedBody.id,
            result: '0x1237',
          }),
          {
            status: 200,
            headers: {
              'content-type': 'application/json',
              [HOLOSOL_PAYMENT_RESPONSE_HEADER]: encodeHolosolBase64Json({
                success: true,
                transaction: '0xsettledhash',
                network: 'eip155:4663',
                creditsCharged: 2,
                creditsRemaining: 100,
                sessionToken: 'viem_sess_4663',
              }),
              'x-holosol-exec-us': '480',
              'x-holosol-actual-credits': '2',
              'x-holosol-credits-remaining': '100',
            },
          },
        )
      },
    )

    const payHandler = vi.fn(async (req: HolosolPaymentRequired, selected) => ({
      x402Version: HOLOSOL_X402_VERSION,
      resource: req.resource,
      accepted: selected,
      payload: { signature: '0xmock_eip3009_sig' },
    }))

    const client = createPublicClient({
      cacheTime: 0,
      transport: holosolHttp(4663, {
        appId: 'viem-test',
        fetchFn,
        onPaymentResponse,
        payHandler,
        retryCount: 0,
      }),
    })

    const block1 = await client.getBlockNumber({ cacheTime: 0 })
    const block2 = await client.getBlockNumber({ cacheTime: 0 })

    expect(block1).toBe(0x1237n)
    expect(block2).toBe(0x1238n)
    expect(payHandler).toHaveBeenCalledTimes(1)
    expect(seenUrls).toEqual([
      'https://holosol.xyz/evm/robinhood?app=viem-test',
      'https://holosol.xyz/evm/robinhood?app=viem-test',
      'https://holosol.xyz/evm/robinhood?app=viem-test',
    ])
    expect(seenAuths[2]).toBe('Bearer viem_sess_4663')
    expect(onPaymentResponse).toHaveBeenCalledTimes(2)
  })

  test('re-negotiates cleanly when cached sessionToken expires with HTTP 402', async () => {
    const required = makeSampleEvmPaymentRequired('base', 8453)
    let retryAuthHeader: string | null = 'unset'

    const baseFetch = vi.fn(
      async (_input: string | URL | Request, init?: RequestInit) => {
        const headers = new Headers(init?.headers)
        if (headers.get('authorization') === 'Bearer stale_evm_tok') {
          return new Response(JSON.stringify({ error: 'Session Expired' }), {
            status: 402,
            headers: {
              'content-type': 'application/json',
              [HOLOSOL_PAYMENT_REQUIRED_HEADER]:
                encodeHolosolBase64Json(required),
            },
          })
        }
        if (headers.has(HOLOSOL_PAYMENT_SIGNATURE_HEADER)) {
          retryAuthHeader = headers.get('authorization')
          return new Response(
            JSON.stringify({ jsonrpc: '2.0', id: 1, result: '0x2105' }),
            {
              status: 200,
              headers: {
                'content-type': 'application/json',
                [HOLOSOL_PAYMENT_RESPONSE_HEADER]: encodeHolosolBase64Json({
                  success: true,
                  sessionToken: 'fresh_evm_tok',
                }),
              },
            },
          )
        }
        if (headers.get('authorization') === 'Bearer fresh_evm_tok') {
          return new Response(
            JSON.stringify({ jsonrpc: '2.0', id: 2, result: '0x2105' }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          )
        }
        return new Response('unexpected', { status: 500 })
      },
    )

    const payHandler = vi.fn(async (req, selected) => ({
      x402Version: HOLOSOL_X402_VERSION,
      resource: req.resource,
      accepted: selected,
      payload: { signature: '0xreauth' },
    }))

    const x402Fetch = createHolosolX402Fetch({
      baseFetch,
      payHandler,
      sessionToken: 'stale_evm_tok',
    })

    const res1 = await x402Fetch('https://holosol.xyz/evm/base', {
      method: 'POST',
    })
    expect(res1.status).toBe(200)
    expect(retryAuthHeader).toBeNull()
    expect(payHandler).toHaveBeenCalledTimes(1)

    const res2 = await x402Fetch('https://holosol.xyz/evm/base', {
      method: 'POST',
    })
    expect(res2.status).toBe(200)
    expect(payHandler).toHaveBeenCalledTimes(1)
  })

  test('infers chain from createPublicClient({ chain }) when chain arg is omitted and passes through free probes without payHandler', async () => {
    const fetchFn = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url
        expect(url).toBe('https://holosol.xyz/evm/base')
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as {
          id: number
        }
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: parsedBody.id,
            result: '0x2105',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      },
    )

    const client = createPublicClient({
      chain: {
        id: 8453,
        name: 'Base',
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: { default: { http: ['https://mainnet.base.org'] } },
      },
      transport: holosolHttp(undefined, { fetchFn }),
    })

    const chainId = await client.getChainId()
    expect(chainId).toBe(8453)
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
})
