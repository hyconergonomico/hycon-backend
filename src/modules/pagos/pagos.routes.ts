import { Router } from 'express';
import { protect } from '../../core/middlewares/auth.middleware';
import { validate } from '../../core/middlewares/validate.middleware';
import { manejar, obtenerUsuarioId } from '../../core/utils/controlador';
import { cobroCulqiSchema, type CobroCulqiInput } from './pagos.schema';
import { pagosService } from './pagos.service';

// Publica a proposito: la llave publica de Culqi acaba en el JavaScript de la
// pagina. Se sirve desde aqui para no hornearla en el build del frontend.
const configuracion = manejar(async (_req, res) => {
  res.json({ success: true, data: pagosService.configuracion() });
});

const cobrarConTarjeta = manejar(async (req, res) => {
  const resultado = await pagosService.cobrarConTarjeta(
    req.body as CobroCulqiInput,
    obtenerUsuarioId(req)
  );
  res.json({ success: true, data: resultado });
});

const router = Router();

router.get('/configuracion', configuracion);
router.post('/culqi', protect, validate(cobroCulqiSchema), cobrarConTarjeta);

export { router as pagosRoutes };
