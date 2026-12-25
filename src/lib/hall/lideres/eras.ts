/** Como o mural arruma os retratos: quem lidera hoje, e quem já liderou por período. */
import {
	lideraHoje,
	maisCedo,
	maisTarde,
	mesDeAgora,
	textoDoPeriodo,
	type PeriodoLider
} from '$shared/hall/lideres';
import type { LiderApi } from '$shared/hall/tipos';

/** Quem liderou no mesmo período. O texto é o que vai no marco da linha do tempo. */
export type Era = { texto: string; lideres: LiderApi[] };

/** Quem já liderou, na ordem em que a API manda (do mais recente ao mais antigo). */
export function emEras(lideres: readonly LiderApi[]): Era[] {
	const eras: Era[] = [];
	for (const lider of lideres) {
		if (lideraHoje(lider.periodos)) continue;
		const texto = textoDoPeriodo(lider.periodos[0]!);
		const ultima = eras.at(-1);
		if (ultima?.texto === texto) ultima.lideres.push(lider);
		else eras.push({ texto, lideres: [lider] });
	}
	return eras;
}

/** Do primeiro líder até quem lidera hoje, para percorrer a história. */
export const cronologia = (lideres: readonly LiderApi[]): LiderApi[] => [
	...lideres.filter((l) => !lideraHoje(l.periodos)).reverse(),
	...lideres.filter((l) => lideraHoje(l.periodos))
];

export const primeiroAno = (lideres: readonly LiderApi[]): number =>
	Math.min(...lideres.flatMap((l) => l.periodos.map((p) => p.inicio.ano)));

/** "7 líderes desde 2012". */
export const resumoDoMural = (lideres: readonly LiderApi[]): string =>
	`${lideres.length} ${lideres.length === 1 ? 'líder' : 'líderes'} desde ${primeiroAno(lideres)}`;

/** Um período na régua que vai do primeiro ano até hoje, em fração do comprimento (0 a 1). */
export type Trecho = { inicio: number; largura: number };

export function trechosNaRegua(
	periodos: readonly PeriodoLider[],
	desde: number,
	agora: Date = new Date()
): Trecho[] {
	const hoje = maisCedo(mesDeAgora(agora));
	const zero = Math.min(hoje, maisCedo({ ano: desde, mes: null }));
	const total = hoje - zero + 1;
	return periodos.map((p) => {
		// Quem ainda vai começar aparece no fim da régua.
		const de = Math.min(hoje, maisCedo(p.inicio));
		const ate = Math.min(hoje, maisTarde(p.fim));
		return { inicio: (de - zero) / total, largura: (ate - de + 1) / total };
	});
}
