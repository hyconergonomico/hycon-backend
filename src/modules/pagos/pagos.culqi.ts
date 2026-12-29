import { env } from '../../core/config/env';

/** Lo que Culqi llama "authentication_3DS": lo devuelve su libreria en el navegador */
export interface Autenticacion3DS {
  eci: string;
  xid: string;
  cavv: string;
  protocolVersion: string;
  directoryServerTransactionId?: string;
}

export interface DatosDelCargo {
  /** En centimos enteros: Culqi no acepta decimales */
  centimos: number;
  correo: string;
  tokenId: string;
  deviceFingerPrintId: string;
  nombre?: string;
  apellido?: string;
  telefono?: string;
  /** Referencia del pedido, para conciliar desde el panel de Culqi */
  pedidoUuid: string;
  autenticacion3DS?: Autenticacion3DS;
}

export type RespuestaCargo =
  | { tipo: 'cobrado'; cargoId: string; mensaje: string }
  | { tipo: 'requiere-3ds' }
  | { tipo: 'rechazado'; mensaje: string; codigo?: string };

interface CuerpoCulqi {
  object?: string;
  id?: string;
  user_message?: string;
  merchant_message?: string;
  code?: string;
  [clave: string]: unknown;
}

const MENSAJE_GENERICO = 'No se pudo procesar el pago. Intenta de nuevo o escribenos por WhatsApp.';

/**
 * Decide que paso del flujo representa una respuesta de Culqi.
 *
 * No se mira solo el codigo HTTP a proposito: la documentacion de Culqi se
 * contradice entre dos paginas sobre si el 200 o el 201 es el cargo hecho.
 * Lo que no admite dos lecturas es el cuerpo: un cargo trae su id "chr_".
 */
export const interpretarRespuesta = (estado: number, cuerpo: CuerpoCulqi): RespuestaCargo => {
  const esCargo = cuerpo.object === 'charge' || String(cuerpo.id ?? '').startsWith('chr_');
  if (esCargo) {
    return {
      tipo: 'cobrado',
      cargoId: String(cuerpo.id),
      mensaje: cuerpo.user_message || 'Pago aprobado',
    };
  }

  // De 400 para arriba es un rechazo: Culqi explica el motivo en user_message
  if (estado >= 400) {
    return {
      tipo: 'rechazado',
      mensaje: cuerpo.user_message || cuerpo.merchant_message || MENSAJE_GENERICO,
      codigo: cuerpo.code,
    };
  }

  // Respuesta buena que no es un cargo: el motor antifraude pide autenticar
  return { tipo: 'requiere-3ds' };
};

const cuerpoDelCargo = (datos: DatosDelCargo) => ({
  amount: datos.centimos,
  currency_code: 'PEN',
  email: datos.correo,
  source_id: datos.tokenId,
  description: `Pedido ${datos.pedidoUuid}`,
  // Conciliacion: el panel de Culqi muestra esto en el detalle del cargo
  metadata: { pedido: datos.pedidoUuid },
  // Cuantos mas datos reales, menos denegaciones del motor de fraude
  antifraud_details: {
    first_name: datos.nombre,
    last_name: datos.apellido,
    phone_number: datos.telefono,
    device_finger_print_id: datos.deviceFingerPrintId,
  },
  ...(datos.autenticacion3DS ? { authentication_3DS: datos.autenticacion3DS } : {}),
});

/** Pide el cargo a Culqi con la llave privada. Nunca se llama desde el navegador. */
export const crearCargoEnCulqi = async (datos: DatosDelCargo): Promise<RespuestaCargo> => {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${env.CULQI.api}/charges`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.CULQI.llavePrivada}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(cuerpoDelCargo(datos)),
    });
  } catch {
    // Culqi inalcanzable: no se sabe si cobro, asi que el pedido no se toca
    return { tipo: 'rechazado', mensaje: 'No pudimos contactar con la pasarela de pagos. Intenta de nuevo.' };
  }

  const cuerpo = (await respuesta.json().catch(() => ({}))) as CuerpoCulqi;
  return interpretarRespuesta(respuesta.status, cuerpo);
};
