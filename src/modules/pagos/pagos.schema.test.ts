import { describe, expect, it } from 'vitest';
import { cobroCulqiSchema } from './pagos.schema';

const valido = {
  pedidoUuid: '3f1c2b4e-5a6d-4e7f-8a9b-0c1d2e3f4a5b',
  tokenId: 'tkn_test_abc123XYZ',
  deviceFingerPrintId: '8019959c-fab1-49eb-bbbe-b846d308d8df',
};

describe('cobroCulqiSchema', () => {
  it('acepta un cobro sin autenticacion, que es el primer intento', () => {
    expect(cobroCulqiSchema.safeParse(valido).success).toBe(true);
  });

  it('acepta los dos entornos de token', () => {
    expect(cobroCulqiSchema.safeParse({ ...valido, tokenId: 'tkn_live_abc1' }).success).toBe(true);
  });

  // Yape usa su propio prefijo: tambien se cobra por aqui
  it('acepta el token de otros medios de pago de Culqi', () => {
    expect(cobroCulqiSchema.safeParse({ ...valido, tokenId: 'ype_test_abc1' }).success).toBe(true);
  });

  it('rechaza lo que no tenga forma de token de Culqi', () => {
    for (const tokenId of ['abc123', '', 'tkn_otro_abc', 'tkn_test_<script>']) {
      expect(cobroCulqiSchema.safeParse({ ...valido, tokenId }).success).toBe(false);
    }
  });

  // Un token enorme no se reenvia a Culqi: se para aqui
  it('rechaza un token desmesurado', () => {
    const largo = `tkn_test_${'a'.repeat(200)}`;
    expect(cobroCulqiSchema.safeParse({ ...valido, tokenId: largo }).success).toBe(false);
  });

  it('exige que el identificador del dispositivo sea un UUID', () => {
    expect(cobroCulqiSchema.safeParse({ ...valido, deviceFingerPrintId: 'no-es-uuid' }).success).toBe(false);
  });

  it('acepta el bloque 3DS completo del segundo intento', () => {
    const resultado = cobroCulqiSchema.safeParse({
      ...valido,
      autenticacion3DS: {
        eci: '05',
        xid: '02010000755f8c81a4db4c848b8c23f6b0196cfd',
        cavv: '63617264696e616c636f6d6d6572636561757468',
        protocolVersion: '2.1.0',
        directoryServerTransactionId: '755f8c81-a4db-4c84-8b8c-23f6b0196cfd',
      },
    });
    expect(resultado.success).toBe(true);
  });

  // La version 1.x de 3DS no devuelve directoryServerTransactionId
  it('acepta el bloque 3DS sin el identificador del directorio', () => {
    const resultado = cobroCulqiSchema.safeParse({
      ...valido,
      autenticacion3DS: { eci: '05', xid: '0201', cavv: '6361', protocolVersion: '1.0.2' },
    });
    expect(resultado.success).toBe(true);
  });

  it('rechaza un bloque 3DS al que le falta el cavv', () => {
    const resultado = cobroCulqiSchema.safeParse({
      ...valido,
      autenticacion3DS: { eci: '05', xid: '0201', protocolVersion: '2.1.0' },
    });
    expect(resultado.success).toBe(false);
  });

  it('rechaza un pedido que no es un uuid', () => {
    expect(cobroCulqiSchema.safeParse({ ...valido, pedidoUuid: '42' }).success).toBe(false);
  });
});
