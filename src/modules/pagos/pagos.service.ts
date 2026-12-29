import { AppError } from '../../core/errors/AppError';
import { env, culqiActivo } from '../../core/config/env';
import { prisma } from '../../core/database/prisma';
import { crearCargoEnCulqi, type DatosDelCargo, type RespuestaCargo } from './pagos.culqi';
import { avisarFaltantes, descontarStock } from '../orders/orders.stock';
import { crearAvisoPedidos, type AvisoPedido } from '../orders/orders.correo';
import { correo } from '../../core/correo/correo.service';
import { aPedidoPublico, seleccionPedido } from '../orders/orders.mapper';
import { TELEFONO_CONTACTO } from '../../core/config/empresa';
import type { PedidoBase, PedidoPublico } from '../orders/orders.types';
import type { CobroCulqiInput } from './pagos.schema';

/**
 * Topes que impone Culqi3DS al monto, en centimos. Un carrito fuera de rango
 * no se puede cobrar con tarjeta y se deriva a coordinacion por WhatsApp.
 */
export const CENTIMOS_MINIMO = 300;
export const CENTIMOS_MAXIMO = 999900;

export interface PedidoACobrar {
  orderId: number;
  total: number;
  estadoPago: string;
  correo: string;
  nombre: string;
  apellido: string;
  telefono: string | null;
}

export interface DependenciasPagos {
  buscarPedido(uuid: string, userId: number): Promise<PedidoACobrar | null>;
  marcarPagado(orderId: number, cargoId: string): Promise<void>;
  cobrar(datos: DatosDelCargo): Promise<RespuestaCargo>;
  /** El pedido ya pagado, tal como lo ve el cliente, para la constancia */
  pedidoPublico(uuid: string): Promise<PedidoPublico | null>;
}

export const dependenciasReales: DependenciasPagos = {
  async buscarPedido(uuid, userId) {
    // El userId va en el where: un pedido ajeno no debe ni encontrarse
    const pedido = await prisma.order.findFirst({
      where: { uuid, userId },
      select: {
        orderId: true,
        total: true,
        paymentStatus: true,
        user: { select: { email: true, name: true, lastname: true, phone: true } },
      },
    });
    if (!pedido) return null;
    return {
      orderId: pedido.orderId,
      total: Number(pedido.total.toString()),
      estadoPago: pedido.paymentStatus,
      correo: pedido.user.email,
      nombre: pedido.user.name,
      apellido: pedido.user.lastname,
      telefono: pedido.user.phone,
    };
  },

  async marcarPagado(orderId, cargoId) {
    // El pedido, su cobro y el inventario cuentan lo mismo o no cuentan nada
    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { orderId }, data: { paymentStatus: 'pagado' } });
      await tx.payment.updateMany({
        where: { orderId },
        data: { provider: 'culqi', status: 'pagado', transactionId: cargoId },
      });
      avisarFaltantes(cargoId, await descontarStock(tx, orderId));
    });
  },

  cobrar: crearCargoEnCulqi,

  async pedidoPublico(uuid) {
    const pedido = await prisma.order.findUnique({ where: { uuid }, select: seleccionPedido });
    return pedido ? aPedidoPublico(pedido as unknown as PedidoBase) : null;
  },
};

/** Culqi cobra en centimos enteros; el pedido guarda soles con dos decimales */
export const aCentimos = (soles: number): number => Math.round(soles * 100);

export type ResultadoCobro =
  | { estado: 'pagado'; cargoId: string; mensaje: string }
  | { estado: 'requiere-3ds' };

export const crearServicioPagos = (
  deps: DependenciasPagos,
  aviso: AvisoPedido = crearAvisoPedidos(correo, env.CORREO.avisos, env.SITIO_URL, TELEFONO_CONTACTO)
) => ({
  /** Lo que el navegador necesita saber antes de abrir el checkout */
  configuracion() {
    return {
      habilitado: culqiActivo(),
      llavePublica: culqiActivo() ? env.CULQI.llavePublica : '',
      montoMinimo: CENTIMOS_MINIMO / 100,
      montoMaximo: CENTIMOS_MAXIMO / 100,
    };
  },

  async cobrarConTarjeta(datos: CobroCulqiInput, userId: number): Promise<ResultadoCobro> {
    if (!culqiActivo()) {
      throw new AppError('El pago con tarjeta no esta disponible en este momento', 503);
    }

    const pedido = await deps.buscarPedido(datos.pedidoUuid, userId);
    if (!pedido) throw new AppError('Pedido no encontrado', 404);

    // Cobrar dos veces el mismo pedido es peor que no cobrarlo
    if (pedido.estadoPago === 'pagado') {
      throw new AppError('Este pedido ya esta pagado', 409);
    }

    // El monto sale del pedido guardado, nunca del navegador: si viniera del
    // cliente, bastaria con editar la peticion para pagar un sol
    const centimos = aCentimos(pedido.total);
    if (centimos < CENTIMOS_MINIMO || centimos > CENTIMOS_MAXIMO) {
      throw new AppError(
        `Con tarjeta solo se pueden cobrar montos entre S/ ${CENTIMOS_MINIMO / 100} y S/ ${CENTIMOS_MAXIMO / 100}. Coordina este pedido por WhatsApp.`,
        422
      );
    }

    const respuesta = await deps.cobrar({
      centimos,
      correo: pedido.correo,
      tokenId: datos.tokenId,
      deviceFingerPrintId: datos.deviceFingerPrintId,
      nombre: pedido.nombre,
      apellido: pedido.apellido,
      telefono: pedido.telefono ?? undefined,
      pedidoUuid: datos.pedidoUuid,
      autenticacion3DS: datos.autenticacion3DS,
    });

    if (respuesta.tipo === 'requiere-3ds') return { estado: 'requiere-3ds' };
    if (respuesta.tipo === 'rechazado') throw new AppError(respuesta.mensaje, 402);

    await deps.marcarPagado(pedido.orderId, respuesta.cargoId);

    // La constancia va aparte: el dinero ya entro, asi que un correo caido no
    // puede convertir un cobro bueno en un error para el cliente
    try {
      const publico = await deps.pedidoPublico(datos.pedidoUuid);
      if (publico) {
        await aviso.pagado(publico, { nombre: `${pedido.nombre} ${pedido.apellido}`.trim(), correo: pedido.correo });
      }
    } catch (fallo) {
      console.error(`[pagos] cobro ${respuesta.cargoId} hecho, pero fallo el aviso`, fallo);
    }

    return { estado: 'pagado', cargoId: respuesta.cargoId, mensaje: respuesta.mensaje };
  },
});

export const pagosService = crearServicioPagos(dependenciasReales);
