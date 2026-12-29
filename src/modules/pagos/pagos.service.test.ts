import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aCentimos,
  crearServicioPagos,
  CENTIMOS_MAXIMO,
  CENTIMOS_MINIMO,
  type DependenciasPagos,
  type PedidoACobrar,
} from './pagos.service';
import type { CobroCulqiInput } from './pagos.schema';

vi.mock('../../core/config/env', () => ({
  // CORREO y SITIO_URL los lee orders.service al cargarse, aunque aqui no se usen
  env: {
    CULQI: { llavePublica: 'pk_test_abc', llavePrivada: 'sk_test_abc', api: 'https://api.culqi.com/v2' },
    CORREO: { avisos: 'equipo@hycon.lat', remitente: 'Hycon <no-reply@hycon.lat>', reclamos: '' },
    SITIO_URL: 'https://hycon.lat',
  },
  culqiActivo: () => llavesPuestas,
}));

let llavesPuestas = true;

const UUID_PEDIDO = '3f1c2b4e-5a6d-4e7f-8a9b-0c1d2e3f4a5b';
const USUARIO = 7;

const pedidoBase: PedidoACobrar = {
  orderId: 42,
  total: 698,
  estadoPago: 'pendiente',
  correo: 'cliente@hycon.lat',
  nombre: 'Ana',
  apellido: 'Quispe',
  telefono: '987704197',
};

const peticion: CobroCulqiInput = {
  pedidoUuid: UUID_PEDIDO,
  tokenId: 'tkn_test_abc123',
  deviceFingerPrintId: '8019959c-fab1-49eb-bbbe-b846d308d8df',
};

const crearDeps = (sobrescribir: Partial<DependenciasPagos> = {}): DependenciasPagos => ({
  buscarPedido: vi.fn().mockResolvedValue(pedidoBase),
  marcarPagado: vi.fn().mockResolvedValue(undefined),
  cobrar: vi.fn().mockResolvedValue({ tipo: 'cobrado', cargoId: 'chr_test_1', mensaje: 'Pago aprobado' }),
  pedidoPublico: vi.fn().mockResolvedValue({ codigo: 'PED-1', total: 698 }),
  ...sobrescribir,
});

const avisoFalso = () => ({ nuevo: vi.fn(), pagado: vi.fn() });

beforeEach(() => {
  llavesPuestas = true;
});

describe('conversion a centimos', () => {
  // Multiplicar en coma flotante arrastra errores: 19.90 * 100 da 1989.99...
  it('redondea en lugar de truncar', () => {
    expect(aCentimos(19.9)).toBe(1990);
    expect(aCentimos(698)).toBe(69800);
    expect(aCentimos(14.9)).toBe(1490);
  });
});

describe('cobro con tarjeta', () => {
  it('cobra y deja el pedido pagado con el id del cargo', async () => {
    const deps = crearDeps();
    const resultado = await crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO);

    expect(resultado).toEqual({ estado: 'pagado', cargoId: 'chr_test_1', mensaje: 'Pago aprobado' });
    expect(deps.marcarPagado).toHaveBeenCalledWith(42, 'chr_test_1');
  });

  // El monto es lo unico que no puede venir del navegador
  it('cobra el total guardado del pedido, no lo que mande el cliente', async () => {
    const deps = crearDeps();
    await crearServicioPagos(deps).cobrarConTarjeta(
      { ...peticion, montoTotal: 1 } as CobroCulqiInput & { montoTotal: number },
      USUARIO
    );

    expect(deps.cobrar).toHaveBeenCalledWith(expect.objectContaining({ centimos: 69800 }));
  });

  it('manda los datos del cliente para que el motor de fraude no deniegue', async () => {
    const deps = crearDeps();
    await crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO);

    expect(deps.cobrar).toHaveBeenCalledWith(
      expect.objectContaining({
        correo: 'cliente@hycon.lat',
        nombre: 'Ana',
        apellido: 'Quispe',
        telefono: '987704197',
        deviceFingerPrintId: '8019959c-fab1-49eb-bbbe-b846d308d8df',
      })
    );
  });

  it('devuelve requiere-3ds sin tocar el pedido', async () => {
    const deps = crearDeps({ cobrar: vi.fn().mockResolvedValue({ tipo: 'requiere-3ds' }) });
    const resultado = await crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO);

    expect(resultado).toEqual({ estado: 'requiere-3ds' });
    expect(deps.marcarPagado).not.toHaveBeenCalled();
  });

  it('reenvia la autenticacion 3DS en el segundo intento', async () => {
    const deps = crearDeps();
    const autenticacion3DS = {
      eci: '05',
      xid: '0201',
      cavv: '6361',
      protocolVersion: '2.1.0',
      directoryServerTransactionId: '755f8c81',
    };
    await crearServicioPagos(deps).cobrarConTarjeta({ ...peticion, autenticacion3DS }, USUARIO);

    expect(deps.cobrar).toHaveBeenCalledWith(expect.objectContaining({ autenticacion3DS }));
  });

  it('no marca pagado un pedido que Culqi rechazo', async () => {
    const deps = crearDeps({
      cobrar: vi.fn().mockResolvedValue({ tipo: 'rechazado', mensaje: 'Tarjeta sin fondos' }),
    });

    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(
      'Tarjeta sin fondos'
    );
    expect(deps.marcarPagado).not.toHaveBeenCalled();
  });

  // Cobrar dos veces es peor que no cobrar
  it('rechaza un pedido que ya estaba pagado sin llamar a Culqi', async () => {
    const deps = crearDeps({
      buscarPedido: vi.fn().mockResolvedValue({ ...pedidoBase, estadoPago: 'pagado' }),
    });

    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(
      'ya esta pagado'
    );
    expect(deps.cobrar).not.toHaveBeenCalled();
  });

  it('no encuentra el pedido de otra persona', async () => {
    const deps = crearDeps({ buscarPedido: vi.fn().mockResolvedValue(null) });
    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(
      'Pedido no encontrado'
    );
  });

  it('pide el pedido con el usuario del token', async () => {
    const deps = crearDeps();
    await crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO);
    expect(deps.buscarPedido).toHaveBeenCalledWith(UUID_PEDIDO, USUARIO);
  });
});

describe('topes de monto que impone Culqi3DS', () => {
  const conTotal = (total: number) => crearDeps({
    buscarPedido: vi.fn().mockResolvedValue({ ...pedidoBase, total }),
  });

  it('no cobra por debajo del minimo', async () => {
    const deps = conTotal(CENTIMOS_MINIMO / 100 - 0.01);
    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(/WhatsApp/);
    expect(deps.cobrar).not.toHaveBeenCalled();
  });

  it('no cobra por encima del maximo', async () => {
    const deps = conTotal(CENTIMOS_MAXIMO / 100 + 0.01);
    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(/WhatsApp/);
    expect(deps.cobrar).not.toHaveBeenCalled();
  });

  it('cobra justo en los bordes', async () => {
    await expect(
      crearServicioPagos(conTotal(CENTIMOS_MINIMO / 100)).cobrarConTarjeta(peticion, USUARIO)
    ).resolves.toMatchObject({ estado: 'pagado' });
    await expect(
      crearServicioPagos(conTotal(CENTIMOS_MAXIMO / 100)).cobrarConTarjeta(peticion, USUARIO)
    ).resolves.toMatchObject({ estado: 'pagado' });
  });
});

describe('sin llaves configuradas', () => {
  beforeEach(() => {
    llavesPuestas = false;
  });

  it('avisa que el pago con tarjeta no esta disponible', async () => {
    const deps = crearDeps();
    await expect(crearServicioPagos(deps).cobrarConTarjeta(peticion, USUARIO)).rejects.toThrow(
      /no esta disponible/
    );
    expect(deps.buscarPedido).not.toHaveBeenCalled();
  });

  // Sin llaves el navegador no debe ni ofrecer la tarjeta
  it('no entrega la llave publica en la configuracion', () => {
    const config = crearServicioPagos(crearDeps()).configuracion();
    expect(config).toMatchObject({ habilitado: false, llavePublica: '' });
  });
});

describe('configuracion para el navegador', () => {
  it('entrega la llave publica y los topes cuando hay llaves', () => {
    expect(crearServicioPagos(crearDeps()).configuracion()).toEqual({
      habilitado: true,
      llavePublica: 'pk_test_abc',
      montoMinimo: 3,
      montoMaximo: 9999,
    });
  });
});
