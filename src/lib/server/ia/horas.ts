/** A hora que um pedido cita: "às 19h30", "19:30", "às 7 da noite", "ao meio-dia". */
import { re, type Frase } from './frase';
import { DIAS, NUMEROS } from './periodos';

/**
 * `duvida`: a hora existe, mas não dá para saber se é de manhã ou à noite ("às 7"). Quem pediu diz;
 * o app não escolhe por ela. `deManha` é ela se for de manhã.
 */
export type Hora = { hora: string } | { duvida: string; deManha: string };

/** Quem começa à noite pode acabar na manhã seguinte: "das 22h às 5h". */
export const deNoite = (hora: string): boolean => hora >= '18:00';

const ANTES = '(?:(?:para|pra|a partir|la|ate) )?(?:as|a|das?|pelas|pras)';
const NUMERO = `\\d{1,2}|${Object.keys(NUMEROS)
	.filter((n) => NUMEROS[n]! <= 12)
	.join('|')}`;
const MINUTOS = '(?: e (meia|quinze|trinta|\\d{2})(?: minutos?)?)?';
const PARTE = '(?: (?:d[ae]|a) (manha|tarde|noite|madrugada))?(?: em ponto)?';
const GRUDADA = `(\\d{1,2})h(?:rs?|s)?(\\d{2})?(?:min)?${PARTE}`;
/** "As 3 mesas" não é hora: depois dela vem o dia, o lugar ou o fim da frase. */
const E_ACABA = `(?= (?:$|(?:n[oa]s?|em|com|d[aeo]s?|pr[oa]|para|e|ate|as|hoje|hj|amanha|dia|${DIAS.join('|')}) ))`;

/** Hora, minutos e parte do dia, nesta ordem, em todas. Com a preposição primeiro: é mais certo. */
const FORMAS = [
	`${ANTES} ${GRUDADA}`,
	`${ANTES} (${NUMERO}) (?:horas?|hrs?|hs?)${MINUTOS}${PARTE}`,
	`(?:(?:para|pra|a partir|la|ate) )?(?:as|das|pelas|pras) (${NUMERO})${MINUTOS}${PARTE}${E_ACABA}`,
	GRUDADA,
	`(?<!(?:de|por|durante|ha) )(${NUMERO}) (?:horas|hrs|h)${MINUTOS}${PARTE}(?! (?:de|por|antes|depois))`
].map(re);
const MEIO_DO_DIA = re('(?:(?:ao|a|as) )?(meio dia|meia noite)(?: e (meia))?(?: em ponto)?');

const dois = (n: number) => String(n).padStart(2, '0');
const minutosDe = (t: string | undefined) =>
	!t ? 0 : t === 'meia' || t === 'trinta' ? 30 : t === 'quinze' ? 15 : Number(t);

function resolver(h: number, min: number, parte: string | undefined): Hora | null {
	if (h > 23 || min > 59) return null;
	const deTarde = parte === 'tarde' || parte === 'noite';
	const semCerteza = parte ? h === 12 && parte === 'noite' : h >= 1 && h <= 8;
	if (semCerteza) {
		return { duvida: `${h}h${min ? dois(min) : ''}`, deManha: `${dois(h % 12)}:${dois(min)}` };
	}
	return { hora: `${dois(deTarde && h < 12 ? h + 12 : h)}:${dois(min)}` };
}

/** Tira da frase a primeira hora; `null` sem hora nenhuma. */
export function lerHora(frase: Frase): Hora | null {
	const meio = frase.tirar(MEIO_DO_DIA);
	if (meio) return { hora: `${meio[1] === 'meio dia' ? '12' : '00'}:${meio[2] ? '30' : '00'}` };
	for (const forma of FORMAS) {
		const lida = frase.tirarSe(forma, (m) =>
			resolver(NUMEROS[m[1]!] ?? Number(m[1]), minutosDe(m[2]), m[3])
		);
		if (lida) return lida;
	}
	return null;
}
