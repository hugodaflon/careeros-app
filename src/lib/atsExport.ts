import type { AtsResumeContent, ResumeLanguage } from '../types'

interface SectionLabels {
  summary: string
  skills: string
  experience: string
  education: string
  languages: string
}

export function getAtsSectionLabels(idioma: ResumeLanguage): SectionLabels {
  if (idioma === 'en') {
    return {
      summary: 'PROFESSIONAL SUMMARY',
      skills: 'CORE SKILLS & KEYWORDS',
      experience: 'PROFESSIONAL EXPERIENCE',
      education: 'EDUCATION',
      languages: 'LANGUAGES',
    }
  }
  return {
    summary: 'RESUMO PROFISSIONAL',
    skills: 'COMPETÊNCIAS E PALAVRAS-CHAVE',
    experience: 'EXPERIÊNCIA PROFISSIONAL',
    education: 'FORMAÇÃO ACADÊMICA',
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
    c.phone?.trim(),
    c.linkedin?.trim() ? cleanContactUrl(c.linkedin) : '',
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

function normalizePdfText(text: string): string {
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

  if (content.languages?.length) {
    lines.push(labels.languages, content.languages.join(' | '))
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/**
 * Generates a 100% ATS-compliant vector PDF (selectable text, single-column,
 * standard Helvetica font, clean section hierarchy, no tables or images).
 */
export async function exportAtsResumePdf(
  content: AtsResumeContent,
  eixo: string,
  idioma: ResumeLanguage,
): Promise<string> {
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

  // Header: Full Name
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

  // Headline
  if (content.headline?.trim()) {
    writeWrapped(content.headline, {
      fontSize: 11,
      style: 'bold',
      color: [51, 65, 85],
      lineHeight: 4.8,
    })
    y += 0.8
  }

  // Contact line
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

  // Summary
  if (content.summary?.trim()) {
    drawSectionHeading(labels.summary)
    writeWrapped(content.summary, {
      fontSize: 9.5,
      color: [30, 41, 59],
      lineHeight: 4.4,
    })
    y += 1.5
  }

  // Skills
  const cleanSkills = (content.skills || []).map((s) => s.trim()).filter(Boolean)
  if (cleanSkills.length > 0) {
    drawSectionHeading(labels.skills)
    writeWrapped(cleanSkills.join('  •  '), {
      fontSize: 9.3,
      color: [30, 41, 59],
      lineHeight: 4.4,
    })
    y += 1.5
  }

  // Experience
  if (content.experiences?.length > 0) {
    drawSectionHeading(labels.experience)

    for (const exp of content.experiences) {
      const roleText = normalizePdfText(exp.role)
      const periodText = normalizePdfText(exp.period)
      const companyLine = normalizePdfText(
        [exp.company, exp.location].filter(Boolean).join('  |  '),
      )

      // Keep job header + first bullet together
      ensureSpace(18)

      // Role (left) & Period (right)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10.2)
      doc.setTextColor(15, 23, 42)

      const periodWidth = periodText ? doc.getTextWidth(periodText) + 4 : 0
      const roleMaxWidth = Math.max(60, contentWidth - periodWidth)
      const roleLines = doc.splitTextToSize(roleText || companyLine, roleMaxWidth) as string[]

      doc.text(roleLines[0] || '', marginX, y)
      if (periodText) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(71, 85, 105)
        doc.text(periodText, pageWidth - marginX, y, { align: 'right' })
      }
      y += 4.4

      if (roleLines.length > 1) {
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(10.2)
        doc.setTextColor(15, 23, 42)
        for (let i = 1; i < roleLines.length; i++) {
          ensureSpace(5)
          doc.text(roleLines[i], marginX, y)
          y += 4.4
        }
      }

      if (companyLine && roleText) {
        writeWrapped(companyLine, {
          fontSize: 9.5,
          style: 'italic',
          color: [51, 65, 85],
          lineHeight: 4.3,
        })
      }

      y += 0.6

      // Bullets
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

  // Education
  if (content.education?.length > 0) {
    drawSectionHeading(labels.education)

    for (const edu of content.education) {
      ensureSpace(12)
      const degreeText = normalizePdfText(edu.degree)
      const periodText = normalizePdfText(edu.period || '')
      const instLine = normalizePdfText(
        [edu.institution, edu.details].filter(Boolean).join('  |  '),
      )

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9.8)
      doc.setTextColor(15, 23, 42)
      const periodWidth = periodText ? doc.getTextWidth(periodText) + 4 : 0
      const degLines = doc.splitTextToSize(degreeText || instLine, Math.max(60, contentWidth - periodWidth)) as string[]

      doc.text(degLines[0] || '', marginX, y)
      if (periodText) {
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(9)
        doc.setTextColor(71, 85, 105)
        doc.text(periodText, pageWidth - marginX, y, { align: 'right' })
      }
      y += 4.3

      for (let i = 1; i < degLines.length; i++) {
        ensureSpace(4.5)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9.8)
        doc.setTextColor(15, 23, 42)
        doc.text(degLines[i], marginX, y)
        y += 4.3
      }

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

  // Languages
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
  doc.save(filename)
  return filename
}

/**
 * Generates a 100% ATS-compliant Word (.docx) file using single-column layout,
 * standard Calibri font, clean headings, and native bullet points.
 */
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
          size: 22, // 11pt
          color: '0F172A',
        }),
      ],
    })

  const children: InstanceType<typeof Paragraph>[] = []

  // Full Name
  children.push(
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: content.full_name || 'Candidato',
          font: FONT,
          bold: true,
          size: 36, // 18pt
          color: '0F172A',
        }),
      ],
    }),
  )

  // Headline
  if (content.headline?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: content.headline.trim(),
            font: FONT,
            bold: true,
            size: 23, // 11.5pt
            color: '334155',
          }),
        ],
      }),
    )
  }

  // Contact line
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
            size: 19, // 9.5pt
            color: '475569',
          }),
        ],
      }),
    )
  }

  // Summary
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
            size: 20, // 10pt
            color: '1E293B',
          }),
        ],
      }),
    )
  }

  // Skills
  const cleanSkills = (content.skills || []).map((s) => s.trim()).filter(Boolean)
  if (cleanSkills.length > 0) {
    children.push(sectionHeading(labels.skills))
    children.push(
      new Paragraph({
        spacing: { after: 100, line: 276 },
        children: [
          new TextRun({
            text: cleanSkills.join('  •  '),
            font: FONT,
            size: 20,
            color: '1E293B',
          }),
        ],
      }),
    )
  }

  // Experience
  if (content.experiences?.length > 0) {
    children.push(sectionHeading(labels.experience))

    for (const exp of content.experiences) {
      const roleRuns: InstanceType<typeof TextRun>[] = [
        new TextRun({
          text: exp.role?.trim() || exp.company?.trim() || '',
          font: FONT,
          bold: true,
          size: 21, // 10.5pt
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

  // Education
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

  // Languages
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
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  return filename
}
