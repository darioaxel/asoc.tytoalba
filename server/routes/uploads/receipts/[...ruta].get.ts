// server/routes/uploads/receipts/[...ruta].get.ts
// Justificantes y documentos: solo accesibles para quien tenga derecho a verlos.
//
// Acceso permitido si:
//   - es de la junta (ADMIN/ROOT)
//   - subió el archivo
//   - es justificante de un recibo suyo
//   - es documento o imagen de una propuesta (visibles para todos los socios)
//   - es documento de una tarea en la que participa

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)

  const relativa = getRouterParam(event, 'ruta') || ''
  const ruta = resolverRutaSegura('receipts', relativa)
  if (!ruta) {
    throw createError({ statusCode: 404, message: 'Archivo no encontrado' })
  }

  const path = `/uploads/receipts/${relativa}`
  const archivo = await prisma.file.findUnique({
    where: { path },
    select: { name: true, ownerId: true },
  })

  if (!esAdmin(usuario.role) && archivo?.ownerId !== usuario.id) {
    const [esDeSuRecibo, esDePropuesta, esDeSuTarea] = await Promise.all([
      prisma.receiptFile.count({
        where: { file: { path }, receipt: { userId: usuario.id } },
      }),
      Promise.all([
        prisma.proposalDocument.count({ where: { url: path } }),
        prisma.proposalImage.count({ where: { url: path } }),
      ]).then(([d, i]) => d + i),
      prisma.taskDocument.count({
        where: {
          url: path,
          task: {
            OR: [
              { creatorId: usuario.id },
              { assignees: { some: { userId: usuario.id } } },
            ],
          },
        },
      }),
    ])

    if (!esDeSuRecibo && !esDePropuesta && !esDeSuTarea) {
      // 404 en lugar de 403 para no revelar qué archivos existen
      throw createError({ statusCode: 404, message: 'Archivo no encontrado' })
    }
  }

  return enviarArchivo(event, ruta, {
    cache: 'private, no-store',
    descarga: archivo?.name,
  })
})
