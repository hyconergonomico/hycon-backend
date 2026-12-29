/**
 * Que pedidos ve un cliente en "Mis compras".
 *
 * Esta aparte del servicio para poder probarlo: dentro, la consulta se arma
 * junto con la llamada a Prisma y las pruebas no la alcanzan.
 */

/** Pedido creado para cobrar con tarjeta, mientras el cobro no entre */
export const ESTADO_INICIADO = 'iniciado';

interface Consulta {
  buscar?: string;
  estado: string;
  desde?: string;
  hasta?: string;
}

export const filtroDeMisCompras = (userId: number, { buscar, estado, desde, hasta }: Consulta) => ({
  userId,
  // Un cobro con tarjeta que no entro no es una compra suya: nunca pago
  ...(estado !== 'todos' ? { paymentStatus: estado } : { paymentStatus: { not: ESTADO_INICIADO } }),
  ...(desde || hasta
    ? {
        createdAt: {
          ...(desde ? { gte: new Date(`${desde}T00:00:00.000Z`) } : {}),
          // El dia "hasta" entra entero
          ...(hasta ? { lte: new Date(`${hasta}T23:59:59.999Z`) } : {}),
        },
      }
    : {}),
  // Se busca por lo que el cliente recuerda: el nombre del articulo
  ...(buscar
    ? {
        items: {
          some: {
            OR: [
              { product: { name: { contains: buscar, mode: 'insensitive' as const } } },
              { course: { name: { contains: buscar, mode: 'insensitive' as const } } },
            ],
          },
        },
      }
    : {}),
});
