import type { PedidoPublico } from './orders.types';

/**
 * Correo del pedido en HTML. Va con tablas y estilos en linea a proposito: los
 * clientes de correo no entienden flex ni hojas aparte, y Gmail borra el <style>.
 */

const VERDE = '#3b7d7b';
const VERDE_OSCURO = '#1c3a39';
const ORO = '#d8b77d';
const ORO_CLARO = '#ead1a5';
const VERDE_CLARO = '#dae6e1';
const TEXTO = '#171717';
const SUAVE = '#737373';
const BORDE = '#e5e5e5';
const FONDO_SUAVE = '#f3f8f7';

/** Dias que tiene el cliente para cambiar o devolver un producto */
const DIAS_DEVOLUCION = 7;

const precio = (valor: number) => `S/ ${valor.toFixed(2)}`;

/** Sin esto, el nombre de un producto con < o & romperia el correo. */
const escapar = (texto: string) =>
  texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const pagado = (pedido: PedidoPublico) => pedido.estadoPago === 'pagado';

const unidades = (pedido: PedidoPublico) =>
  pedido.items.reduce((suma, linea) => suma + linea.cantidad, 0);

const hayProductos = (pedido: PedidoPublico) =>
  pedido.items.some((linea) => linea.tipo !== 'curso');

/** Lo que se compro, en una linea, como encabezado del correo */
const queCompro = (pedido: PedidoPublico) => {
  const primero = escapar(pedido.items[0]?.nombre ?? 'tu pedido');
  const resto = pedido.items.length - 1;
  const corto = primero.length > 42 ? `${primero.slice(0, 42)}...` : primero;
  return resto > 0 ? `${corto} y ${resto} artículo${resto > 1 ? 's' : ''} más` : corto;
};

/** Foto redonda del primer articulo, como la que ensena el correo en grande */
const fotoDestacada = (pedido: PedidoPublico) => {
  const imagen = pedido.items.find((linea) => linea.imagen)?.imagen;
  if (!imagen) return '';
  return `<img src="${escapar(imagen)}" width="78" height="78" alt=""
    style="display:block;width:78px;height:78px;border-radius:39px;object-fit:cover;border:3px solid #ffffff;">`;
};

const miniatura = (linea: PedidoPublico['items'][number]) =>
  linea.imagen
    ? `<img src="${escapar(linea.imagen)}" width="56" height="56" alt="" style="display:block;width:56px;height:56px;border-radius:8px;object-fit:cover;border:1px solid ${BORDE};">`
    : `<div style="width:56px;height:56px;border-radius:8px;background:${FONDO_SUAVE};border:1px solid ${BORDE};"></div>`;

const fila = (linea: PedidoPublico['items'][number]) => `
  <tr>
    <td style="padding:12px 0;border-bottom:1px solid ${BORDE};width:56px;">${miniatura(linea)}</td>
    <td style="padding:12px 0 12px 14px;border-bottom:1px solid ${BORDE};font-size:14px;color:${TEXTO};">
      ${escapar(linea.nombre)}
      <div style="font-size:12px;color:${SUAVE};padding-top:3px;">
        ${linea.tipo === 'curso' ? 'Curso en línea · acceso inmediato' : `Cantidad: ${linea.cantidad}`}
      </div>
    </td>
    <td style="padding:12px 0;border-bottom:1px solid ${BORDE};font-size:14px;color:${TEXTO};text-align:right;white-space:nowrap;">
      ${precio(linea.total)}
    </td>
  </tr>`;

const totales = (pedido: PedidoPublico) => {
  const linea = (etiqueta: string, valor: string, fuerte = false) => `
    <tr>
      <td style="padding:5px 0;font-size:${fuerte ? '15px' : '13px'};color:${fuerte ? TEXTO : SUAVE};${fuerte ? 'font-weight:700;' : ''}">${etiqueta}</td>
      <td style="padding:5px 0;font-size:${fuerte ? '18px' : '13px'};color:${fuerte ? VERDE : SUAVE};text-align:right;white-space:nowrap;${fuerte ? 'font-weight:700;' : ''}">${valor}</td>
    </tr>`;

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;">
      ${pedido.descuento > 0 ? linea('Subtotal', precio(pedido.subtotal)) : ''}
      ${pedido.descuento > 0 ? linea('Descuento', `-${precio(pedido.descuento)}`) : ''}
      ${hayProductos(pedido) ? linea('Envío', 'Se cotiza según el destino') : ''}
      ${linea('Total', precio(pedido.total), true)}
    </table>`;
};

const comprobante = (pedido: PedidoPublico) =>
  pedido.comprobante.tipo === 'factura'
    ? `Factura a ${escapar(pedido.comprobante.razonSocial ?? '')} · RUC ${escapar(pedido.comprobante.ruc ?? '')}`
    : 'Boleta';

/**
 * Donde va el pedido. Mientras no se pida la direccion en el cierre de compra
 * se dice con que datos se coordina, en vez de inventar una entrega.
 */
const bloqueEnvio = (pedido: PedidoPublico, nombre: string, telefono: string, direccion?: string) => {
  if (!hayProductos(pedido)) {
    return `
      <tr><td style="padding:14px 16px;">
        <p style="margin:0 0 4px;font-size:13px;font-weight:700;color:${TEXTO};">Acceso inmediato</p>
        <p style="margin:0;font-size:13px;color:${SUAVE};line-height:1.6;">
          ${pagado(pedido) ? 'Ya puedes abrir tu curso desde Mis cursos.' : 'En cuanto confirmemos el pago podrás abrirlo desde Mis cursos.'}
        </p>
      </td></tr>`;
  }

  return `
    <tr><td style="padding:14px 16px;">
      <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${TEXTO};">Envío a domicilio</p>
      <p style="margin:0;font-size:13px;color:${SUAVE};line-height:1.7;">
        ${direccion ? `${escapar(direccion)}<br>` : 'Coordinamos contigo la dirección y la agencia por WhatsApp.<br>'}
        ${escapar(nombre)} · ${escapar(telefono)}
      </p>
    </td></tr>`;
};

/**
 * En que punto esta el pedido. Son los pasos que de verdad sabemos: lo que
 * depende de la agencia no se promete, porque no hay seguimiento.
 */
const bloqueEstado = (pedido: PedidoPublico) => {
  const paso = (titulo: string, nota: string, hecho: boolean) => `
    <tr>
      <td width="22" valign="top" style="padding:7px 0;">
        <div style="width:11px;height:11px;border-radius:6px;background:${hecho ? VERDE : '#ffffff'};border:2px solid ${hecho ? VERDE : BORDE};"></div>
      </td>
      <td style="padding:5px 0 5px 2px;font-size:13px;color:${hecho ? TEXTO : SUAVE};">
        <strong style="font-weight:${hecho ? 700 : 400};">${titulo}</strong>
        <span style="color:${SUAVE};"> · ${nota}</span>
      </td>
    </tr>`;

  return `
    <p style="margin:24px 0 8px;font-size:13px;font-weight:700;color:${TEXTO};">Estado de tu pedido</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${FONDO_SUAVE};border:1px solid ${BORDE};border-radius:10px;">
      <tr><td style="padding:12px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${paso('Pedido registrado', 'ya lo tenemos', true)}
          ${paso('Pago confirmado', pagado(pedido) ? 'recibido' : 'lo coordinamos contigo', pagado(pedido))}
          ${paso(hayProductos(pedido) ? 'Preparando el envío' : 'Acceso al curso', pagado(pedido) ? 'en eso estamos' : 'después del pago', false)}
        </table>
      </td></tr>
    </table>`;
};

/** Lo que puede hacer si se arrepiente. Es un derecho, asi que se dice. */
const bloqueDevolucion = (pedido: PedidoPublico, sitio: string) => `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border:1px solid ${BORDE};border-radius:10px;">
    <tr><td style="padding:14px 16px;font-size:13px;color:${SUAVE};line-height:1.65;">
      <strong style="color:${TEXTO};">¿Y si no es lo que esperabas?</strong><br>
      ${
        hayProductos(pedido)
          ? `Tienes ${DIAS_DEVOLUCION} días desde que lo recibes para cambiarlo o devolverlo, sin usar y con su empaque. Si llegó defectuoso o no es el que pediste, el envío de vuelta lo pagamos nosotros.`
          : `Puedes pedir la devolución dentro de los ${DIAS_DEVOLUCION} días siguientes a la compra, mientras no hayas abierto ninguna lección.`
      }
      <br><a href="${sitio}/cambios-y-devoluciones" style="color:${VERDE};">Ver cómo se hace</a>
    </td></tr>
  </table>`;

interface Datos {
  pedido: PedidoPublico;
  nombre: string;
  correo: string;
  sitio: string;
  telefono: string;
  /** Direccion de entrega, cuando el pedido la tenga guardada */
  direccion?: string;
}

export const correoDelPedido = ({ pedido, nombre, correo, sitio, telefono, direccion }: Datos): string => {
  const estaPagado = pagado(pedido);
  const titular = estaPagado ? 'Pago confirmado' : 'Pendiente de pago';
  const bajada = estaPagado
    ? `Recibimos ${precio(pedido.total)}. Te escribimos al ${escapar(telefono)} para coordinar la entrega.`
    : `Te escribimos al ${escapar(telefono)} por WhatsApp para coordinar el pago y la entrega.`;
  const total = unidades(pedido);

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tu pedido ${escapar(pedido.codigo)}</title></head>
<body style="margin:0;padding:0;background:#eef2f1;font-family:Arial,Helvetica,sans-serif;">
  <!-- Resumen que algunos clientes ensenan junto al asunto, sin abrirlo -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${titular} · pedido ${escapar(pedido.codigo)} por ${precio(pedido.total)}.</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f1;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;">

        <tr><td style="background:${VERDE_OSCURO};padding:15px 22px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td><img src="${sitio}/logo-correo.png" width="92" alt="Hycon" style="display:block;width:92px;height:auto;"></td>
            <td style="text-align:right;font-size:12px;color:${ORO};letter-spacing:.08em;">${escapar(pedido.codigo)}</td>
          </tr></table>
        </td></tr>

        <tr><td style="background:${VERDE};padding:26px 22px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td valign="middle">
              <p style="margin:0;font-size:13px;color:${VERDE_CLARO};">
                Compraste ${total} artículo${total > 1 ? 's' : ''}
              </p>
              <p style="margin:5px 0 0;font-size:25px;font-weight:700;color:#ffffff;line-height:1.2;">${titular}</p>
              <p style="margin:7px 0 0;font-size:13px;color:${ORO_CLARO};">${escapar(queCompro(pedido))}</p>
            </td>
            <td align="right" valign="middle" width="90">${fotoDestacada(pedido)}</td>
          </tr></table>
          <p style="margin:14px 0 0;font-size:13px;color:${VERDE_CLARO};line-height:1.55;">${bajada}</p>
        </td></tr>

        <tr><td style="background:${VERDE};padding:0 14px 22px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:12px;">
            <tr><td style="padding:18px 16px 4px;">
              <p style="margin:0;font-size:17px;font-weight:700;color:${TEXTO};">Resumen de tu compra</p>
            </td></tr>
            ${bloqueEnvio(pedido, nombre, telefono, direccion)}
            <tr><td style="padding:0 16px 16px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${BORDE};">
                ${pedido.items.map(fila).join('')}
              </table>
              ${totales(pedido)}
            </td></tr>
          </table>
        </td></tr>

        <tr><td style="padding:22px 22px 24px;">
          <p style="margin:0 0 4px;font-size:15px;font-weight:700;color:${TEXTO};">Hola ${escapar(nombre)},</p>
          <p style="margin:0;font-size:13px;color:${SUAVE};line-height:1.65;">
            Guarda este correo: es la constancia de lo que pediste.
          </p>

          ${bloqueEstado(pedido)}

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;background:${FONDO_SUAVE};border:1px solid ${BORDE};border-radius:10px;">
            <tr><td style="padding:14px 16px;font-size:13px;color:${SUAVE};line-height:1.65;">
              <strong style="color:${TEXTO};">Comprobante:</strong> ${comprobante(pedido)}<br>
              <strong style="color:${TEXTO};">Precios:</strong> incluyen IGV${
                hayProductos(pedido)
                  ? `<br><strong style="color:${TEXTO};">Envío:</strong> te decimos cuánto cuesta antes de cobrarte. No se te cobra nada hasta que lo aceptes.`
                  : ''
              }
            </td></tr>
          </table>

          ${bloqueDevolucion(pedido, sitio)}
        </td></tr>

        <tr><td style="background:${VERDE_OSCURO};padding:20px 22px;text-align:center;font-size:12px;color:${VERDE_CLARO};line-height:1.7;">
          ¿Algo no cuadra? Responde a este correo o escríbenos al ${escapar(telefono)}.<br><br>
          <span style="color:#8fada8;">Te enviamos este correo porque ${escapar(correo)} tiene una cuenta en Hycon.</span><br>
          <a href="${sitio}/politica-de-privacidad" style="color:${ORO};text-decoration:none;">Privacidad</a> ·
          <a href="${sitio}/terminos-y-condiciones" style="color:${ORO};text-decoration:none;">Términos</a> ·
          <a href="${sitio}/libro-de-reclamaciones" style="color:${ORO};text-decoration:none;">Libro de Reclamaciones</a>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
};
