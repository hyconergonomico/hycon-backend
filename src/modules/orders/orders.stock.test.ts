import { describe, expect, it, vi } from 'vitest';
import { descontarStock, type ClienteDeStock } from './orders.stock';

// Almacen de mentira que si acumula: un doble que diga siempre lo mismo daria
// la condicion por buena sin probarla
const almacen = (stocks: Record<number, number>) => {
  const lineas: { productId: number | null; quantity: number }[] = [];
  const cliente: ClienteDeStock = {
    orderItem: { findMany: vi.fn().mockImplementation(() => Promise.resolve(lineas)) },
    product: {
      updateMany: vi.fn().mockImplementation(({ where, data }) => {
        const actual = stocks[where.productId];
        if (actual === undefined) return Promise.resolve({ count: 0 });
        const minimo = where.stock.gte ?? (where.stock.gt ?? 0) + 1;
        if (actual < minimo) return Promise.resolve({ count: 0 });
        stocks[where.productId] =
          typeof data.stock === 'number' ? data.stock : actual - data.stock.decrement;
        return Promise.resolve({ count: 1 });
      }),
    },
  };
  return { cliente, stocks, pedir: (productId: number | null, quantity: number) => lineas.push({ productId, quantity }) };
};

describe('descuento de inventario al pagar', () => {
  it('resta lo comprado del stock del producto', async () => {
    const { cliente, stocks, pedir } = almacen({ 7: 10 });
    pedir(7, 3);

    expect(await descontarStock(cliente, 1)).toEqual([]);
    expect(stocks[7]).toBe(7);
  });

  it('resta cada producto del pedido por separado', async () => {
    const { cliente, stocks, pedir } = almacen({ 7: 10, 9: 2 });
    pedir(7, 1);
    pedir(9, 2);

    await descontarStock(cliente, 1);
    expect(stocks).toEqual({ 7: 9, 9: 0 });
  });

  // El caso que preocupaba: dos compras de la ultima unidad
  it('la segunda compra de la ultima unidad no deja el stock en negativo', async () => {
    const { cliente, stocks, pedir } = almacen({ 7: 1 });
    pedir(7, 1);

    const primera = await descontarStock(cliente, 1);
    const segunda = await descontarStock(cliente, 2);

    expect(primera).toEqual([]);
    expect(stocks[7]).toBe(0);
    expect(segunda).toEqual([{ productId: 7, pedidas: 1 }]);
  });

  it('deja constancia cuando se vendio mas de lo que habia', async () => {
    const { cliente, stocks, pedir } = almacen({ 7: 2 });
    pedir(7, 5);

    expect(await descontarStock(cliente, 1)).toEqual([{ productId: 7, pedidas: 5 }]);
    // Se baja a cero: dejarlo en 2 diria que hay stock que ya no existe
    expect(stocks[7]).toBe(0);
  });

  // El dinero ya entro cuando se llama: no puede romper el pago
  it('nunca lanza aunque no quede nada', async () => {
    const { cliente, pedir } = almacen({ 7: 0 });
    pedir(7, 1);

    await expect(descontarStock(cliente, 1)).resolves.toEqual([{ productId: 7, pedidas: 1 }]);
  });

  it('ignora las lineas que no son de producto', async () => {
    const { cliente, pedir } = almacen({ 7: 5 });
    pedir(null, 1);

    expect(await descontarStock(cliente, 1)).toEqual([]);
    expect(cliente.product.updateMany).not.toHaveBeenCalled();
  });

  // Los cursos no llevan inventario: solo se piden las lineas de producto
  it('solo mira las lineas de producto del pedido', async () => {
    const { cliente } = almacen({});
    await descontarStock(cliente, 42);

    expect(cliente.orderItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { orderId: 42, itemType: 'product' } })
    );
  });

  it('descuenta condicionando a que haya suficiente, no leyendo y escribiendo', async () => {
    const { cliente, pedir } = almacen({ 7: 10 });
    pedir(7, 4);
    await descontarStock(cliente, 1);

    expect(cliente.product.updateMany).toHaveBeenCalledWith({
      where: { productId: 7, stock: { gte: 4 } },
      data: { stock: { decrement: 4 } },
    });
  });
});
