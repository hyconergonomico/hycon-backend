import { describe, expect, it } from 'vitest';
import {
  asuntoRecuperacion,
  crearTokenRecuperacion,
  enlaceDeRecuperacion,
  htmlRecuperacion,
  MINUTOS_VALIDEZ_ENLACE,
  motivoEnlaceInvalido,
  RESPUESTA_NEUTRA,
  textoRecuperacion,
} from './auth.recuperacion';
import { hashToken } from './auth.tokens';

const AHORA = new Date('2026-12-29T07:00:00.000Z');

describe('el token de recuperacion', () => {
  it('es largo y en hexadecimal, no se adivina', () => {
    expect(crearTokenRecuperacion(AHORA).token).toMatch(/^[a-f0-9]{64}$/);
  });

  // Si se guardara el token, quien leyera la base entraria a cualquier cuenta
  it('lo que se guarda es el hash, no el token', () => {
    const { token, tokenHash } = crearTokenRecuperacion(AHORA);

    expect(tokenHash).toBe(hashToken(token));
    expect(tokenHash).not.toBe(token);
  });

  it('caduca a la hora de pedirlo', () => {
    const { expiresAt } = crearTokenRecuperacion(AHORA);

    expect(MINUTOS_VALIDEZ_ENLACE).toBe(60);
    expect(expiresAt.getTime() - AHORA.getTime()).toBe(60 * 60 * 1000);
  });

  it('nunca sale dos veces el mismo', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => crearTokenRecuperacion(AHORA).token));

    expect(tokens.size).toBe(50);
  });
});

describe('cuando un enlace deja de servir', () => {
  const vivo = { expiresAt: new Date(AHORA.getTime() + 60_000), usedAt: null };

  it('el que esta dentro de plazo y sin usar sirve', () => {
    expect(motivoEnlaceInvalido(vivo, AHORA)).toBeNull();
  });

  it('no sirve el que ya se uso', () => {
    expect(motivoEnlaceInvalido({ ...vivo, usedAt: AHORA }, AHORA)).not.toBeNull();
  });

  it('no sirve el caducado', () => {
    expect(motivoEnlaceInvalido({ expiresAt: AHORA, usedAt: null }, AHORA)).not.toBeNull();
  });

  it('no sirve uno que no existe', () => {
    expect(motivoEnlaceInvalido(null, AHORA)).not.toBeNull();
  });

  // Decir "caducado" o "ya usado" le da pistas a quien prueba enlaces ajenos
  it('el motivo es el mismo en todos los casos', () => {
    const motivos = new Set([
      motivoEnlaceInvalido(null, AHORA),
      motivoEnlaceInvalido({ ...vivo, usedAt: AHORA }, AHORA),
      motivoEnlaceInvalido({ expiresAt: AHORA, usedAt: null }, AHORA),
    ]);

    expect(motivos.size).toBe(1);
  });
});

describe('el enlace que viaja en el correo', () => {
  it('lleva al formulario con el token', () => {
    expect(enlaceDeRecuperacion('https://hycon.lat', 'abc123')).toBe(
      'https://hycon.lat/restablecer-contrasena?token=abc123'
    );
  });

  // Sin esto saldria una direccion con doble barra, que algunos correos cortan
  it('no duplica la barra si el sitio termina en una', () => {
    expect(enlaceDeRecuperacion('https://hycon.lat/', 'abc123')).toBe(
      'https://hycon.lat/restablecer-contrasena?token=abc123'
    );
  });
});

describe('el correo de recuperacion', () => {
  const enlace = 'https://hycon.lat/restablecer-contrasena?token=abc123';

  it('dice quien lo manda y para que', () => {
    expect(asuntoRecuperacion).toContain('Hycon');
    expect(textoRecuperacion('Ana', enlace)).toContain('Ana');
  });

  it('lleva el enlace en las dos versiones', () => {
    expect(textoRecuperacion('Ana', enlace)).toContain(enlace);
    expect(htmlRecuperacion('Ana', enlace)).toContain(enlace);
  });

  it('avisa de que caduca y de que no hace falta hacer nada si no fue el', () => {
    const texto = textoRecuperacion('Ana', enlace);

    expect(texto).toContain('60 minutos');
    expect(texto).toContain('Si no fuiste tu');
  });

  // Un nombre con comillas o signos no puede romper el html del correo
  it('escapa el nombre en el html', () => {
    const html = htmlRecuperacion('<script>alerta</script>', enlace);

    expect(html).not.toContain('<script>alerta');
    expect(html).toContain('&lt;script&gt;');
  });
});

describe('la respuesta a quien pide recuperar', () => {
  // Si cambiara segun exista la cuenta, se podrian descubrir correos registrados
  it('no dice si el correo tiene cuenta', () => {
    expect(RESPUESTA_NEUTRA).toContain('Si ese correo tiene una cuenta');
  });
});
