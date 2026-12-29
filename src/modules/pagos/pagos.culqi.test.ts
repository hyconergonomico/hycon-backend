import { describe, expect, it } from 'vitest';
import { interpretarRespuesta } from './pagos.culqi';

const cargo = { object: 'charge', id: 'chr_test_abc123', user_message: 'Su compra ha sido exitosa.' };

describe('lectura de la respuesta de Culqi', () => {
  // La documentacion de Culqi se contradice: una pagina dice que el cargo hecho
  // es 200 y otra que es 201. Por eso manda el cuerpo y no el codigo.
  it('reconoce el cargo tanto si llega con 200 como con 201', () => {
    expect(interpretarRespuesta(200, cargo)).toEqual({
      tipo: 'cobrado',
      cargoId: 'chr_test_abc123',
      mensaje: 'Su compra ha sido exitosa.',
    });
    expect(interpretarRespuesta(201, cargo)).toMatchObject({ tipo: 'cobrado' });
  });

  it('reconoce el cargo por el prefijo chr_ aunque falte el campo object', () => {
    expect(interpretarRespuesta(200, { id: 'chr_live_xyz' })).toMatchObject({ tipo: 'cobrado' });
  });

  it('pide autenticar cuando la respuesta es buena pero no trae cargo', () => {
    expect(interpretarRespuesta(200, {})).toEqual({ tipo: 'requiere-3ds' });
    expect(interpretarRespuesta(201, { object: 'action', action: 'review' })).toEqual({
      tipo: 'requiere-3ds',
    });
  });

  it('trata de 400 para arriba como rechazo y conserva el motivo', () => {
    expect(interpretarRespuesta(400, { user_message: 'Tarjeta sin fondos', code: 'insufficient_funds' })).toEqual({
      tipo: 'rechazado',
      mensaje: 'Tarjeta sin fondos',
      codigo: 'insufficient_funds',
    });
  });

  // Un 500 sin cuerpo util no puede dejar al cliente sin explicacion
  it('da un mensaje propio cuando el rechazo no trae ninguno', () => {
    const resultado = interpretarRespuesta(500, {});
    expect(resultado.tipo).toBe('rechazado');
    expect(resultado).toMatchObject({ mensaje: expect.stringContaining('WhatsApp') });
  });

  it('prefiere el mensaje al cliente sobre el del comercio', () => {
    expect(
      interpretarRespuesta(402, { user_message: 'Para el cliente', merchant_message: 'Para el comercio' })
    ).toMatchObject({ mensaje: 'Para el cliente' });
  });
});
