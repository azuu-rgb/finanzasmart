import { Consejo, DatosFinancieros } from './consejos';

/**
 * Consejos calculados sin IA, a partir de los mismos datos. Se usan cuando no hay clave de Gemini
 * o cuando el modelo falla, para que la pantalla siempre tenga algo útil.
 */
export function consejosPorReglas(datos: DatosFinancieros): Consejo[] {
  const dinero = (monto: number) => new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: datos.moneda, maximumFractionDigits: 2,
  }).format(monto);
  const redondo = (monto: number) => Math.round(monto * 100) / 100;
  const consejos: Consejo[] = [];
  const mesActual = datos.meses.at(-1) ?? { mes: datos.hoy.slice(0, 7), ingresos: 0, gastos: 0 };

  // 1. La categoría con más gasto: recortar 10 %.
  const mayor = [...datos.gastoPorCategoria]
    .map((c) => ({ ...c, base: c.mesActual > 0 ? c.mesActual : c.promedioMesesAnteriores }))
    .filter((c) => c.base > 0)
    .sort((a, b) => b.base - a.base)[0];
  if (mayor) {
    const ahorro = redondo(mayor.base * 0.1);
    consejos.push({
      titulo: `Recorta 10 % en ${mayor.categoria}`,
      mensaje: `${mayor.categoria} es tu mayor gasto (${dinero(mayor.base)} ${mayor.mesActual > 0 ? 'este mes' : 'al mes'}). Si lo reduces 10 %, ahorrarías ${dinero(ahorro)} al mes.`,
      categoria: mayor.categoria,
      ahorroMensualEstimado: ahorro,
    });
  }

  // 2. Una categoría que subió 20 % o más frente al promedio de los meses anteriores.
  const subio = datos.gastoPorCategoria
    .filter((c) => c.promedioMesesAnteriores > 0 && c.mesActual >= c.promedioMesesAnteriores * 1.2 && c.categoria !== mayor?.categoria)
    .sort((a, b) => (b.mesActual - b.promedioMesesAnteriores) - (a.mesActual - a.promedioMesesAnteriores))[0];
  if (subio) {
    const diferencia = redondo(subio.mesActual - subio.promedioMesesAnteriores);
    const porcentaje = Math.round((subio.mesActual / subio.promedioMesesAnteriores - 1) * 100);
    consejos.push({
      titulo: `Tu gasto en ${subio.categoria} subió ${porcentaje} %`,
      mensaje: `Este mes llevas ${dinero(subio.mesActual)} en ${subio.categoria}, contra un promedio de ${dinero(subio.promedioMesesAnteriores)}. Volver a tu promedio te ahorraría ${dinero(diferencia)}.`,
      categoria: subio.categoria,
      ahorroMensualEstimado: diferencia,
    });
  }

  // 3. Presupuestos que llegaron a su umbral o se pasaron.
  const enRiesgo = [...datos.presupuestos]
    .filter((p) => p.porcentajeConsumo >= p.umbral)
    .sort((a, b) => b.porcentajeConsumo - a.porcentajeConsumo)[0];
  if (enRiesgo) {
    consejos.push(enRiesgo.gastado > enRiesgo.limite
      ? {
        titulo: `Te pasaste del presupuesto de ${enRiesgo.categoria}`,
        mensaje: `Llevas ${dinero(enRiesgo.gastado)} de ${dinero(enRiesgo.limite)} (${enRiesgo.porcentajeConsumo} %). Evita nuevos gastos en ${enRiesgo.categoria} lo que resta del mes.`,
        categoria: enRiesgo.categoria,
        ahorroMensualEstimado: null,
      }
      : {
        titulo: `Cuida tu presupuesto de ${enRiesgo.categoria}`,
        mensaje: `Ya usaste el ${enRiesgo.porcentajeConsumo} % y te quedan ${dinero(enRiesgo.limite - enRiesgo.gastado)} para el resto del mes.`,
        categoria: enRiesgo.categoria,
        ahorroMensualEstimado: null,
      });
  }

  // 4. Balance del mes: apartar lo que sobra para una meta, o avisar si se gasta de más.
  const balance = redondo(mesActual.ingresos - mesActual.gastos);
  const meta = datos.metas.find((m) => m.objetivo > m.aportado);
  if (balance > 0 && meta) {
    const apartar = redondo(balance / 2);
    const faltante = meta.objetivo - meta.aportado;
    const mesesParaMeta = Math.max(1, Math.ceil(faltante / apartar));
    consejos.push({
      titulo: `Aparta dinero para «${meta.nombre}»`,
      mensaje: `Este mes te sobran ${dinero(balance)}. Si apartas la mitad (${dinero(apartar)}) cada mes, completarías tu meta en ${mesesParaMeta} ${mesesParaMeta === 1 ? 'mes' : 'meses'}.`,
      categoria: null,
      ahorroMensualEstimado: apartar,
    });
  } else if (balance < 0) {
    consejos.push({
      titulo: 'Este mes gastas más de lo que ingresas',
      mensaje: `Tus gastos superan a tus ingresos por ${dinero(-balance)}. Revisa los gastos que puedas posponer para cerrar el mes en equilibrio.`,
      categoria: null,
      ahorroMensualEstimado: null,
    });
  }

  return consejos.slice(0, 4);
}
