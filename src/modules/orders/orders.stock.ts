/**
 * Descuento de inventario cuando un pedido queda pagado.
 *
 * Se hace con una condicion en la propia orden a la base (stock >= cantidad),
 * que Postgres resuelve de una sola vez. Asi dos compras del mismo producto en
 * el mismo instante no se pisan: la segunda no afecta ninguna fila y se entera.
 */

export interface LineaDePedido {
  productId: number | null;
  quantity: number;
}

/** Un producto que se vendio por encima de lo que habia */
export interface Faltante {
  productId: number;
  pedidas: number;
}

export interface ClienteDeStock {
  orderItem: {
    findMany(args: {
      where: { orderId: number; itemType: string };
      select: { productId: true; quantity: true };
    }): Promise<LineaDePedido[]>;
  };
  product: {
    updateMany(args: {
      where: { productId: number; stock: { gte?: number; gt?: number } };
      data: { stock: { decrement: number } | number };
    }): Promise<{ count: number }>;
  };
}

/**
 * Descuenta el stock de los productos del pedido. Los cursos no llevan.
 *
 * Nunca lanza: cuando se llama, el dinero ya entro. Dejar el pedido sin marcar
 * por un descuadre de inventario seria peor que el descuadre. Lo que no se pudo
 * descontar se devuelve para que quede constancia.
 */
export const descontarStock = async (
  cliente: ClienteDeStock,
  orderId: number
): Promise<Faltante[]> => {
  const lineas = await cliente.orderItem.findMany({
    where: { orderId, itemType: 'product' },
    select: { productId: true, quantity: true },
  });

  const faltantes: Faltante[] = [];

  for (const linea of lineas) {
    if (linea.productId === null) continue;

    const { count } = await cliente.product.updateMany({
      where: { productId: linea.productId, stock: { gte: linea.quantity } },
      data: { stock: { decrement: linea.quantity } },
    });
    if (count === 1) continue;

    // No alcanzaba: se baja a cero en vez de dejar un stock que ya no existe
    await cliente.product.updateMany({
      where: { productId: linea.productId, stock: { gt: 0 } },
      data: { stock: 0 },
    });
    faltantes.push({ productId: linea.productId, pedidas: linea.quantity });
  }

  return faltantes;
};

/** Deja en el log los productos que se vendieron sin stock, para revisarlos */
export const avisarFaltantes = (codigo: string, faltantes: Faltante[]): void => {
  if (faltantes.length === 0) return;
  const detalle = faltantes.map((f) => `producto ${f.productId} x${f.pedidas}`).join(', ');
  console.warn(`[pedidos] ${codigo} pagado sin stock suficiente: ${detalle}`);
};
