/**
 * O mesmo nome escrito de outro jeito: "Victor" e "Vitor", "Luiz" e "Luís". Quem digita às vezes não
 * sabe a grafia, e quem fala com o Asa não a escolhe.
 */
import { palavrasDe } from './frase';

export const semAcento = (texto: string) =>
	texto
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();

/** A ordem importa: "ph" e "th" saem antes do "h" que não soa. */
const SONS: ReadonlyArray<readonly [RegExp, string]> = [
	[/ph/g, 'f'],
	[/th$/, 'te'],
	// "Christina". Antes de vogal, o som é outro.
	[/ch(?![aeiouy])/g, 'c'],
	// "Helena", "Thiago", "Sarah". Fica em "ch", "lh" e "nh".
	[/(?<![cln])h/g, ''],
	[/y/g, 'i'],
	[/w/g, 'v'],
	[/ck|qu(?=[ei])|c(?![ehi])/g, 'k'],
	[/kt/g, 't'],
	[/g(?=[ei])/g, 'j'],
	// Zélia não é Célia.
	[/(?<=.)z/g, 's'],
	// Serra não é "será".
	[/([^r])\1+/g, '$1'],
	[/oel/g, 'uel'],
	[/^s(?![aeiou])/, 'es'],
	[/^filip/, 'felip'],
	[/us$/, 'os'],
	// Só em nome comprido: Ben não é "bem".
	[/(?<=.{4})m$/, 'n'],
	[/(?<=.{4})i$/, 'e']
];

/** Igual para todas as grafias de um nome. */
export const somDe = (palavra: string): string =>
	SONS.reduce((som, [de, para]) => som.replace(de, para), semAcento(palavra));

/**
 * As palavras do texto que soam como uma do cadastro e são escritas de outro jeito, com a do
 * cadastro ao lado. Só as que têm inicial maiúscula: "que bela noite" não fala da Bella.
 */
export function outrasGrafias(
	texto: string,
	doCadastro: readonly string[]
): Array<[escrita: string, doCadastro: string]> {
	const iguais = new Set(doCadastro.map(semAcento));
	const escritas = new Set(texto.match(/(?<!\p{L})\p{Lu}\p{L}{2,}/gu));
	const novas = [...escritas].filter((w) => !iguais.has(semAcento(w)));
	if (novas.length === 0) return [];
	const sons = [...new Set(doCadastro)].map((w) => [w, somDe(w)] as const);
	return novas.flatMap((escrita) => {
		const som = somDe(escrita);
		return sons.filter(([, x]) => x === som).map(([w]): [string, string] => [escrita, w]);
	});
}

/** As palavras de cada nome, para comparar com as de `textos`, que podem ter outra grafia. */
export function palavrasDosNomes(
	nomes: readonly string[],
	textos: readonly string[]
): Array<Set<string>> {
	const partes = nomes.map((nome) => nome.trim().split(/\s+/));
	const trocas = outrasGrafias(textos.join('\n'), partes.flat());
	return partes.map((dele) => {
		const outras = trocas.filter(([, w]) => dele.includes(w)).map(([escrita]) => escrita);
		return new Set(palavrasDe([...dele, ...outras].join(' ')));
	});
}
