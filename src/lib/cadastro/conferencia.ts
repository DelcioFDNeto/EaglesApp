/**
 * A conferência da ficha: tudo o que a pessoa respondeu, agrupado pela etapa em
 * que se corrige. O que ficou em branco também aparece, para ninguém enviar sem
 * saber que pulou.
 */

import {
	COMO_CONHECEU,
	DIAS,
	TALENTOS,
	TURNOS,
	formatarCep,
	formatarEntradaEquipe,
	rotuloDe,
	type EdicaoOutside
} from '$shared/cadastro';
import {
	ATRIBUTOS,
	ROTULO_LATERALIDADE,
	formatarAltura,
	formatarPeso,
	type Lateralidade
} from '$shared/atributos';
import { formatarTelefone } from '$shared/telefone';
import { alturaEmCm, campoDaData } from './digitacao';
import {
	etapaVazia,
	etapasPara,
	ehMenor,
	idadeDa,
	perguntaQuemConvidou,
	type Etapa,
	type Ficha
} from './estado';

export type Secao = {
	etapa: Etapa;
	titulo: string;
	itens: Array<{ rotulo: string; valor: string }>;
	/** Etapa opcional sem nenhuma resposta. */
	emBranco: boolean;
};

const TITULOS: Partial<Record<Etapa, string>> = {
	voce: 'Você',
	contato: 'Contato',
	regiao: 'Onde você mora',
	chegada: 'Como você chegou',
	agenda: 'Seus horários',
	talentos: 'Como você gosta de servir',
	foto: 'Sua foto',
	medidas: 'Suas medidas',
	avaliacao: 'Como você se avalia'
};

type Lista = ReadonlyArray<{ chave: string; rotulo: string }>;

/** Os rótulos marcados, na ordem da lista (não na ordem dos toques). */
const marcados = (lista: Lista, chaves: string[]) =>
	lista
		.filter((o) => chaves.includes(o.chave))
		.map((o) => o.rotulo)
		.join(', ');

function entrada(ficha: Ficha, edicoes: EdicaoOutside[], hoje: Date): string | null {
	const quando = ficha.entradaQuando;
	if (!quando) return null;
	const edicao =
		quando === 'outside' ? edicoes.find((e) => e.id === ficha.entradaOutsideId) : undefined;
	if (quando === 'outside' && !edicao) return null;
	const ano = quando === 'agora' ? hoje.getFullYear() : Number(ficha.entradaAno) || null;
	return formatarEntradaEquipe(
		{
			ano: edicao?.ano ?? ano,
			outsideId: edicao?.id ?? null,
			outsideNome: edicao?.nome ?? null,
			aindaSemOutside: !edicao && ficha.semOutside
		},
		{ primeiraPessoa: true }
	);
}

function conducao(ficha: Ficha): string | null {
	if (ficha.temConducao === null) return null;
	if (!ficha.temConducao) return 'Não tenho';
	if (ficha.podeDarCarona === null) return 'Tenho';
	return ficha.podeDarCarona ? 'Tenho e posso dar carona' : 'Tenho, mas não posso dar carona';
}

export function conferencia(
	ficha: Ficha,
	edicoes: EdicaoOutside[],
	hoje: Date = new Date()
): Secao[] {
	const menor = ehMenor(ficha, hoje);
	const idade = idadeDa(ficha, hoje);
	const r = ficha.regiao;
	const peso = ficha.pesoKg ? Number(ficha.pesoKg.replace(',', '.')) : null;

	/** Rótulo e valor de cada resposta; sem valor, a linha não aparece. */
	const linhas: Partial<Record<Etapa, Array<[string, string | null | undefined]>>> = {
		voce: [
			['Nome', ficha.nome.trim()],
			['Como gosta de ser chamado', ficha.apelido.trim()],
			['Nascimento', campoDaData(ficha.nascimento) + (idade !== null ? ` (${idade} anos)` : '')]
		],
		contato: menor
			? [
					['Responsável', ficha.responsavelNome.trim()],
					['Telefone', formatarTelefone(ficha.responsavelTelefone)]
				]
			: [
					['Celular', formatarTelefone(ficha.telefone)],
					['E-mail', ficha.email.trim()]
				],
		regiao: [
			['CEP', formatarCep(ficha.cep)],
			['Lugar', r && [r.bairro, `${r.cidade}/${r.uf}`].filter(Boolean).join(', ')]
		],
		chegada: [
			['Como conheceu', rotuloDe(COMO_CONHECEU, ficha.comoConheceu)],
			['Quem convidou', perguntaQuemConvidou(ficha) ? ficha.convidadoPor.trim() : null],
			['Entrada', entrada(ficha, edicoes, hoje)]
		],
		agenda: [
			['Dias', marcados(DIAS, ficha.dias)],
			['Horários', marcados(TURNOS, ficha.turnos)],
			['Condução', conducao(ficha)]
		],
		talentos: [['Gosta de', marcados(TALENTOS, ficha.talentos)]],
		medidas: [
			['Altura', formatarAltura(alturaEmCm(ficha.alturaCm))],
			['Peso', formatarPeso(peso)],
			[
				'Lado dominante',
				ficha.lateralidade && ROTULO_LATERALIDADE[ficha.lateralidade as Lateralidade]
			],
			['Camiseta', ficha.tamanhoCamiseta]
		],
		avaliacao: [
			...ATRIBUTOS.map((a): [string, string | null] => [
				a.rotulo,
				ficha.auto[a.chave] === null ? null : String(ficha.auto[a.chave])
			]),
			['Pontos fortes', ficha.pontosFortes.trim()]
		]
	};

	return etapasPara(ficha, hoje)
		.slice(1, -1)
		.map((etapa) => ({
			etapa,
			titulo: TITULOS[etapa] ?? '',
			itens: (linhas[etapa] ?? [])
				.filter((l): l is [string, string] => Boolean(l[1]))
				.map(([rotulo, valor]) => ({ rotulo, valor })),
			emBranco: etapaVazia(etapa, ficha)
		}));
}
