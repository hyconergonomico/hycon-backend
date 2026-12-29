import type { PedidoBase, PedidoPublico } from './orders.types';

/**
 * Paso de la fila de la base a lo que ve el cliente. Vive aparte del servicio
 * para que quien solo necesita leer un pedido (el cobro, por ejemplo) no tenga
 * que arrastrar todo el servicio de pedidos.
 */

/** Codigo corto que el cliente menciona al escribirnos */
export const codigoDePedido = (uuid: string): string => `PED-${uuid.slice(-6).toUpperCase()}`;

const aNumero = (valor: { toString(): string }): number => Number(valor.toString());

// Dos decimales: sumar centimos en coma flotante arrastra errores (19.90 por 3)
const redondear = (valor: number): number => Math.round(valor * 100) / 100;

export const seleccionPedido = {
  uuid: true,
  subtotal: true,
  discount: true,
  total: true,
  paymentStatus: true,
  receiptType: true,
  taxId: true,
  businessName: true,
  createdAt: true,
  items: {
    select: {
      itemType: true,
      quantity: true,
      price: true,
      // Una miniatura por linea para el correo; la marcada manda, si no la primera
      product: {
        select: {
          name: true,
          images: { select: { imageUrl: true }, orderBy: { isThumbnail: 'desc' }, take: 1 },
        },
      },
      course: { select: { courseId: true, name: true, thumbnailUrl: true } },
    },
  },
  payments: { select: { provider: true }, take: 1 },
} as const;

export const aPedidoPublico = (pedido: PedidoBase): PedidoPublico => ({
  uuid: pedido.uuid,
  codigo: codigoDePedido(pedido.uuid),
  estadoPago: pedido.paymentStatus,
  metodoPago: pedido.payments[0]?.provider ?? 'desconocido',
  subtotal: aNumero(pedido.subtotal),
  descuento: aNumero(pedido.discount),
  total: aNumero(pedido.total),
  createdAt: pedido.createdAt.toISOString(),
  comprobante: { tipo: pedido.receiptType, ruc: pedido.taxId, razonSocial: pedido.businessName },
  items: pedido.items.map((linea) => ({
    tipo: linea.itemType === 'product' ? 'producto' : 'curso',
    nombre: linea.product?.name ?? linea.course?.name ?? 'Articulo retirado',
    imagen: linea.product?.images?.[0]?.imageUrl ?? linea.course?.thumbnailUrl ?? null,
    cantidad: linea.quantity,
    precio: aNumero(linea.price),
    total: redondear(aNumero(linea.price) * linea.quantity),
    devolucion: null,
  })),
});
