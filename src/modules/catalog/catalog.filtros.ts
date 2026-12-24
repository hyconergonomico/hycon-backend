import { prisma } from '../../core/database/prisma';
import type { Prisma } from '../../generated/prisma/client';
import type { ListadoQuery } from './catalog.schema';

type Filtros = Omit<ListadoQuery, 'pagina' | 'porPagina'>;
export function consultaProductos(f: Filtros) {
  const where: Prisma.ProductWhereInput = {};
  if (f.estado !== 'todos') where.status = f.estado;
  if (f.buscar) where.OR = ['name', 'description', 'brand', 'model'].map((campo) =>
    ({ [campo]: { contains: f.buscar, mode: 'insensitive' } }));
  if (f.precioMin !== undefined || f.precioMax !== undefined) where.price = { gte: f.precioMin, lte: f.precioMax };
  if (f.marca) where.brand = { equals: f.marca, mode: 'insensitive' };
  if (f.modelo) where.model = { equals: f.modelo, mode: 'insensitive' };
  if (f.color) where.color = { equals: f.color, mode: 'insensitive' };
  if (f.oferta) where.discountPrice = { lt: prisma.product.fields.price };
  if (f.stock) where.stock = f.stock === 'disponible' ? { gt: 0 } : 0;
  const principal: Prisma.ProductOrderByWithRelationInput = f.orden === 'nombre' ? { name: 'asc' }
    : f.orden === 'precio-asc' ? { price: 'asc' } : f.orden === 'precio-desc' ? { price: 'desc' }
    : { createdAt: f.orden === 'antiguos' ? 'asc' : 'desc' };
  return { where, orderBy: [principal, { productId: 'desc' as const }] };
}
export function consultaCursos(f: Filtros) {
  const where: Prisma.CourseWhereInput = {};
  if (f.estado !== 'todos') where.status = f.estado;
  if (f.buscar) where.OR = ['name', 'description'].map((campo) =>
    ({ [campo]: { contains: f.buscar, mode: 'insensitive' } }));
  if (f.precioMin !== undefined || f.precioMax !== undefined) where.price = { gte: f.precioMin, lte: f.precioMax };
  if (f.oferta) where.discountPrice = { lt: prisma.course.fields.price };
  if (f.conAvance) {
    where.AND = [{ OR: [
      { videoUrl: { not: null } },
      { lessons: { some: { isPreview: true, videoUrl: { not: null } } } },
    ] }];
  }
  if (f.partes === 0) where.lessons = { none: {} };
  if (f.duracionMax !== undefined) where.durationMinutes = { lte: f.duracionMax };
  const principal: Prisma.CourseOrderByWithRelationInput = f.orden === 'nombre' ? { name: 'asc' }
    : f.orden === 'precio-asc' ? { price: 'asc' } : f.orden === 'precio-desc' ? { price: 'desc' }
    : { createdAt: f.orden === 'antiguos' ? 'asc' : 'desc' };
  return { where, orderBy: [principal, { courseId: 'desc' as const }] };
}
