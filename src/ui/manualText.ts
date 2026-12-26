/** Testo delle parti del manuale, letto al momento della build: un file a parte, che si carica solo quando serve. */
import README from "../../docs/manuale/README.md?raw";
import CALCOLI from "../../docs/manuale/calcoli.md?raw";
import COMPONENTI from "../../docs/manuale/componenti.md?raw";

export const MANUAL_TEXT: Record<string, string> = { "README.md": README, "calcoli.md": CALCOLI, "componenti.md": COMPONENTI };
