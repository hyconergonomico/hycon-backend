import { describe, expect, it } from 'vitest';
import { aCursoPublico, aPaginacion, aProductoPublico } from './catalog.mapper';
import type { CursoBase, ProductoBase } from './catalog.types';

const curso = (cambios: Partial<CursoBase> = {}): CursoBase => ({
  courseId: 3,
  uuid: 'b7b299d8-ee8f-4bea-a618-0a5f8261136f',
  previewSeconds: 60,
  ownerId: 1,
  name: 'Ergonomía en oficinas',
  description: null,
  videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  thumbnailUrl: null,
  durationMinutes: 150,
  price: '219.00',
  discountPrice: null,
  status: 'active',
  createdAt: new Date('2026-09-10T12:00:00.000Z'),
  ...cambios,
});

describe('aCursoPublico', () => {
  it('deja el video listo para incrustar y los precios como numeros', () => {
    const publico = aCursoPublico(curso({ discountPrice: '199.90' }));

    expect(publico).toMatchObject({
      youtubeId: 'dQw4w9WgXcQ',
      price: 219,
      discountPrice: 199.9,
    });
  });

  // El correlativo de la base no sale nunca: por la API solo viaja el uuid
  it('no expone el identificador interno', () => {
    const publico = aCursoPublico(curso());

    expect(publico).not.toHaveProperty('courseId');
    expect(publico).not.toHaveProperty('ownerId');
  });

  it('cuenta las partes del temario', () => {
    expect(aCursoPublico(curso({ _count: { lessons: 4 } })).partes).toBe(4);
  });

  it('un curso sin partes informa cero, no undefined', () => {
    expect(aCursoPublico(curso()).partes).toBe(0);
  });
});

describe('aPaginacion', () => {
  it('calcula las paginas que hacen falta', () => {
    expect(aPaginacion(2, 6, 25)).toEqual({
      pagina: 2,
      porPagina: 6,
      total: 25,
      totalPaginas: 5,
    });
  });

  // Sin resultados se informa una pagina, para no mostrar "pagina 1 de 0"
  it('sin resultados sigue habiendo una pagina', () => {
    expect(aPaginacion(1, 6, 0).totalPaginas).toBe(1);
  });
});

describe('galeria en el producto publico', () => {
  const productoBase = {
    productId: 1,
    uuid: '7b73989c-0719-4c06-bd1e-8c7ae193a432',
    ownerId: 4,
    name: 'Caja de carton',
    description: null,
    brand: null,
    model: null,
    color: null,
    price: { toString: () => '25.90' },
    discountPrice: null,
    stock: 12,
    shippingAgencies: [],
    status: 'active',
    createdAt: new Date('2026-09-10T12:00:00.000Z'),
    images: [],
  } as unknown as ProductoBase;

  const conImagenes = (images: Array<{ imageUrl: string; isThumbnail: boolean }>) =>
    aProductoPublico({ ...productoBase, images } as ProductoBase);

  it('devuelve todas las fotos con la principal primero', () => {
    const publico = conImagenes([
      { imageUrl: 'https://cdn.hycon.lat/b.webp', isThumbnail: false },
      { imageUrl: 'https://cdn.hycon.lat/a.webp', isThumbnail: true },
      { imageUrl: 'https://cdn.hycon.lat/c.webp', isThumbnail: false },
    ]);

    expect(publico.imageUrl).toBe('https://cdn.hycon.lat/a.webp');
    expect(publico.imageUrls).toEqual([
      'https://cdn.hycon.lat/a.webp',
      'https://cdn.hycon.lat/b.webp',
      'https://cdn.hycon.lat/c.webp',
    ]);
  });

  it('deja la galeria vacia cuando el producto no tiene fotos', () => {
    const publico = conImagenes([]);
    expect(publico.imageUrl).toBeNull();
    expect(publico.imageUrls).toEqual([]);
  });

  // Sin ninguna marcada como principal se toma la primera, y la galeria no la repite
  it('no duplica la portada si ninguna esta marcada como principal', () => {
    const publico = conImagenes([
      { imageUrl: 'https://cdn.hycon.lat/x.webp', isThumbnail: false },
      { imageUrl: 'https://cdn.hycon.lat/y.webp', isThumbnail: false },
    ]);
    expect(publico.imageUrls).toEqual(['https://cdn.hycon.lat/x.webp', 'https://cdn.hycon.lat/y.webp']);
  });
});
