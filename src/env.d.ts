import type { ShuddhoApi } from './shuddho-api'

declare global {
  interface Window {
    shuddho: ShuddhoApi
  }
}

export {}
