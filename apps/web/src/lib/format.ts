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

const MONTH_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const

/** Data civil "AAAA-MM-DD" separada para a folhinha: { day: "10", month: "dez" }. */
export function civilLeaf(value: string): { day: string; month: string } {
  const [, month, day] = value.split('-')
  return {
    day: String(Number(day)),
    month: MONTH_SHORT[Number(month) - 1] ?? '',
  }
}

/** Hoje como data civil "AAAA-MM-DD", no fuso deste computador. */
export function localCivilToday(now: Date = new Date()): string {
  const offset = now.getTimezoneOffset() * 60_000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

/** Dias inteiros entre duas datas civis "AAAA-MM-DD" (later - earlier). */
export function civilDaysBetween(earlier: string, later: string): number {
  const start = Date.parse(`${earlier}T00:00:00Z`)
  const end = Date.parse(`${later}T00:00:00Z`)
  return Math.round((end - start) / 86_400_000)
}

/** Saudação pela hora do dia: "Bom dia", "Boa tarde" ou "Boa noite". */
export function greetingFor(now: Date = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

const NAME_LINKS = new Set(['da', 'das', 'de', 'do', 'dos', 'e'])

/** Iniciais da etiqueta da pasta: primeira e última palavra do nome. */
export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word !== '' && !NAME_LINKS.has(word.toLowerCase()))
  if (words.length === 0) return '?'
  const first = words[0].charAt(0)
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : ''
  return `${first}${last}`.toUpperCase()
}

const MONTH_LONG = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

/** Mês de uma data civil "AAAA-MM-DD": { short: "dez", long: "dezembro", year }. */
export function civilMonth(value: string): {
  short: string
  long: string
  year: number
} {
  const [year, month] = value.split('-').map(Number)
  return {
    short: MONTH_SHORT[month - 1] ?? '',
    long: MONTH_LONG[month - 1] ?? '',
    year,
  }
}

const COMPACT_MONEY = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})

/** Valor curto para eixo e rótulo de gráfico: "R$ 5 mil", "R$ 1,2 mi". */
export function formatCompactMoney(cents: number): string {
  return COMPACT_MONEY.format(cents / 100)
}

/** Percentual inteiro, sem casas: 0,256 → "26%". */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`
}
