import { randomBytes } from 'crypto';
import { hashToken } from './auth.tokens';

/** Lo que vive un enlace de recuperacion. Corto a proposito: es una llave de entrada */
export const MINUTOS_VALIDEZ_ENLACE = 60;

/** Bytes del token. 32 bytes son 64 caracteres: no se adivina por fuerza bruta */
const BYTES_TOKEN = 32;

export interface TokenRecuperacion {
  /** Lo que viaja en el correo. No se guarda en ningun sitio */
  token: string;
  /** Lo unico que se guarda: del hash no se puede volver al token */
  tokenHash: string;
  expiresAt: Date;
}

export const crearTokenRecuperacion = (ahora: Date): TokenRecuperacion => {
  const token = randomBytes(BYTES_TOKEN).toString('hex');
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(ahora.getTime() + MINUTOS_VALIDEZ_ENLACE * 60 * 1000),
  };
};

export interface PeticionGuardada {
  expiresAt: Date;
  usedAt: Date | null;
}

/**
 * Por que no sirve una peticion, o null si sirve.
 * El mensaje es el mismo en los dos casos: a quien escribe no le cambia nada
 * saber si el enlace caduco o ya se uso, y decirlo da pistas a quien no deberia.
 */
export const motivoEnlaceInvalido = (
  peticion: PeticionGuardada | null,
  ahora: Date
): string | null => {
  const generico = 'El enlace ya no sirve. Pide uno nuevo desde "Olvide mi contrasena".';
  if (!peticion) return generico;
  if (peticion.usedAt) return generico;
  if (peticion.expiresAt.getTime() <= ahora.getTime()) return generico;
  return null;
};

/** La pagina donde el usuario escribe la contrasena nueva */
export const enlaceDeRecuperacion = (sitio: string, token: string): string =>
  `${sitio.replace(/\/+$/, '')}/restablecer-contrasena?token=${token}`;

/**
 * La misma respuesta exista o no la cuenta. Si cambiara, cualquiera podria
 * averiguar que correos estan registrados probando uno a uno.
 */
export const RESPUESTA_NEUTRA =
  'Si ese correo tiene una cuenta, te enviamos un enlace para crear una contrasena nueva. Revisa tambien la carpeta de spam.';

export const asuntoRecuperacion = 'Recupera tu contrasena de Hycon';

export const textoRecuperacion = (nombre: string, enlace: string): string =>
  [
    `Hola ${nombre},`,
    '',
    'Pediste crear una contrasena nueva para tu cuenta de Hycon. Entra aqui:',
    enlace,
    '',
    `El enlace sirve una sola vez y caduca en ${MINUTOS_VALIDEZ_ENLACE} minutos.`,
    '',
    'Si no fuiste tu, no hagas nada: tu contrasena sigue siendo la de siempre.',
    '',
    'Hycon',
  ].join('\n');

const VERDE = '#3b7d7b';
const VERDE_OSCURO = '#1c3a39';
const TEXTO = '#171717';
const SUAVE = '#737373';

const escapar = (texto: string) =>
  texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const htmlRecuperacion = (nombre: string, enlace: string): string => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Recupera tu contrasena</title></head>
<body style="margin:0;padding:24px;background:#f3f8f7;font-family:Arial,Helvetica,sans-serif;color:${TEXTO}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;overflow:hidden">
<tr><td style="background:${VERDE_OSCURO};padding:20px 24px;color:#ffffff;font-size:18px;font-weight:bold">Hycon</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 16px;font-size:16px">Hola ${escapar(nombre)},</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">Pediste crear una contrase&ntilde;a nueva para tu cuenta.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${VERDE};border-radius:10px">
<a href="${escapar(enlace)}" style="display:inline-block;padding:13px 28px;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">Crear contrase&ntilde;a nueva</a>
</td></tr></table>
<p style="margin:24px 0 0;font-size:13px;color:${SUAVE};line-height:1.5">El enlace sirve una sola vez y caduca en ${MINUTOS_VALIDEZ_ENLACE} minutos.</p>
<p style="margin:8px 0 0;font-size:13px;color:${SUAVE};line-height:1.5">Si no fuiste t&uacute;, no hagas nada: tu contrase&ntilde;a sigue siendo la de siempre.</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
