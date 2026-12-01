// Formatação em português do Brasil, num só lugar, para que a mesma
// informação apareça sempre do mesmo jeito em todas as telas.

const MONEY = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

const CIVIL_DATE = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' })

const CIVIL_DAY_MONTH = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
})

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

const LOCAL_DATE = new Intl.DateTimeFormat('pt-BR')

const LONG_DATE = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** Valor em centavos inteiros como "R$ 1.234,56". */
export function formatMoney(cents: number): string {
  return MONEY.format(cents / 100)
}

/** Data civil "AAAA-MM-DD" (sem fuso) como "15/11/2026". */
export function formatCivilDate(value: string): string {
  return CIVIL_DATE.format(new Date(`${value}T00:00:00Z`))
}

/** Data civil "AAAA-MM-DD" como "15/11", para listas do ano corrente. */
export function formatCivilDayMonth(value: string): string {
  return CIVIL_DAY_MONTH.format(new Date(`${value}T00:00:00Z`))
}

/** Instante ISO como data local "15/11/2026". */
export function formatLocalDate(value: string): string {
  return LOCAL_DATE.format(new Date(value))
}

/** Instante ISO como "15/11/2026, 14:30" no fuso deste computador. */
export function formatDateTime(value: string): string {
  return DATE_TIME.format(new Date(value))
}

/** "segunda-feira, 30 de novembro", com a inicial maiúscula. */
export function formatLongToday(now: Date = new Date()): string {
  const text = LONG_DATE.format(now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Tamanho de arquivo legível: "412 KB", "1,8 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = value >= 10 ? 0 : 1
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: digits })} ${units[unit]}`
}

/** Plural simples: plural(2, 'parcela', 'parcelas') → "2 parcelas". */
export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? one : many}`
}
