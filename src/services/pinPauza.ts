let doKada = 0;
/** Kamera i izbor slike su druge aplikacije: povratak iz njih ne treba da traži PIN. */
export const idemPoSliku = () => { doKada = Date.now() + 5 * 60000; };
export const vratioSeSaSlikom = () => { doKada = 0; };
export const pauzaTraje = () => Date.now() < doKada;
