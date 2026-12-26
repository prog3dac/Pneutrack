/** Spinta statica di un attuatore a confronto con il profilo di forza, con gli stessi dati della simulazione. */
import { buildComponent, profileForce, type ComponentData, type ProfileSide } from "../model/components";
import { compileSim } from "./network";

export interface Thrust { out: number; back: number }

/**
 * Spinta netta [N] in uscita e in rientro con la camera che spinge alla pressione relativa `p` [Pa] e l'altra
 * scarica, tolti attrito, molla e peso. In moto la contropressione la riduce. `null` se il componente non si simula.
 */
export function netThrust(comp: ComponentData, p: number): Thrust | null {
  const id = comp.id || "C";
  const alone: ComponentData = { ...comp, id, load_profile: undefined, load_profile_side: undefined };
  // un'alimentazione su ogni attacco: lo schema è completo e si compila
  const ports = buildComponent(alone).ports.map((q) => q.name);
  const r = compileSim({
    components: [alone, ...ports.map((_, i) => ({ id: `${id}_P${i}`, type: "pressure_source", params: { pressure: "6 bar" } }))],
    connections: ports.map((name, i) => ({ from: `${id}_P${i}.1`, to: `${id}.${name}` })),
  });
  const c = r.ok ? r.network.cylinders.find((x) => x.id === id) : undefined;
  if (!r.ok || !c) return null;
  // le camere senza attacco sfiatano: non spingono
  const pull = comp.type === "single_acting_cylinder" && comp.single_kind === "pull";
  const cap = pull ? 0 : p * c.A1, rod = pull || ports.includes("B") ? p * c.A2 : 0;
  const k = 1 - c.frictionPressure;
  return {
    out: cap * k - c.spring - c.gravity - c.frictionCoulomb,
    back: rod * k + c.spring + c.gravity - c.frictionCoulomb,
  };
}

type Profile = [number, number][];

/**
 * Prima posizione [m] in cui il profilo ferma lo stelo, partendo dal fondello (uscita) o da tutto fuori (rientro);
 * `null` se la corsa si completa.
 */
export function stallPoint(profile: Profile, side: ProfileSide, stroke: number, thrust: Thrust, dir: "out" | "back"): number | null {
  if (side !== "both" && (side === "out") !== (dir === "out")) return thrust[dir] < 0 ? (dir === "out" ? 0 : stroke) : null;
  const sign = side === "both" && dir === "back" ? -1 : 1, limit = thrust[dir];
  const xs = [0, ...profile.map((q) => q[0]), stroke];
  const pts: Profile = xs.map((x) => [x, sign * profileForce(profile, x)]);
  // due punti alla stessa quota sono un gradino: la forza del secondo vale subito dopo
  profile.forEach((q, i) => { pts[i + 1] = [q[0], sign * q[1]]; });
  if (dir === "back") pts.reverse();
  let [x0, f0] = pts[0]!;
  if (f0 > limit) return x0;
  for (const [x1, f1] of pts.slice(1)) {
    if (f1 > limit) return x0 + ((x1 - x0) * (limit - f0)) / (f1 - f0);
    [x0, f0] = [x1, f1];
  }
  return null;
}
