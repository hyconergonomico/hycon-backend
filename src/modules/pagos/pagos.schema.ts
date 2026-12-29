import { z } from 'zod';

/**
 * Lo que devuelve la libreria Culqi3DS tras autenticar con el banco. Llega tal
 * cual desde el navegador y se reenvia a Culqi sin interpretarlo.
 */
const autenticacion3DS = z.object({
  eci: z.string().trim().min(1).max(10),
  xid: z.string().trim().min(1).max(100),
  cavv: z.string().trim().min(1).max(100),
  protocolVersion: z.string().trim().min(1).max(20),
  directoryServerTransactionId: z.string().trim().max(100).optional(),
});

/**
 * Token que devuelve Culqi en el navegador. El prefijo cambia segun el medio
 * (la tarjeta da tkn_, Yape da el suyo), asi que no se fija cual es: quien
 * decide si el token sirve es Culqi al cobrar, no nosotros. Aqui solo se acota
 * la forma para no reenviar cualquier cosa.
 */
const tokenCulqi = z
  .string()
  .trim()
  .regex(/^[a-z]{3}_(test|live)_[A-Za-z0-9]+$/, 'El token del pago no es valido')
  .max(100, 'El token del pago no es valido');

export const cobroCulqiSchema = z.object({
  pedidoUuid: z.string().uuid('El pedido no es valido'),
  tokenId: tokenCulqi,
  // UUID v4 que genera Culqi3DS.generateDevice() en el navegador
  deviceFingerPrintId: z.string().trim().uuid('El identificador del dispositivo no es valido'),
  autenticacion3DS: autenticacion3DS.optional(),
});

export type CobroCulqiInput = z.infer<typeof cobroCulqiSchema>;
