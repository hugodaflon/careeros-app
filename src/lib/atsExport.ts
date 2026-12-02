import type { AtsResumeContent, ResumeLanguage } from '../types'
import { formatLinkedInCompact, formatPhoneDisplay } from './profileFormatters'

export interface SectionLabels {
  summary: string
  skills: string
  experience: string
  education: string
  certifications: string
  languages: string
}

export function getAtsSectionLabels(idioma: ResumeLanguage): SectionLabels {
  if (idioma === 'en') {
    return {
      summary: 'PROFESSIONAL SUMMARY',
      skills: 'CORE SKILLS & KEYWORDS',
      experience: 'PROFESSIONAL EXPERIENCE',
      education: 'EDUCATION',
      certifications: 'CERTIFICATIONS & LICENSES',
      languages: 'LANGUAGES',
    }
  }
  return {
    summary: 'RESUMO PROFISSIONAL',
    skills: 'COMPETÊNCIAS E PALAVRAS-CHAVE',
    experience: 'EXPERIÊNCIA PROFISSIONAL',
    education: 'FORMAÇÃO ACADÊMICA',
    certifications: 'CERTIFICAÇÕES E CURSOS',
    languages: 'IDIOMAS',
  }
}

export function cleanContactUrl(raw: string): string {
  return raw.trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
}

export function getContactParts(content: AtsResumeContent): string[] {
  const c = content.contact
  return [
    c.location?.trim(),
    c.email?.trim(),
    c.phone?.trim() ? formatPhoneDisplay(c.phone) : '',
    c.linkedin?.trim() ? formatLinkedInCompact(c.linkedin) : '',
    c.portfolio?.trim() ? cleanContactUrl(c.portfolio) : '',
  ].filter(Boolean) as string[]
}

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
}

export function buildAtsFilename(
  fullName: string,
  eixo: string,
  idioma: ResumeLanguage,
  ext: 'pdf' | 'docx',
): string {
  const nameSlug = slugify(fullName || 'Curriculo') || 'Curriculo'
  const trackSlug = slugify(eixo || 'ATS') || 'ATS'
  const langTag = idioma === 'en' ? 'EN' : 'PT'
  return `CV-${nameSlug}-${trackSlug}-${langTag}.${ext}`
}

export function normalizePdfText(text: string): string {
  return String(text || '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
}

export function formatAtsResumePlainText(
  content: AtsResumeContent,
  idioma: ResumeLanguage,
): string {
  const labels = getAtsSectionLabels(idioma)
  const lines: string[] = []

  lines.push(content.full_name || 'Candidato')
  if (content.headline) lines.push(content.headline)
  const contactLine = getContactParts(content).join(' | ')
  if (contactLine) lines.push(contactLine)

  if (content.summary?.trim()) {
    lines.push('', labels.summary, content.summary.trim())
  }

  if (content.skills?.length) {
    lines.push('', labels.skills, content.skills.join(' | '))
  }

  if (content.experiences?.length) {
    lines.push('', labels.experience)
    for (const exp of content.experiences) {
      const header = [exp.role, exp.company].filter(Boolean).join(' - ')
      const meta = [exp.period, exp.location].filter(Boolean).join(' | ')
      lines.push(meta ? `${header} (${meta})` : header)
      for (const b of exp.bullets || []) {
        if (b.trim()) lines.push(`- ${b.trim()}`)
      }
      lines.push('')
    }
  }

  if (content.education?.length) {
    lines.push(labels.education)
    for (const edu of content.education) {
      const title = [edu.degree, edu.institution].filter(Boolean).join(' - ')
      const extra = [edu.period, edu.details].filter(Boolean).join(' | ')
      lines.push(extra ? `${title} (${extra})` : title)
    }
    lines.push('')
  }

  const cleanCerts = (content.certifications || []).filter((c) => c.name?.trim())
  if (cleanCerts.length > 0) {
    lines.push(labels.certifications)
    for (const cert of cleanCerts) {
      const title = [cert.name, cert.issuer].filter(Boolean).join(' - ')
      const extra = [cert.period, cert.details].filter(Boolean).join(' | ')
      lines.push(extra ? `${title} (${extra})` : title)
    }
    lines.push('')
  }

  const cleanCustom = (content.custom_sections || []).filter(
    (s) => s.title?.trim() && s.items?.some((it) => it.trim()),
  )
  for (const sec of cleanCustom) {
    lines.push(sec.title.trim().toUpperCase())
    for (const item of sec.items) {
      if (item.trim()) lines.push(`- ${item.trim()}`)
    }
    lines.push('')
  }

  if (content.languages?.length) {
    lines.push(labels.languages, content.languages.join(' | '))
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export interface BuiltAtsPdf {
  filename: string
  bytes: Uint8Array
  blob: Blob
}

export async function buildAtsResumePdf(
  content: AtsResumeContent,
  eixo: string,
  idioma: ResumeLanguage,
): Promise<BuiltAtsPdf> {
  const { jsPDF } = await import('jspdf')
  const labels = getAtsSectionLabels(idioma)

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const marginX = 16
  const marginTop = 15
  const marginBottom = 15
  const contentWidth = pageWidth - marginX * 2
  const maxY = pageHeight - marginBottom

  let y = marginTop

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > maxY) {
      doc.addPage()
      y = marginTop
    }
  }

  const drawSectionHeading = (title: string) => {
    ensureSpace(14)
    y += 3
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10.5)
    doc.setTextColor(17, 24, 39)
    doc.text(normalizePdfText(title), marginX, y)
    y += 1.6
    doc.setDrawColor(148, 163, 184)
    doc.setLineWidth(0.3)
    doc.line(marginX, y, pageWidth - marginX, y)
    y += 4.5
  }

  const writeWrapped = (
    text: string,
    opts: {
      x?: number
      width?: number
      fontSize?: number
      style?: 'normal' | 'bold' | 'italic'
      color?: [number, number, number]
      lineHeight?: number
    } = {},
  ) => {
    const clean = normalizePdfText(text)
    if (!clean) return
    const x = opts.x ?? marginX
    const width = opts.width ?? contentWidth
    const fontSize = opts.fontSize ?? 9.5
    const style = opts.style ?? 'normal'
    const color = opts.color ?? [30, 41, 59]
    const lineHeight = opts.lineHeight ?? 4.3

    doc.setFont('helvetica', style)
    doc.setFontSize(fontSize)
    doc.setTextColor(color[0], color[1], color[2])

    const lines = doc.splitTextToSize(clean, width) as string[]
    for (const line of lines) {
      ensureSpace(lineHeight + 1)
      doc.text(line, x, y)
      y += lineHeight
    }
  }

  const drawTitleAndPeriod = (
    title: string,
    period: string,
    fontSize: number,
    lineHeight: number,
    minBlockSpace: number,
  ) => {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(fontSize)
    doc.setTextColor(15, 23, 42)

    const periodWidth = period ? doc.getTextWidth(period) + 6 : 0
    const titleMaxWidth = Math.max(60, contentWidth - periodWidth)
    const titleLines = doc.splitTextToSize(title, titleMaxWidth) as string[]

    ensureSpace(Math.max(minBlockSpace, titleLines.length * lineHeight + 6))
    const firstLineY = y

    for (const line of titleLines) {
      doc.text(line, marginX, y)
      y += lineHeight
    }

    if (period) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(71, 85, 105)
      doc.text(period, pageWidth - marginX, firstLineY, { align: 'right' })
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(15, 23, 42)
  const nameLines = doc.splitTextToSize(
    normalizePdfText(content.full_name || 'Candidato'),
    contentWidth,
  ) as string[]
  for (const line of nameLines) {
    doc.text(line, marginX, y)
    y += 6.8
  }

  if (content.headline?.trim()) {
    writeWrapped(content.headline, {
      fontSize: 11,
      style: 'bold',
      color: [51, 65, 85],
      lineHeight: 4.8,
    })
    y += 0.8
  }

  const contactParts = getContactParts(content)
  if (contactParts.length > 0) {
    writeWrapped(contactParts.join('  |  '), {
      fontSize: 9,
      style: 'normal',
      color: [71, 85, 105],
      lineHeight: 4.1,
    })
  }

  y += 1.5
  doc.setDrawColor(30, 41, 59)
  doc.setLineWidth(0.5)
  doc.line(marginX, y, pageWidth - marginX, y)
  y += 3.5

  if (content.summary?.trim()) {
    drawSectionHeading(labels.summary)
    writeWrapped(content.summary, {
      fontSize: 9.5,
      color: [30, 41, 59],
      lineHeight: 4.4,
    })
    y += 1.5
  }

  const cleanSkills = (content.skills || []).map((s) => s.trim()).filter(Boolean)
  if (cleanSkills.length > 0) {
    drawSectionHeading(labels.skills)
    writeWrapped(cleanSkills.join('  |  '), {
      fontSize: 9.3,
      color: [30, 41, 59],
      lineHeight: 4.4,
    })
    y += 1.5
  }

  if (content.experiences?.length > 0) {
    drawSectionHeading(labels.experience)

    for (const exp of content.experiences) {
      const roleText = normalizePdfText(exp.role)
      const periodText = normalizePdfText(exp.period)
      const companyLine = normalizePdfText(
        [exp.company, exp.location].filter(Boolean).join('  |  '),
      )

      drawTitleAndPeriod(roleText || companyLine, periodText, 10.2, 4.4, 18)

      if (companyLine && roleText) {
        writeWrapped(companyLine, {
          fontSize: 9.5,
          style: 'italic',
          color: [51, 65, 85],
          lineHeight: 4.3,
        })
      }

      y += 0.6

      const bullets = (exp.bullets || []).map((b) => normalizePdfText(b)).filter(Boolean)
      for (const bullet of bullets) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9.4)
        doc.setTextColor(30, 41, 59)
        const bulletIndent = 4
        const lines = doc.splitTextToSize(bullet, contentWidth - bulletIndent) as string[]
        ensureSpace(lines.length * 4.2 + 1)
        doc.text('-', marginX + 1.2, y)
        for (const line of lines) {
          doc.text(line, marginX + bulletIndent, y)
          y += 4.2
        }
        y += 0.4
      }

      y += 2.2
    }
  }

  if (content.education?.length > 0) {
    drawSectionHeading(labels.education)

    for (const edu of content.education) {
      const degreeText = normalizePdfText(edu.degree)
      const periodText = normalizePdfText(edu.period || '')
      const instLine = normalizePdfText(
        [edu.institution, edu.details].filter(Boolean).join('  |  '),
      )

      drawTitleAndPeriod(degreeText || instLine, periodText, 9.8, 4.3, 12)

      if (instLine && degreeText) {
        writeWrapped(instLine, {
          fontSize: 9.3,
          color: [51, 65, 85],
          lineHeight: 4.2,
        })
      }
      y += 1.8
    }
  }

  const cleanCerts = (content.certifications || []).filter((c) => c.name?.trim())
  if (cleanCerts.length > 0) {
    drawSectionHeading(labels.certifications)

    for (const cert of cleanCerts) {
      const nameText = normalizePdfText(cert.name)
      const periodText = normalizePdfText(cert.period || '')
      const issuerLine = normalizePdfText(
        [cert.issuer, cert.details].filter(Boolean).join('  |  '),
      )

      drawTitleAndPeriod(nameText, periodText, 9.7, 4.3, 11)

      if (issuerLine) {
        writeWrapped(issuerLine, {
          fontSize: 9.2,
          color: [51, 65, 85],
          lineHeight: 4.1,
        })
      }
      y += 1.5
    }
  }

  const cleanCustom = (content.custom_sections || []).filter(
    (s) => s.title?.trim() && s.items?.some((it) => it.trim()),
  )
  for (const sec of cleanCustom) {
    drawSectionHeading(sec.title.trim().toUpperCase())
    const items = sec.items.map((it) => normalizePdfText(it)).filter(Boolean)
    for (const item of items) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9.4)
      doc.setTextColor(30, 41, 59)
      const indent = 4
      const lines = doc.splitTextToSize(item, contentWidth - indent) as string[]
      ensureSpace(lines.length * 4.2 + 1)
      doc.text('-', marginX + 1.2, y)
      for (const line of lines) {
        doc.text(line, marginX + indent, y)
        y += 4.2
      }
      y += 0.4
    }
    y += 1.6
  }

  const cleanLangs = (content.languages || []).map((l) => l.trim()).filter(Boolean)
  if (cleanLangs.length > 0) {
    drawSectionHeading(labels.languages)
    writeWrapped(cleanLangs.join('  |  '), {
      fontSize: 9.4,
      color: [30, 41, 59],
      lineHeight: 4.3,
    })
  }

  const filename = buildAtsFilename(content.full_name, eixo, idioma, 'pdf')
  const arrayBuffer = doc.output('arraybuffer')
  const bytes = new Uint8Array(arrayBuffer)
  const blob = new Blob([bytes], { type: 'application/pdf' })
  return { filename, bytes, blob }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function exportAtsResumePdf(
  content: AtsResumeContent,
  eixo: string,
  idioma: ResumeLanguage,
): Promise<string> {
  const built = await buildAtsResumePdf(content, eixo, idioma)
  triggerBlobDownload(built.blob, built.filename)
  return built.filename
}

export async function exportAtsResumeDocx(
  content: AtsResumeContent,
  eixo: string,
  idioma: ResumeLanguage,
): Promise<string> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Packer,
    Paragraph,
    TabStopPosition,
    TabStopType,
    TextRun,
  } = await import('docx')

  const labels = getAtsSectionLabels(idioma)
  const FONT = 'Calibri'

  const sectionHeading = (title: string) =>
    new Paragraph({
      keepNext: true,
      spacing: { before: 220, after: 100 },
      border: {
        bottom: {
          color: '94A3B8',
          space: 3,
          style: BorderStyle.SINGLE,
          size: 6,
        },
      },
      children: [
        new TextRun({
          text: title,
          font: FONT,
          bold: true,
          size: 22,
          color: '0F172A',
        }),
      ],
    })

  const children: InstanceType<typeof Paragraph>[] = []

  children.push(
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: content.full_name || 'Candidato',
          font: FONT,
          bold: true,
          size: 36,
          color: '0F172A',
        }),
      ],
    }),
  )

  if (content.headline?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: content.headline.trim(),
            font: FONT,
            bold: true,
            size: 23,
            color: '334155',
          }),
        ],
      }),
    )
  }

  const contactParts = getContactParts(content)
  if (contactParts.length > 0) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        border: {
          bottom: {
            color: '1E293B',
            space: 6,
            style: BorderStyle.SINGLE,
            size: 10,
          },
        },
        children: [
          new TextRun({
            text: contactParts.join('  |  '),
            font: FONT,
            size: 19,
            color: '475569',
          }),
        ],
      }),
    )
  }

  if (content.summary?.trim()) {
    children.push(sectionHeading(labels.summary))
    children.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 100, line: 276 },
        children: [
          new TextRun({
            text: content.summary.trim(),
            font: FONT,
            size: 20,
            color: '1E293B',
          }),
        ],
      }),
    )
  }

  const cleanSkills = (content.skills || []).map((s) => s.trim()).filter(Boolean)
  if (cleanSkills.length > 0) {
    children.push(sectionHeading(labels.skills))
    children.push(
      new Paragraph({
        spacing: { after: 100, line: 276 },
        children: [
          new TextRun({
            text: cleanSkills.join('  |  '),
            font: FONT,
            size: 20,
            color: '1E293B',
          }),
        ],
      }),
    )
  }

  if (content.experiences?.length > 0) {
    children.push(sectionHeading(labels.experience))

    for (const exp of content.experiences) {
      const roleRuns: InstanceType<typeof TextRun>[] = [
        new TextRun({
          text: exp.role?.trim() || exp.company?.trim() || '',
          font: FONT,
          bold: true,
          size: 21,
          color: '0F172A',
        }),
      ]
      if (exp.period?.trim()) {
        roleRuns.push(
          new TextRun({
            text: `\t${exp.period.trim()}`,
            font: FONT,
            size: 19,
            color: '475569',
          }),
        )
      }

      children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 120, after: 30 },
          tabStops: [
            {
              type: TabStopType.RIGHT,
              position: TabStopPosition.MAX,
            },
          ],
          children: roleRuns,
        }),
      )

      const companyLine = [exp.company?.trim(), exp.location?.trim()].filter(Boolean).join('  |  ')
      if (companyLine && exp.role?.trim()) {
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: companyLine,
                font: FONT,
                italics: true,
                size: 20,
                color: '334155',
              }),
            ],
          }),
        )
      }

      const bullets = (exp.bullets || []).map((b) => b.trim()).filter(Boolean)
      for (const bullet of bullets) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 45, line: 264 },
            children: [
              new TextRun({
                text: bullet,
                font: FONT,
                size: 20,
                color: '1E293B',
              }),
            ],
          }),
        )
      }
    }
  }

  if (content.education?.length > 0) {
    children.push(sectionHeading(labels.education))

    for (const edu of content.education) {
      const runs: InstanceType<typeof TextRun>[] = [
        new TextRun({
          text: edu.degree?.trim() || edu.institution?.trim() || '',
          font: FONT,
          bold: true,
          size: 20,
          color: '0F172A',
        }),
      ]
      if (edu.period?.trim()) {
        runs.push(
          new TextRun({
            text: `\t${edu.period.trim()}`,
            font: FONT,
            size: 19,
            color: '475569',
          }),
        )
      }

      children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 80, after: 30 },
          tabStops: [
            {
              type: TabStopType.RIGHT,
              position: TabStopPosition.MAX,
            },
          ],
          children: runs,
        }),
      )

      const instLine = [edu.institution?.trim(), edu.details?.trim()].filter(Boolean).join('  |  ')
      if (instLine && edu.degree?.trim()) {
        children.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: instLine,
                font: FONT,
                size: 19,
                color: '334155',
              }),
            ],
          }),
        )
      }
    }
  }

  const cleanCerts = (content.certifications || []).filter((c) => c.name?.trim())
  if (cleanCerts.length > 0) {
    children.push(sectionHeading(labels.certifications))

    for (const cert of cleanCerts) {
      const runs: InstanceType<typeof TextRun>[] = [
        new TextRun({
          text: cert.name.trim(),
          font: FONT,
          bold: true,
          size: 20,
          color: '0F172A',
        }),
      ]
      if (cert.period?.trim()) {
        runs.push(
          new TextRun({
            text: `\t${cert.period.trim()}`,
            font: FONT,
            size: 19,
            color: '475569',
          }),
        )
      }

      children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: 70, after: 25 },
          tabStops: [
            {
              type: TabStopType.RIGHT,
              position: TabStopPosition.MAX,
            },
          ],
          children: runs,
        }),
      )

      const issuerLine = [cert.issuer?.trim(), cert.details?.trim()].filter(Boolean).join('  |  ')
      if (issuerLine) {
        children.push(
          new Paragraph({
            spacing: { after: 55 },
            children: [
              new TextRun({
                text: issuerLine,
                font: FONT,
                size: 19,
                color: '334155',
              }),
            ],
          }),
        )
      }
    }
  }

  const cleanCustom = (content.custom_sections || []).filter(
    (s) => s.title?.trim() && s.items?.some((it) => it.trim()),
  )
  for (const sec of cleanCustom) {
    children.push(sectionHeading(sec.title.trim().toUpperCase()))
    for (const item of sec.items) {
      if (!item.trim()) continue
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 45, line: 264 },
          children: [
            new TextRun({
              text: item.trim(),
              font: FONT,
              size: 20,
              color: '1E293B',
            }),
          ],
        }),
      )
    }
  }

  const cleanLangs = (content.languages || []).map((l) => l.trim()).filter(Boolean)
  if (cleanLangs.length > 0) {
    children.push(sectionHeading(labels.languages))
    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: cleanLangs.join('  |  '),
            font: FONT,
            size: 20,
            color: '1E293B',
          }),
        ],
      }),
    )
  }

  const doc = new Document({
    creator: 'CareerOS',
    title: `${content.full_name || 'Curriculo'} - ${eixo}`,
    description: `Curriculo ATS gerado pelo CareerOS para a trilha ${eixo}`,
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 850,
              right: 900,
              bottom: 850,
              left: 900,
            },
          },
        },
        children,
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  const filename = buildAtsFilename(content.full_name, eixo, idioma, 'docx')
  triggerBlobDownload(blob, filename)
  return filename
}
