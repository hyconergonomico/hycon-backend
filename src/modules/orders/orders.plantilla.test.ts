import { describe, expect, it } from 'vitest';
import { correoDelPedido } from './orders.plantilla';
import type { PedidoPublico } from './orders.types';

const pedido = (cambios: Partial<PedidoPublico> = {}): PedidoPublico => ({
  uuid: '0192f0aa-1111-7000-8000-000000000001',
  codigo: 'PED-A48D9C',
  estadoPago: 'pendiente',
  metodoPago: 'whatsapp',
  subtotal: 522,
  descuento: 0,
  total: 522,
  createdAt: '2026-12-11T12:00:00.000Z',
  comprobante: { tipo: 'boleta', ruc: null, razonSocial: null },
  items: [
    {
      tipo: 'producto',
      nombre: 'Soporte doble para monitores',
      cantidad: 1,
      precio: 522,
      total: 522,
      imagen: 'https://cdn.hycon.lat/soporte.webp',
    },
  ],
  ...cambios,
});

const pintar = (p = pedido()) =>
  correoDelPedido({
    pedido: p,
    nombre: 'Ana Quispe',
    correo: 'ana@empresa.com',
    sitio: 'https://hycon.lat',
    telefono: '987 704 197',
  });

describe('correo del pedido', () => {
  it('lleva el codigo, el nombre y lo comprado', () => {
    const html = pintar();

    expect(html).toContain('PED-A48D9C');
    expect(html).toContain('Ana Quispe');
    expect(html).toContain('Soporte doble para monitores');
    expect(html).toContain('S/ 522.00');
  });

  it('muestra la miniatura cuando el articulo tiene foto', () => {
    expect(pintar()).toContain('src="https://cdn.hycon.lat/soporte.webp"');
  });

  it('sin foto deja un hueco, no una imagen rota', () => {
    const sinFoto = pedido({
      items: [{ tipo: 'curso', nombre: 'Ergonomía', cantidad: 1, precio: 100, total: 100, imagen: null }],
    });

    expect(pintar(sinFoto)).not.toContain('<img src="null"');
  });

  it('escapa el nombre del articulo', () => {
    const peligroso = pedido({
      items: [
        {
          tipo: 'producto',
          nombre: 'Soporte <script>alert(1)</script> & cable',
          cantidad: 1,
          precio: 10,
          total: 10,
          imagen: null,
        },
      ],
    });

    const html = pintar(peligroso);
    // Un nombre con etiquetas no puede convertirse en etiquetas del correo
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp; cable');
  });

  it('la factura sale con su RUC y razon social', () => {
    const conFactura = pedido({
      comprobante: { tipo: 'factura', ruc: '20601234567', razonSocial: 'Minera del Sur SAC' },
    });

    const html = pintar(conFactura);
    expect(html).toContain('Minera del Sur SAC');
    expect(html).toContain('20601234567');
  });

  it('la boleta no inventa un RUC', () => {
    const html = pintar();

    expect(html).toContain('Boleta');
    expect(html).not.toContain('RUC');
  });

  it('dice que el IGV va incluido y que el envio se cobra despues de aceptarlo', () => {
    const html = pintar();

    expect(html).toContain('incluyen IGV');
    expect(html).toMatch(/no se te cobra nada hasta que lo aceptes/i);
  });

  it('el descuento solo aparece si lo hay', () => {
    expect(pintar()).not.toContain('Descuento');
    expect(pintar(pedido({ subtotal: 566, descuento: 44, total: 522 }))).toContain('Descuento');
  });

  it('los enlaces apuntan a la tienda, no al backend', () => {
    const html = pintar();

    expect(html).toContain('https://hycon.lat/politica-de-privacidad');
    expect(html).toContain('https://hycon.lat/libro-de-reclamaciones');
    expect(html).toContain('https://hycon.lat/logo-correo.png');
  });

  // No hay pagina de seguimiento: un boton "ver estado" llevaria a nada
  it('no manda a ver un estado que no existe', () => {
    const html = pintar();

    expect(html).not.toContain('/historial-de-compras');
    expect(html).not.toContain('Ver detalle y estado');
  });

  it('explica por que le llega el correo', () => {
    // Lo pide el deber de informacion: quien recibe tiene que saber por que
    expect(pintar()).toContain('ana@empresa.com');
  });
});

describe('estado del pedido en el correo', () => {
  it('cuando esta pendiente lo dice en el titular', () => {
    const html = pintar(pedido({ estadoPago: 'pendiente' }));

    expect(html).toContain('Pendiente de pago');
    expect(html).not.toContain('Pago confirmado</p>');
  });

  // El cliente que paga con tarjeta no puede recibir un correo que diga pendiente
  it('cuando ya se cobro lo confirma y dice cuanto', () => {
    const html = pintar(pedido({ estadoPago: 'pagado' }));

    expect(html).toContain('Pago confirmado');
    expect(html).toContain('Recibimos S/ 522.00');
  });

  it('ensena los pasos del pedido', () => {
    const html = pintar();

    expect(html).toContain('Estado de tu pedido');
    expect(html).toContain('Pedido registrado');
    expect(html).toContain('Preparando el envío');
  });
});

describe('envio y devolucion', () => {
  it('dice que la direccion se coordina cuando el pedido no la tiene', () => {
    const html = pintar();

    expect(html).toContain('Envío a domicilio');
    expect(html).toContain('Coordinamos contigo la dirección');
    expect(html).toContain('Ana Quispe · 987 704 197');
  });

  it('usa la direccion guardada cuando existe', () => {
    const html = correoDelPedido({
      pedido: pedido(),
      nombre: 'Ana Quispe',
      correo: 'ana@empresa.com',
      sitio: 'https://hycon.lat',
      telefono: '987 704 197',
      direccion: 'Av. Venezuela 132, Arequipa',
    });

    expect(html).toContain('Av. Venezuela 132, Arequipa');
    expect(html).not.toContain('Coordinamos contigo la dirección');
  });

  it('explica el plazo de devolucion de un producto', () => {
    const html = pintar();

    expect(html).toContain('7 días desde que lo recibes');
    expect(html).toContain('/cambios-y-devoluciones');
  });

  // Un curso no se envia: hablar de domicilio y de empaque seria absurdo
  it('en un pedido de solo cursos no habla de envio', () => {
    const soloCurso = pedido({
      items: [{ tipo: 'curso', nombre: 'Ergonomía en oficina', cantidad: 1, precio: 199, total: 199, imagen: null }],
    });
    const html = pintar(soloCurso);

    expect(html).not.toContain('Envío a domicilio');
    expect(html).toContain('Acceso inmediato');
    expect(html).toContain('no hayas abierto ninguna lección');
  });

  it('cuenta las unidades compradas en el encabezado', () => {
    const html = pintar(pedido({
      items: [
        { tipo: 'producto', nombre: 'Silla', cantidad: 2, precio: 100, total: 200, imagen: null },
        { tipo: 'producto', nombre: 'Mesa', cantidad: 1, precio: 322, total: 322, imagen: null },
      ],
    }));

    expect(html).toContain('Compraste 3 artículos');
    expect(html).toContain('Silla y 1 artículo más');
  });

  // Un nombre con comillas o < rompia el correo entero
  it('escapa el nombre del articulo', () => {
    const html = pintar(pedido({
      items: [{ tipo: 'producto', nombre: 'Soporte <b>"XL"</b> & más', cantidad: 1, precio: 10, total: 10, imagen: null }],
    }));

    expect(html).not.toContain('<b>"XL"</b>');
    expect(html).toContain('&lt;b&gt;&quot;XL&quot;&lt;/b&gt; &amp; más');
  });
});
