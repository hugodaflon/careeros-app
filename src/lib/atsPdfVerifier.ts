import type { AtsResumeContent, ResumeLanguage } from '../types'
import {
  buildAtsResumePdf,
  getAtsSectionLabels,
  normalizePdfText,
  type BuiltAtsPdf,
} from './atsExport'

export interface PdfCheckItem {
  id: string
  label: string
  status: 'pass' | 'warn' | 'fail'
  detail: string
}

export interface AtsPdfVerificationResult {
  passed: boolean
  hasWarnings: boolean
  pageCount: number
  extractedText: string
  streamText: string
  checks: PdfCheckItem[]
  pdf: BuiltAtsPdf
}

function normSearch(s: string): string {
  return normalizePdfText(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

interface PositionedTextItem {
  str: string
  x: number
  y: number
}

function reconstructVisualLines(items: PositionedTextItem[]): string[] {
  const rows: { y: number; items: PositionedTextItem[] }[] = []
  const yTolerance = 2.5

  for (const item of items) {
    if (!item.str.trim()) continue
    const existing = rows.find((r) => Math.abs(r.y - item.y) <= yTolerance)
    if (existing) {
      existing.items.push(item)
    } else {
      rows.push({ y: item.y, items: [item] })
    }
  }

  rows.sort((a, b) => b.y - a.y)

  return rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x)
    return row.items
      .map((i) => i.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
  })
}

async function parsePdfWithPdfJs(bytes: Uint8Array): Promise<{
  pageCount: number
  visualLines: string[]
  streamText: string
}> {
  const pdfjs = await import('pdfjs-dist')
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  if (pdfjs.GlobalWorkerOptions && workerModule?.default) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default
  }

  const dataCopy = new Uint8Array(bytes.length)
  dataCopy.set(bytes)

  const loadingTask = pdfjs.getDocument({ data: dataCopy })
  const pdfDoc = await loadingTask.promise
  const pageCount = pdfDoc.numPages

  const allVisualLines: string[] = []
  const streamChunks: string[] = []

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    const page = await pdfDoc.getPage(pageNum)
    const textContent = await page.getTextContent()
    const positioned: PositionedTextItem[] = []

    for (const rawItem of textContent.items) {
      if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue
      const str = rawItem.str
      if (str.trim()) {
        streamChunks.push(str.trim())
      }
      const transform = Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0]
      positioned.push({
        str,
        x: Number(transform[4] || 0),
        y: Number(transform[5] || 0),
      })
    }

    const pageLines = reconstructVisualLines(positioned)
    if (pageNum > 1 && pageLines.length > 0) {
      allVisualLines.push(`--- Página ${pageNum} ---`)
    }
    allVisualLines.push(...pageLines)
  }

  await loadingTask.destroy()

  return {
    pageCount,
    visualLines: allVisualLines,
    streamText: streamChunks.join(' ').replace(/\s+/g, ' ').trim(),
  }
}

export async function buildAndVerifyAtsPdf(
  content: AtsResumeContent,
  eixo: string,
  idioma: ResumeLanguage,
): Promise<AtsPdfVerificationResult> {
  const pdf = await buildAtsResumePdf(content, eixo, idioma)
  const { pageCount, visualLines, streamText } = await parsePdfWithPdfJs(pdf.bytes)
  const extractedText = visualLines.join('\n').trim()
  const normVisual = normSearch(extractedText)
  const normStream = normSearch(streamText)
  const labels = getAtsSectionLabels(idioma)

  const checks: PdfCheckItem[] = []

  const hasCorruptChars = extractedText.includes('\uFFFD')
  if (extractedText.length >= 40 && !hasCorruptChars) {
    checks.push({
      id: 'selectable_text',
      label: 'Texto 100% selecionável e sem caracteres corrompidos',
      status: 'pass',
      detail: `${extractedText.length.toLocaleString('pt-BR')} caracteres extraídos em ${pageCount} ${pageCount === 1 ? 'página' : 'páginas'}.`,
    })
  } else {
    checks.push({
      id: 'selectable_text',
      label: 'Texto extraível / codificação',
      status: 'fail',
      detail: hasCorruptChars
        ? 'Foram detectados caracteres corrompidos () no PDF gerado.'
        : 'Pouco ou nenhum texto extraído do PDF.',
    })
  }

  const expectedName = normSearch(content.full_name || '')
  const topLinesNorm = normSearch(visualLines.slice(0, 3).join(' '))
  if (!expectedName) {
    checks.push({
      id: 'name_top',
      label: 'Nome no topo do currículo',
      status: 'warn',
      detail: 'Campo de nome completo está vazio.',
    })
  } else if (topLinesNorm.includes(expectedName)) {
    checks.push({
      id: 'name_top',
      label: 'Nome completo detectado no topo (página 1)',
      status: 'pass',
      detail: `"${content.full_name}" aparece nas primeiras linhas de leitura.`,
    })
  } else {
    checks.push({
      id: 'name_top',
      label: 'Nome completo no topo',
      status: 'fail',
      detail: `Não encontramos "${content.full_name}" nas primeiras linhas extraídas.`,
    })
  }

  const expectedSections: string[] = []
  if (content.summary?.trim()) expectedSections.push(labels.summary)
  if ((content.skills || []).some((s) => s.trim())) expectedSections.push(labels.skills)
  if ((content.experiences || []).length > 0) expectedSections.push(labels.experience)
  if ((content.education || []).length > 0) expectedSections.push(labels.education)
  if ((content.certifications || []).some((c) => c.name?.trim())) {
    expectedSections.push(labels.certifications)
  }
  for (const sec of content.custom_sections || []) {
    if (sec.title?.trim() && sec.items?.some((i) => i.trim())) {
      expectedSections.push(sec.title.trim().toUpperCase())
    }
  }
  if ((content.languages || []).some((l) => l.trim())) expectedSections.push(labels.languages)

  const missingSections: string[] = []
  let outOfOrderSections = false
  let lastSecIdx = -1

  for (const secTitle of expectedSections) {
    const idx = normStream.indexOf(normSearch(secTitle))
    if (idx === -1) {
      missingSections.push(secTitle)
    } else {
      if (idx < lastSecIdx) outOfOrderSections = true
      lastSecIdx = idx
    }
  }

  if (expectedSections.length === 0) {
    checks.push({
      id: 'sections_order',
      label: 'Ordem das seções',
      status: 'warn',
      detail: 'Nenhuma seção preenchida para verificar.',
    })
  } else if (missingSections.length === 0 && !outOfOrderSections) {
    checks.push({
      id: 'sections_order',
      label: `Todas as ${expectedSections.length} seções lidas na ordem correta`,
      status: 'pass',
      detail: expectedSections.join(' → '),
    })
  } else {
    checks.push({
      id: 'sections_order',
      label: 'Ordem das seções no PDF',
      status: 'fail',
      detail: missingSections.length > 0
        ? `Seções não detectadas no parse: ${missingSections.join(', ')}.`
        : 'A ordem de leitura das seções no stream PDF ficou fora da sequência esperada.',
    })
  }

  const exps = content.experiences || []
  if (exps.length > 0) {
    const roleOrderErrors: string[] = []
    const dateErrors: string[] = []
    let cursor = Math.max(0, normStream.indexOf(normSearch(labels.experience)))

    exps.forEach((exp, idx) => {
      const normRole = normSearch(exp.role || '')
      const normCompany = normSearch(exp.company || '')
      const normPeriod = normSearch(exp.period || '')

      let rolePos = -1
      if (normRole) {
        rolePos = normStream.indexOf(normRole, cursor)
        if (rolePos === -1) {
          if (normVisual.includes(normRole)) {
            roleOrderErrors.push(`Cargo #${idx + 1} ("${exp.role}") quebrou no stream de texto`)
          } else {
            roleOrderErrors.push(`Cargo #${idx + 1} ("${exp.role}") não encontrado na ordem esperada`)
          }
        } else {
          cursor = rolePos + normRole.length
        }
      }

      if (normPeriod) {
        const periodPos = normStream.indexOf(normPeriod, Math.max(0, rolePos !== -1 ? rolePos : cursor))
        if (periodPos === -1) {
          dateErrors.push(`Período "${exp.period}" (${exp.role || exp.company}) fora de ordem`)
        } else if (rolePos !== -1 && periodPos < rolePos + normRole.length) {
          dateErrors.push(`Período "${exp.period}" apareceu no meio do título "${exp.role}"`)
        }
      }

      if (normCompany) {
        const compPos = normStream.indexOf(normCompany, Math.max(0, cursor))
        if (compPos === -1) {
          roleOrderErrors.push(`Empresa "${exp.company}" não encontrada após o cargo #${idx + 1}`)
        } else {
          cursor = Math.max(cursor, compPos + normCompany.length)
        }
      }
    })

    if (roleOrderErrors.length === 0 && dateErrors.length === 0) {
      checks.push({
        id: 'roles_dates_order',
        label: `Cargos, empresas e datas validados em sequência (${exps.length} ${exps.length === 1 ? 'experiência' : 'experiências'})`,
        status: 'pass',
        detail: 'Nenhum título de cargo foi quebrado por datas; ordem cronológica preservada no stream PDF.',
      })
    } else {
      checks.push({
        id: 'roles_dates_order',
        label: 'Sequência de cargos, empresas e datas',
        status: 'fail',
        detail: [...roleOrderErrors, ...dateErrors].slice(0, 3).join(' • '),
      })
    }
  }

  if (pageCount <= 2) {
    checks.push({
      id: 'page_count',
      label: `Extensão adequada para ATS (${pageCount} ${pageCount === 1 ? 'página' : 'páginas'})`,
      status: 'pass',
      detail: 'Currículos de 1 a 2 páginas têm melhor taxa de leitura por recrutadores e ATS.',
    })
  } else {
    checks.push({
      id: 'page_count',
      label: `Currículo com ${pageCount} páginas`,
      status: 'warn',
      detail: 'Mais de 2 páginas. Se quiser enxugar, remova bullets menos relevantes inteiros em vez de comprimir frases.',
    })
  }

  const passed = checks.every((c) => c.status !== 'fail')
  const hasWarnings = checks.some((c) => c.status === 'warn')

  return {
    passed,
    hasWarnings,
    pageCount,
    extractedText,
    streamText,
    checks,
    pdf,
  }
}
