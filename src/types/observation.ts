export type ObservationStatus = 'queued' | 'processing' | 'ready' | 'failed'

export interface StatsRow {
  records: string
  pending: string
  failed: string
  categories: string
}
