/** Letture mostrate accanto ai componenti in simulazione: pressioni, portate, angoli, convertitori. */
import { type ComponentData, hasGroupGauge } from "../model/components";
import { Quantity } from "../model/units";
import { Simulator } from "../sim/simulator";
import { hasSwitchOutput } from "../model/validation";
import { signalText, inputText } from "../model/converter";

/** componenti che mostrano la pressione della porta 1 accanto al simbolo, in simulazione */
export const GAUGE_TYPES = new Set(["pressure_gauge", "air_reservoir", "pressure_sensor"]);
export const fmtBar = (bar: number) => `${bar.toFixed(bar < 10 ? 2 : 1).replace(".", ",")} bar`;
/** portata del misuratore [Nl/min]: il segno meno quando l'aria va da 2 verso 1 */
export const fmtFlow = (q: number) => {
  const a = Math.abs(q) < 0.05 ? 0 : q;
  return `${a.toFixed(Math.abs(a) < 100 ? 1 : 0).replace(".", ",").replace(/^-/, "−")} Nl/min`;
};
/** Gruppi con il manometro sul corpo: FRL e, con l'opzione, riduttore e filtro riduttore (leggono la porta 2). */
export const hasIntegratedGauge = (comp: ComponentData) => (comp.type === "frl_unit" && hasGroupGauge(comp)) ||
  ((comp.type === "pressure_regulator" || comp.type === "filter_regulator") && comp.gauge_fitted === "yes");
/** Fondo scala del manometro integrato [bar]: 10 bar, o il massimo del campo di regolazione se è più alto. */
export function gaugeScale(comp: ComponentData): number {
  try {
    const max = comp.params?.setpoint_max ? Quantity.coerce(comp.params.setpoint_max).to("bar") : 0;
    return max > 10 ? 16 : 10;
  } catch { return 10; }
}
/** Cosa legge e cosa dà un convertitore in questo istante, per l'etichetta e le misure. */
export function converterReading(s: Simulator, comp: ComponentData): string[] {
  const c = s.net.converters.find((x) => x.id === comp.id), value = s.converterInput(comp.id);
  if (!c || value === undefined) return [];
  const out = hasSwitchOutput(comp) ? (s.electricState()?.switched.has(comp.id) ? "uscita attiva" : "uscita non attiva") : signalText(c.comp, value);
  return [inputText(c.input, value), out];
}
/** Angolo raggiunto da un attuatore rotante, in gradi. */
export function rotaryAngle(comp: ComponentData, fraction: number, digits: number): string {
  let angle = 90;
  try { angle = Quantity.parse(comp.params?.angle ?? "90 deg").si * 180 / Math.PI; } catch { /* già segnalato */ }
  return `${(fraction * angle).toFixed(digits).replace(".", ",")}°`;
}
