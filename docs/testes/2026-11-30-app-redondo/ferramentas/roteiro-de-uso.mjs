// Uso: npm i playwright-core; node roteiro-de-uso.mjs <pasta-de-saida>
// Precisa da API em 127.0.0.1:8000 (banco descartável já povoado por
// povoar-dados-sinteticos.py) e do Vite em localhost:5173.
// Roteiro de teste de uso real: cada passo faz a ação como o proprietário faria,
// confere o resultado na tela e tira um print. Dados 100% sintéticos.
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = process.argv[2] ?? './roteiro'
mkdirSync(OUT, { recursive: true })
// Chromium do Playwright; troque por outro caminho com CHROME_PATH.
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ??
    `${process.env.HOME}/.cache/ms-playwright/chromium-1187/chrome-linux/chrome`,
})
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  acceptDownloads: true,
})
const page = await context.newPage()
const pageErrors = []
page.on('pageerror', (e) => pageErrors.push(e.message))

const results = []
let n = 0
async function step(name, fn) {
  n += 1
  const id = String(n).padStart(2, '0')
  try {
    const detail = await fn()
    await page.waitForTimeout(350)
    await page.screenshot({ path: `${OUT}/${id}-${name}.png` })
    results.push({ id, name, ok: true, detail: detail ?? '' })
    console.log(`OK   ${id} ${name} ${detail ?? ''}`)
  } catch (error) {
    await page.screenshot({ path: `${OUT}/${id}-${name}-FALHOU.png` })
    results.push({ id, name, ok: false, detail: String(error).slice(0, 300) })
    console.log(`FAIL ${id} ${name} ${String(error).slice(0, 300)}`)
  }
}
const expectVisible = async (locator, what) => {
  await locator.first().waitFor({ state: 'visible', timeout: 6000 })
  return what
}
const nav = (label) => page.locator('.workspace-nav button', { hasText: label }).click()

// PDF sintético mínimo para anexar.
const pdfPath = `${OUT}/procuracao-sintetica.pdf`
writeFileSync(
  pdfPath,
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000052 00000 n \n0000000101 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n164\n%%EOF\n',
)

await page.goto('http://localhost:5173/')

await step('entrar', async () => {
  await page.getByLabel('E-mail').fill('proprietario@deltaforce-demo.com.br')
  await page.getByLabel('Senha').fill('SenhaSintetica#2026')
  await page.getByRole('button', { name: 'Entrar' }).click()
  return expectVisible(page.getByRole('heading', { name: 'Início' }), 'Início aberto')
})

let overdueBefore = ''
await step('inicio-numeros', async () => {
  const figure = page.locator('.home-figure', { hasText: 'Parcelas em atraso' })
  await figure.waitFor()
  overdueBefore = (await figure.locator('.home-figure__value').innerText()).trim()
  return `parcelas em atraso = ${overdueBefore}`
})

await step('inicio-valor-por-devedor', async () => {
  const row = page.locator('.attention-row', { hasText: 'Antônio Marcos Ribeiro' })
  const amount = (await row.locator('.attention-row__amount').innerText()).replace(/\s/g, ' ').trim()
  if (amount !== 'R$ 3.000,00') throw new Error(`valor = ${amount}`)
  return `Antônio deve ${amount}`
})

await step('abrir-quem-pede-atencao', async () => {
  await page.locator('.attention-row', { hasText: 'Maria Aparecida Souza' }).click()
  await expectVisible(page.getByRole('heading', { level: 1, name: 'Maria Aparecida Souza' }), '')
  return expectVisible(page.getByText('Parcela em atraso desde 15/11/2026'), 'pasta abre com faixa de atraso')
})

await step('anexar-pelo-cabecalho', async () => {
  await page.getByRole('button', { name: 'Anexar documento' }).first().click()
  const file = page.locator('#document-file')
  await file.waitFor()
  const focused = await file.evaluate((el) => el === document.activeElement)
  await file.setInputFiles(pdfPath)
  await page.getByLabel('Título (opcional)').fill('Procuração')
  await page.locator('form.document-form button[type=submit]').click()
  await expectVisible(page.getByText('foi anexado à pasta'), '')
  await page.waitForTimeout(500)
  const tabText = await page.getByRole('tab', { name: /Documentos/ }).innerText()
  if (!tabText.includes('6')) throw new Error(`aba não atualizou: ${tabText}`)
  return `seletor de arquivo focado=${focused}; aviso de anexado visível; aba = ${tabText.replace(/\s+/g, ' ')}`
})

await step('marcar-situacao-pendente', async () => {
  const row = page.locator('.documents-list__item', { hasText: 'Procuração' })
  await row.locator('select').selectOption({ label: 'Pendente' })
  return expectVisible(page.getByText('Acompanhamento de "Procuração" atualizado.'), 'situação salva')
})

await step('registrar-pagamento-parcela-2', async () => {
  await page.getByRole('tab', { name: 'Parcelas' }).click()
  const row = page.locator('.contract-installment', { hasText: '2 de 6' })
  await row.getByRole('button', { name: 'Registrar pagamento' }).click()
  await expectVisible(row.getByText(/Pago em/), '')
  await page.waitForTimeout(600)
  const stamps = await page.locator('.folder-head .stamp').count()
  if (stamps !== 0) throw new Error('carimbo de atraso continua no cabeçalho')
  return 'parcela 2 paga; carimbo de atraso some na hora'
})

await step('resumo-sem-atraso', async () => {
  await page.getByRole('tab', { name: 'Resumo' }).click()
  await expectVisible(page.getByRole('heading', { name: 'Contrato' }), '')
  const band = await page.getByText('Parcela em atraso desde').count()
  const stamp = await page.locator('.folder-head .stamp').count()
  if (band !== 0 || stamp !== 0) throw new Error(`faixa=${band} carimbo=${stamp}`)
  return 'faixa e carimbo de atraso somem após o pagamento'
})

await step('dados-atalho-e-salvar', async () => {
  await page.getByRole('tab', { name: 'Dados' }).click()
  await page.getByRole('button', { name: 'Data de nascimento' }).click()
  await page.keyboard.type('14/02/1979')
  await page.getByRole('button', { name: 'Salvar alterações' }).click()
  await expectVisible(page.getByText('Dados salvos.'), '')
  await page.getByRole('tab', { name: 'Resumo' }).click()
  await expectVisible(page.locator('.key-values', { hasText: '14/02/1979' }), '')
  await page.getByRole('tab', { name: 'Dados' }).click()
  return 'atalho preenchido, salvo e visível no Resumo'
})

await step('ficha-pdf', async () => {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.getByRole('button', { name: 'Ficha PDF' }).click(),
  ])
  return `download: ${download.suggestedFilename()}`
})

await step('teclado-nas-abas', async () => {
  await page.getByRole('tab', { name: 'Dados' }).focus()
  await page.keyboard.press('ArrowRight')
  const selected = await page.getByRole('tab', { name: /Documentos/ }).getAttribute('aria-selected')
  if (selected !== 'true') throw new Error('seta não trocou de aba')
  return 'seta para a direita abre Documentos'
})

await step('buscar-cliente', async () => {
  await nav('Clientes')
  await page.getByLabel('Buscar cliente').fill('João')
  await page.getByRole('button', { name: 'Buscar' }).click()
  await expectVisible(page.locator('.clients-list__item', { hasText: 'João Batista Ferreira' }), '')
  const rows = await page.locator('.clients-list__item').count()
  return `${rows} resultado(s) para "João"`
})

await step('busca-vazia-e-limpar', async () => {
  await page.getByLabel('Buscar cliente').fill('Zzzz inexistente')
  await page.getByRole('button', { name: 'Buscar' }).click()
  await expectVisible(page.getByText('Nenhum cliente encontrado para'), '')
  await page.getByRole('button', { name: 'Limpar busca' }).click()
  await expectVisible(page.locator('.clients-list__item').first(), '')
  return 'estado vazio da busca e limpar funcionam'
})

await step('novo-cliente-abre-pasta', async () => {
  await page.getByRole('button', { name: 'Novo cliente' }).first().click()
  await page.getByLabel('Nome do cliente').fill('Cliente do Roteiro de Teste')
  await page.getByRole('button', { name: 'Telefone' }).click()
  await page.keyboard.type('(92) 90000-1111')
  await page.getByRole('button', { name: 'Criar cliente' }).click()
  await expectVisible(page.getByRole('heading', { level: 1, name: 'Cliente do Roteiro de Teste' }), '')
  return expectVisible(page.getByText('Nenhum documento nesta pasta ainda.'), 'pasta nova abre vazia, pronta para anexar')
})

await step('novo-cliente-sem-nome', async () => {
  await nav('Clientes')
  await page.getByRole('button', { name: 'Novo cliente' }).first().click()
  await page.getByRole('button', { name: 'Criar cliente' }).click()
  return expectVisible(page.getByText('Informe um nome para identificar a pasta.'), 'pede o nome sem chamar a API')
})

await step('historico-filtro-documentos', async () => {
  await nav('Histórico')
  await page.getByLabel('Tipo de ação').selectOption({ label: 'Documentos anexados' })
  return expectVisible(page.locator('.activity-list__item', { hasText: 'Documento anexado' }), 'filtro por documentos anexados')
})

await step('emails-sem-email-bloqueado', async () => {
  await nav('E-mails')
  const joao = page.getByLabel('Selecionar João Batista Ferreira')
  const maria = page.getByLabel('Selecionar Maria Aparecida Souza')
  await joao.waitFor()
  if (!(await joao.isDisabled())) throw new Error('João sem e-mail pode ser marcado')
  if (await maria.isDisabled()) throw new Error('Maria com e-mail está bloqueada')
  await maria.check()
  const step2 = await page.locator('.communication-readiness__step').nth(1).innerText()
  return `João (sem e-mail) bloqueado; Maria marcada; passo 2: ${step2.replace(/\s+/g, ' ')}`
})

await step('emails-atalho-gmail', async () => {
  await page.getByRole('button', { name: 'Gmail' }).click()
  const host = await page.locator('#smtp-host').inputValue()
  const port = await page.locator('#smtp-port').inputValue()
  if (host !== 'smtp.gmail.com' || port !== '587') throw new Error(`${host}:${port}`)
  return `servidor ${host}:${port}`
})

await step('inicio-atualizado', async () => {
  await nav('Início')
  const figure = page.locator('.home-figure', { hasText: 'Parcelas em atraso' })
  await figure.waitFor()
  const after = (await figure.locator('.home-figure__value').innerText()).trim()
  return `parcelas em atraso: antes ${overdueBefore}, depois ${after}`
})

writeFileSync(`${OUT}/resultado.json`, JSON.stringify({ results, pageErrors }, null, 2))
console.log('PAGE_ERRORS', JSON.stringify(pageErrors))
console.log(`TOTAL ${results.filter((r) => r.ok).length}/${results.length}`)
await browser.close()
