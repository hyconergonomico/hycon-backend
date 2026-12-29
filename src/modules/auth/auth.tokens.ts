import { createHash } from 'crypto';

/**
 * Lo que se guarda de un token, nunca el token.
 * Vale para la sesion y para la recuperacion de contrasena: del hash no se
 * puede volver al original, asi que quien lea la base no entra a ninguna cuenta.
 */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
