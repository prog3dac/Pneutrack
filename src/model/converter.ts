/**
 * Convertitori di segnale (riquadro «convertitori» del file TRATTAMENTO ARIA): leggono una grandezza e danno un
 * segnale elettrico a scambio, analogico o digitale. Sono ideali: nessun ritardo e nessun errore di misura.
 */
import type { Component } from "./components";
import { fmtG, Quantity, type Dimension } from "./units";

/** Grandezza in ingresso, con le lettere della ISO 1219-1 e del file. */
export type ConverterInput = "P" | "F" | "T" | "G" | "S" | "W" | "L";
export type ConverterOutput = "switch" | "analog" | "digital";

export interface QuantityInfo {
  label: string;
  dimension: Dimension;
  /** unità in cui si scrive e si mostra */
  unit: string;
  /** cifre decimali del valore mostrato */
  digits: number;
  /** valori usati se il dato manca */
  threshold: string;
  hysteresis: string;
  scale_min: string;
  scale_max: string;
}
export const QUANTITIES: Record<ConverterInput, QuantityInfo> = {
  P: { label: "Pressione", dimension: "pressure", unit: "bar", digits: 2, threshold: "4 bar", hysteresis: "0.2 bar", scale_min: "0 bar", scale_max: "10 bar" },
  F: { label: "Portata", dimension: "flow", unit: "Nl/min", digits: 0, threshold: "500 Nl/min", hysteresis: "20 Nl/min", scale_min: "0 Nl/min", scale_max: "1000 Nl/min" },
  T: { label: "Temperatura", dimension: "temperature", unit: "°C", digits: 1, threshold: "60 °C", hysteresis: "2 °C", scale_min: "0 °C", scale_max: "100 °C" },
  G: { label: "Posizione", dimension: "length", unit: "mm", digits: 1, threshold: "80 mm", hysteresis: "1 mm", scale_min: "0 mm", scale_max: "100 mm" },
  S: { label: "Velocità o frequenza", dimension: "speed", unit: "mm/s", digits: 0, threshold: "200 mm/s", hysteresis: "10 mm/s", scale_min: "0 mm/s", scale_max: "500 mm/s" },
  W: { label: "Peso o forza", dimension: "force", unit: "N", digits: 0, threshold: "300 N", hysteresis: "10 N", scale_min: "0 N", scale_max: "500 N" },
  L: { label: "Livello", dimension: "dimensionless", unit: "%", digits: 0, threshold: "50 %", hysteresis: "5 %", scale_min: "0 %", scale_max: "100 %" },
};
export const isConverterInput = (v: unknown): v is ConverterInput => typeof v === "string" && Object.hasOwn(QUANTITIES, v);

/** Dati che si misurano nella grandezza in ingresso. */
export type ConverterSetting = "threshold" | "hysteresis" | "scale_min" | "scale_max";
export const CONVERTER_SETTINGS: ConverterSetting[] = ["threshold", "hysteresis", "scale_min", "scale_max"];

/** Ingressi con l'attacco dell'aria; posizione, velocità e forza si leggono da un cilindro, il livello è solo grafica. */
export const hasAirInput = (i: ConverterInput): boolean => i === "P" || i === "F" || i === "T";
export const readsCylinder = (i: ConverterInput): boolean => i === "G" || i === "S" || i === "W";

/** Segnali analogici: inizio, fondo scala e unità. */
export const ANALOG_SIGNALS: Record<string, [number, number, string]> = {
  "4-20mA": [4, 20, "mA"], "0-20mA": [0, 20, "mA"], "0-10V": [0, 10, "V"], "1-5V": [1, 5, "V"],
};

/** Soglia, isteresi o scala in unità SI (°C per la temperatura): quella scritta o quella predefinita della grandezza. */
export function converterSetting(c: Component, name: ConverterSetting): number {
  return (c.params[name] ?? Quantity.parse(QUANTITIES[c.converter_input ?? "P"][name])).si;
}

/** Stato dell'uscita a scambio con il valore `value`: `was` è lo stato di prima (serve all'isteresi). */
export function switchOutput(c: Component, value: number, was: boolean): boolean {
  const on = converterSetting(c, "threshold"), inverted = c.switch_logic === "nc";
  const above = value >= (was !== inverted ? on - converterSetting(c, "hysteresis") : on);
  return above !== inverted;
}

/** Testo di un numero in italiano. */
const it = (v: number, digits: number) => v.toLocaleString("it-IT", { maximumFractionDigits: digits, useGrouping: false }).replace(/^-/, "−");
/** Valore in ingresso con la sua unità; un valore che si arrotonda a zero non ha segno. */
export function inputText(input: ConverterInput, value: number): string {
  const q = QUANTITIES[input], v = new Quantity(value, q.dimension, q.unit).to(q.unit);
  return `${it(Math.abs(v) < 0.5 * 10 ** -q.digits ? 0 : v, q.digits)} ${q.unit}`;
}

/** Segnale di un'uscita analogica o digitale: lineare tra inizio e fondo scala, si ferma ai limiti. */
export function signalText(c: Component, value: number): string {
  const lo = converterSetting(c, "scale_min"), hi = converterSetting(c, "scale_max");
  const x = Math.min(1, Math.max(0, (value - lo) / (hi - lo)));
  if (c.converter_output === "digital") return `codice ${Math.round(x * (2 ** Number(c.resolution ?? "12") - 1))}`;
  const [a, b, unit] = ANALOG_SIGNALS[c.analog_signal ?? "4-20mA"]!;
  return `${it(a + (b - a) * x, 2)} ${unit}`;
}
/** Passo di un'uscita digitale nella grandezza in ingresso. */
export function stepText(c: Component): string {
  const q = QUANTITIES[c.converter_input ?? "P"], n = 2 ** Number(c.resolution ?? "12") - 1;
  const span = converterSetting(c, "scale_max") - converterSetting(c, "scale_min");
  return `${fmtG(new Quantity(span / n, q.dimension, q.unit).to(q.unit)).replace(".", ",")} ${q.unit}`;
}
