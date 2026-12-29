import { describe, expect, it } from 'vitest';
import { ESTADO_INICIADO, filtroDeMisCompras } from './orders.filtro';

describe('que ve el cliente en sus compras', () => {
  // La regla: un pedido solo es una compra suya cuando el cobro entro o cuando
  // se esta coordinando por WhatsApp. Un intento de tarjeta fallido no cuenta.
  it('deja fuera los pedidos iniciados y nunca cobrados', () => {
    const filtro = filtroDeMisCompras(7, { estado: 'todos' });

    expect(filtro.paymentStatus).toEqual({ not: ESTADO_INICIADO });
  });

  it('cada cliente solo ve lo suyo', () => {
    expect(filtroDeMisCompras(7, { estado: 'todos' }).userId).toBe(7);
    expect(filtroDeMisCompras(8, { estado: 'todos' }).userId).toBe(8);
  });

  it('filtrando por pagado pide exactamente ese estado', () => {
    expect(filtroDeMisCompras(7, { estado: 'pagado' }).paymentStatus).toBe('pagado');
  });

  // Ni filtrando a mano: 'iniciado' no esta en los estados que admite la consulta
  it('filtrando por pendiente no cuela los iniciados', () => {
    expect(filtroDeMisCompras(7, { estado: 'pendiente' }).paymentStatus).toBe('pendiente');
  });

  it('el dia hasta entra entero', () => {
    const filtro = filtroDeMisCompras(7, { estado: 'todos', desde: '2026-12-01', hasta: '2026-12-31' });

    expect(filtro.createdAt).toEqual({
      gte: new Date('2026-12-01T00:00:00.000Z'),
      lte: new Date('2026-12-31T23:59:59.999Z'),
    });
  });

  it('sin fechas no pone rango', () => {
    expect(filtroDeMisCompras(7, { estado: 'todos' }).createdAt).toBeUndefined();
  });

  it('busca por el nombre del producto y del curso', () => {
    const filtro = filtroDeMisCompras(7, { estado: 'todos', buscar: 'silla' });

    expect(JSON.stringify(filtro.items)).toContain('silla');
    expect(JSON.stringify(filtro.items)).toContain('insensitive');
  });
});
