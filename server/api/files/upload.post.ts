// server/api/files/upload.post.ts
// Subida de archivos. Tipos (campo "type"):
//   - receipt (por defecto): justificantes y documentos → carpeta privada
//   - blog / post-content:   imágenes del blog          → carpeta pública

import { writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import crypto from 'node:crypto'

const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const TIPOS_DOCUMENTO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

export default defineEventHandler(async (event) => {
  const usuario = await requerirUsuario(event)
  await limitarPeticiones(event, 'subida', 60, 60 * 60, usuario.id)

  const formData = await readMultipartFormData(event)
  const file = formData?.find(f => f.name === 'file')
  if (!file?.data?.length) {
    throw createError({ statusCode: 400, message: 'No se recibió ningún archivo' })
  }

  const uploadType = formData!.find(f => f.name === 'type')?.data?.toString() || 'receipt'
  const postIdTexto = formData!.find(f => f.name === 'postId')?.data?.toString()

  const esImagenBlog = uploadType === 'blog' || uploadType === 'post-content'
  const permitidos = esImagenBlog ? TIPOS_IMAGEN : TIPOS_DOCUMENTO
  const tamanoMaximo = (esImagenBlog ? 10 : 5) * 1024 * 1024

  if (file.data.length > tamanoMaximo) {
    throw createError({ statusCode: 400, message: `Archivo demasiado grande (máx ${tamanoMaximo / 1024 / 1024}MB)` })
  }

  // El tipo se decide por el contenido real, no por lo que declare el cliente
  const mime = detectarMime(file.data)
  if (!mime || !permitidos.includes(mime)) {
    throw createError({
      statusCode: 400,
      message: `Tipo de archivo no permitido. Permitidos: ${permitidos.join(', ')}`,
    })
  }

  // Si se asocia a un post, debe ser del usuario (o ser de la junta)
  let postId: number | undefined
  if (uploadType === 'post-content' && postIdTexto) {
    postId = Number(postIdTexto)
    const post = Number.isInteger(postId)
      ? await prisma.post.findUnique({ where: { id: postId }, select: { authorId: true } })
      : null
    if (!post || (post.authorId !== usuario.id && !esAdmin(usuario.role))) {
      throw createError({ statusCode: 403, message: 'No puedes añadir imágenes a este post' })
    }
  }

  const carpeta: CarpetaUpload = esImagenBlog ? 'images' : 'receipts'
  const checksum = crypto.createHash('sha256').update(file.data).digest('hex')
  const nombreArchivo = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${EXTENSION_POR_MIME[mime]}`
  const directorio = join(DIRECTORIO_UPLOADS, carpeta)

  await mkdir(directorio, { recursive: true })
  await writeFile(join(directorio, nombreArchivo), file.data, { flag: 'wx' })

  const nombreOriginal = (file.filename || nombreArchivo).replace(/[\r\n"\\/]/g, '_').slice(0, 200)

  const fileRecord = await prisma.file.create({
    data: {
      name: nombreOriginal,
      mime,
      size: file.data.length,
      path: `/uploads/${carpeta}/${nombreArchivo}`,
      checksum,
      ownerId: usuario.id,
      ...(postId !== undefined && { postImages: { create: { postId } } }),
    },
  })

  return {
    id: fileRecord.id,
    name: fileRecord.name,
    size: fileRecord.size,
    type: fileRecord.mime,
    url: fileRecord.path,
  }
})
