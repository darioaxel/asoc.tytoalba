// server/api/admin/morosos/pdf.get.ts
// PDF con los socios que tienen recibos vencidos sin pagar.

import PDFDocument from 'pdfkit'

export default defineEventHandler(async (event) => {
  await requerirAdmin(event)

  try {
    const { morosos: morososList, summary, fechaCorte: now } = await obtenerMorosos()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth()
    const totalGeneral = summary.totalDebt
    const totalSocios = summary.totalSocios

    // Crear PDF
    const doc = new PDFDocument({ margin: 50 })
    const chunks: Buffer[] = []

    // Capturar el PDF en chunks
    doc.on('data', (chunk) => chunks.push(chunk))

    // Encabezado
    doc.fontSize(20).text('Lista de Morosos', 50, 50)
    doc.fontSize(12).text(`Asociación Tyto Alba - ${now.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}`, 50, 75)
    doc.moveDown(2)

    // Resumen
    doc.fontSize(14).text('Resumen', 50, doc.y)
    doc.fontSize(10)
    doc.text(`Total de socios con deuda: ${totalSocios}`)
    doc.text(`Importe total adeudado: ${totalGeneral.toFixed(2)} €`)
    doc.moveDown(2)

    // Tabla de morosos
    doc.fontSize(14).text('Detalle por Socio', 50, doc.y)
    doc.moveDown()

    // Encabezados de tabla
    const tableTop = doc.y
    const colName = 50
    const colDebt = 300
    const colRecibos = 420

    doc.fontSize(10).font('Helvetica-Bold')
    doc.text('Nombre', colName, tableTop)
    doc.text('Deuda (€)', colDebt, tableTop)
    doc.text('Recibos', colRecibos, tableTop)
    doc.moveDown()

    // Línea separadora
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke()
    doc.moveDown(0.5)

    // Datos
    doc.font('Helvetica')
    for (const moroso of morososList) {
      const y = doc.y
      
      // Verificar si necesitamos nueva página
      if (y > 700) {
        doc.addPage()
        doc.y = 50
      }

      doc.text(`${moroso.firstName} ${moroso.lastName}`, colName, doc.y)
      doc.text(moroso.totalDebt.toFixed(2), colDebt, doc.y)
      doc.text(`${moroso.receiptCount}`, colRecibos, doc.y)
      doc.moveDown()
    }

    // Línea final
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke()
    doc.moveDown()

    // Total
    doc.font('Helvetica-Bold')
    doc.text('TOTAL:', colName, doc.y)
    doc.text(totalGeneral.toFixed(2), colDebt, doc.y)
    doc.text(`${totalSocios}`, colRecibos, doc.y)

    // Pie de página
    doc.fontSize(8).font('Helvetica')
    doc.text(
      `Generado el ${new Date().toLocaleDateString('es-ES')} - Asociación Tyto Alba`,
      50,
      doc.page.height - 50,
      { align: 'center' }
    )

    // Finalizar documento
    // Registrar el fin ANTES de cerrar el documento
    const terminado = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)
    })
    doc.end()
    const pdfBuffer = await terminado

    // Configurar headers para descarga
    setHeader(event, 'Content-Type', 'application/pdf')
    setHeader(event, 'Content-Disposition', `attachment; filename="morosos_${currentYear}_${currentMonth + 1}.pdf"`)
    
    return pdfBuffer

  } catch (error) {
    console.error('❌ Error generando PDF de morosos:', error)
    throw createError({ 
      statusCode: 500, 
      message: 'Error al generar el PDF' 
    })
  }
})
