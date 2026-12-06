export const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
} as const

export const NO_STORE_HEADERS = {
  ...PUBLIC_CORS_HEADERS,
  'Cache-Control': 'no-store',
} as const
