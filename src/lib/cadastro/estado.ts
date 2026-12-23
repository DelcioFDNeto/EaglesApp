/**
 * Estado do cadastro pelo link (lado da tela): etapas, validação de cada uma,
 * o corpo enviado à API e o rascunho guardado no aparelho.
 *
 * As regras de verdade estão no servidor (`$server/cadastro/ficha`); aqui é
 * cortesia: mostrar o erro antes de a pessoa apertar "Enviar". As mensagens
 * batem com as do servidor.
 */

import { IDADE_MINIMA, MAIORIDADE, dataDeNascimentoValida, idadeEm } from '$shared/idade';
import { anoDeEntradaValido, normalizarCep } from '$shared/cadastro';
import { nomeExibicao } from '$shared/nome';
import { telefoneValido } from '$shared/telefone';
import { ALTURA_MAX_CM, ALTURA_MIN_CM, PESO_MAX_KG, PESO_MIN_KG } from '$shared/atributos';
import { alturaEmCm } from './digitacao';

export type Autoavaliacao = {
	fisico: number | null;
	biblico: number | null;
	mental: number | null;
	coordenacaoMotora: number | null;
};

/** As respostas de "Quando você entrou nos Eagles?". */
export type QuandoEntrou = 'agora' | 'outside' | 'antes';

export type Ficha = {
	nome: string;
	apelido: string;
	/** AAAA-MM-DD quando completa; antes disso, o que a pessoa digitou. */
	nascimento: string;
	email: string;
	telefone: string;
	responsavelNome: string;
	responsavelTelefone: string;
	cep: string;
	regiao: { bairro: string | null; cidade: string; uf: string } | null;
	comoConheceu: string | null;
	convidadoPor: string;
	entradaQuando: QuandoEntrou | null;
	/** Só vale com "Em outro momento". */
	entradaAno: string;
	/** Só vale com "Por uma edição do Outside". */
	entradaOutsideId: string | null;
	/** "Ainda não fui a um Outside": para quem entrou agora ou em outro momento. */
	semOutside: boolean;
	dias: string[];
	turnos: string[];
	temConducao: boolean | null;
	podeDarCarona: boolean | null;
	talentos: string[];
	/** Como a pessoa escreve: "1,75" ou "175" (`alturaEmCm`). */
	alturaCm: string;
	pesoKg: string;
	lateralidade: string | null;
	tamanhoCamiseta: string | null;
	pontosFortes: string;
	auto: Autoavaliacao;
	aceite: boolean;
	/** Foto da pessoa no perfil (a carta do Perfil usa esta). */
	fotoUrl: string | null;
	/** Foto anexada no cadastro pelo link: JPEG em data URL, até 800 px. */
	foto: string | null;
};

export const FICHA_VAZIA: Ficha = {
	nome: '',
	apelido: '',
	nascimento: '',
	email: '',
	telefone: '',
	responsavelNome: '',
	responsavelTelefone: '',
	cep: '',
	regiao: null,
	comoConheceu: null,
	convidadoPor: '',
	entradaQuando: null,
	entradaAno: '',
	entradaOutsideId: null,
	semOutside: false,
	dias: [],
	turnos: [],
	temConducao: null,
	podeDarCarona: null,
	talentos: [],
	alturaCm: '',
	pesoKg: '',
	lateralidade: null,
	tamanhoCamiseta: null,
	pontosFortes: '',
	auto: { fisico: null, biblico: null, mental: null, coordenacaoMotora: null },
	aceite: false,
	fotoUrl: null,
	foto: null
};

/** Todas as etapas, da abertura à conferência. */
export const ETAPAS = [
	'inicio',
	'voce',
	'contato',
	'regiao',
	'chegada',
	'agenda',
	'talentos',
	'foto',
	'medidas',
	'avaliacao',
	'revisar'
] as const;
export type Etapa = (typeof ETAPAS)[number];

/**
 * As três partes da ficha, na ordem. A foto abre a última: os dados do Draft já
 * aparecem numa carta com rosto.
 */
export const PARTES: ReadonlyArray<{ rotulo: string; etapas: readonly Etapa[] }> = [
	{ rotulo: 'Você', etapas: ['voce', 'contato', 'regiao'] },
	{ rotulo: 'Na equipe', etapas: ['chegada', 'agenda', 'talentos'] },
	{ rotulo: 'Sua carta', etapas: ['foto', 'medidas', 'avaliacao'] }
];

/** 16 e 17 anos: só nome, nascimento e responsável (ADR 0003), sem foto (RN-31). */
const PARTES_MENOR: typeof PARTES = [{ rotulo: 'Você', etapas: ['voce', 'contato'] }];

/** Idade a partir do campo, ou null se a data ainda não vale. */
export function idadeDa(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): number | null {
	return dataDeNascimentoValida(ficha.nascimento, hoje) ? idadeEm(ficha.nascimento, hoje) : null;
}

export function ehMenor(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): boolean {
	const idade = idadeDa(ficha, hoje);
	return idade !== null && idade < MAIORIDADE;
}

const partesDe = (ficha: Pick<Ficha, 'nascimento'>, hoje: Date) =>
	ehMenor(ficha, hoje) ? PARTES_MENOR : PARTES;

/** As etapas de quem está preenchendo, da abertura à conferência. */
export function etapasPara(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): Etapa[] {
	return ['inicio', ...partesDe(ficha, hoje).flatMap((p) => p.etapas), 'revisar'];
}

export type Trilha = {
	/** Quanto de cada parte já foi, de 0 a 1. */
	partes: Array<{ rotulo: string; fracao: number }>;
	/** Etapas vencidas, e quantas são. */
	feitas: number;
	total: number;
	/** Partes terminadas: a luz do cenário abre um nível a cada uma. */
	prontas: number;
	/** "Você · 2 de 3". */
	texto: string;
};

/** Onde a pessoa está. A etapa aberta ainda não conta como feita. */
export function trilhaDe(
	etapa: Etapa,
	ficha: Pick<Ficha, 'nascimento'>,
	hoje: Date = new Date()
): Trilha {
	const partes = partesDe(ficha, hoje);
	const todas = partes.flatMap((p) => p.etapas);
	const feitas = etapa === 'revisar' ? todas.length : Math.max(0, todas.indexOf(etapa));

	let antes = 0;
	let texto = etapa === 'revisar' ? 'Conferir e enviar' : '';
	const medidas = partes.map((p) => {
		const naParte = Math.min(p.etapas.length, Math.max(0, feitas - antes));
		const indice = p.etapas.indexOf(etapa);
		if (indice >= 0) texto = `${p.rotulo} · ${indice + 1} de ${p.etapas.length}`;
		antes += p.etapas.length;
		return { rotulo: p.rotulo, fracao: naParte / p.etapas.length };
	});
	return {
		partes: medidas,
		feitas,
		total: todas.length,
		prontas: medidas.filter((p) => p.fracao === 1).length,
		texto
	};
}

// ---------------------------------------------------------------------------
// Como a ficha fala com a pessoa
// ---------------------------------------------------------------------------

/** Maior que isso, o apelido não cabe num título: fica o primeiro nome. */
const MAX_CHAMAR = 18;

/** O apelido ou o primeiro nome, com a primeira letra maiúscula. */
export function chamarPor(ficha: Pick<Ficha, 'nome' | 'apelido'>): string {
	const apelido = ficha.apelido.trim();
	const nome = nomeExibicao({
		fullName: ficha.nome,
		apelido: apelido.length <= MAX_CHAMAR ? apelido : null
	});
	// "FULANO" e "fulano" viram "Fulano"; "JP" continua "JP".
	const gritado = nome.length > 3 && nome === nome.toLocaleUpperCase('pt-BR');
	return (
		nome.charAt(0).toLocaleUpperCase('pt-BR') +
		(gritado ? nome.slice(1).toLowerCase() : nome.slice(1))
	);
}

/** Cada etapa é uma pergunta, e a do contato chama a pessoa pelo nome. */
export function tituloDa(etapa: Etapa, ficha: Ficha, hoje: Date = new Date()): string {
	if (etapa === 'contato') {
		if (ehMenor(ficha, hoje)) return 'Quem é o seu responsável?';
		const nome = chamarPor(ficha);
		return nome ? `${nome}, qual é o seu celular?` : 'Qual é o seu celular?';
	}
	const titulos: Record<Exclude<Etapa, 'contato'>, string> = {
		inicio: 'Sua ficha nos Eagles',
		voce: 'Quem é você?',
		regiao: 'Onde você mora?',
		chegada: 'Como você chegou?',
		agenda: 'Quando você pode participar?',
		talentos: 'Como você gosta de servir?',
		foto: 'Sua foto',
		medidas: 'Suas medidas',
		avaliacao: 'Como você se avalia?',
		revisar: 'Confira e envie'
	};
	return titulos[etapa];
}

// ---------------------------------------------------------------------------
// O que é opcional
// ---------------------------------------------------------------------------

/** Quem veio pelas redes não foi convidado por ninguém; os outros podem ter sido. */
export function perguntaQuemConvidou(ficha: Pick<Ficha, 'comoConheceu' | 'convidadoPor'>): boolean {
	if (ficha.comoConheceu === 'redes') return false;
	return ficha.comoConheceu !== null || ficha.convidadoPor.trim() !== '';
}

/** Nada respondido na etapa? Só as opcionais podem ficar assim. */
export function etapaVazia(etapa: Etapa, ficha: Ficha): boolean {
	switch (etapa) {
		case 'chegada':
			return !ficha.comoConheceu && !ficha.convidadoPor.trim() && !ficha.entradaQuando;
		case 'agenda':
			return !ficha.dias.length && !ficha.turnos.length && ficha.temConducao === null;
		case 'talentos':
			return !ficha.talentos.length;
		case 'medidas':
			return !(ficha.alturaCm || ficha.pesoKg || ficha.lateralidade || ficha.tamanhoCamiseta);
		case 'avaliacao':
			return !ficha.pontosFortes.trim() && Object.values(ficha.auto).every((n) => n === null);
		default:
			return false;
	}
}

/** Mostra "Pular" em vez de "Continuar": a etapa é opcional e está em branco. */
export function podePular(etapa: Etapa, ficha: Ficha): boolean {
	return etapaVazia(etapa, ficha);
}

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

export type Erros = Partial<Record<string, string>>;

const numero = (v: string) => Number(v.replace(',', '.'));

/** O que há de errado com a data, ou null. Diz o que falta, não só que está errada. */
function erroDaData(valor: string, hoje: Date): string | null {
	if (!valor.trim()) return 'Informe sua data de nascimento.';
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
	if (!m) return 'Escreva dia, mês e ano com 4 números, como 10/05/2002.';
	if (!dataDeNascimentoValida(valor, hoje)) {
		const [ano, mes, dia] = m.slice(1).map(Number) as [number, number, number];
		if (ano < 1900) return 'Confira o ano.';
		const existe = new Date(ano, mes - 1, dia).getMonth() === mes - 1 && mes >= 1 && dia >= 1;
		return existe
			? 'Essa data ainda não chegou. Confira o ano.'
			: 'Esse dia não existe. Confira o dia e o mês.';
	}
	if (idadeEm(valor, hoje) < IDADE_MINIMA) {
		return `A idade mínima para participar dos Eagles é ${IDADE_MINIMA} anos.`;
	}
	return null;
}

/** Erros da etapa; vazio = pode seguir. */
export function validarEtapa(etapa: Etapa, ficha: Ficha, hoje: Date = new Date()): Erros {
	const e: Erros = {};
	if (etapa === 'voce') {
		if (ficha.nome.trim().split(/\s+/).filter(Boolean).length < 2) {
			e.nome = 'Escreva seu nome e sobrenome.';
		}
		if (ficha.apelido.trim().length > 80) {
			e.apelido = 'Use no máximo 80 caracteres.';
		}
		const data = erroDaData(ficha.nascimento, hoje);
		if (data) e.nascimento = data;
	}
	if (etapa === 'contato') {
		if (ehMenor(ficha, hoje)) {
			if (ficha.responsavelNome.trim().length < 3) {
				e.responsavelNome = 'Escreva o nome do responsável.';
			}
			if (!telefoneValido(ficha.responsavelTelefone)) {
				e.responsavelTelefone = 'Informe o telefone do responsável com DDD.';
			}
		} else {
			if (!telefoneValido(ficha.telefone)) {
				e.telefone = 'Informe seu celular com DDD, ex.: (91) 99999-0001.';
			}
			if (ficha.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ficha.email.trim())) {
				e.email = 'Informe um e-mail válido, ou deixe em branco.';
			}
		}
	}
	if (etapa === 'regiao' && !normalizarCep(ficha.cep)) {
		e.cep = 'Informe um CEP com 8 números.';
	}
	if (etapa === 'chegada') {
		if (ficha.entradaQuando === 'outside' && !ficha.entradaOutsideId) {
			e.entradaOutsideId = 'Escolha a edição do Outside.';
		}
		if (
			ficha.entradaQuando === 'antes' &&
			!(ficha.entradaAno && anoDeEntradaValido(Number(ficha.entradaAno), hoje))
		) {
			e.entradaAno = 'Escolha o ano. Se não lembrar, vale o mais próximo.';
		}
	}
	if (etapa === 'foto' && !ficha.foto) {
		e.foto = 'Envie uma foto sua para continuar.';
	}
	if (etapa === 'medidas') {
		const altura = alturaEmCm(ficha.alturaCm);
		if (
			altura !== null &&
			!(Number.isInteger(altura) && altura >= ALTURA_MIN_CM && altura <= ALTURA_MAX_CM)
		) {
			e.alturaCm = 'Escreva em metros, como 1,75.';
		}
		const peso = ficha.pesoKg ? numero(ficha.pesoKg) : null;
		if (peso !== null && !(peso >= PESO_MIN_KG && peso <= PESO_MAX_KG)) {
			e.pesoKg = 'Escreva em quilos, como 72,5.';
		}
	}
	if (etapa === 'revisar' && !ehMenor(ficha, hoje) && !ficha.aceite) {
		e.aceite = 'Para enviar, marque que está ciente e autoriza.';
	}
	return e;
}

/** O que a pessoa mexe para corrigir cada erro. */
const valorDoCampo = (campo: string, f: Ficha): unknown => {
	if (campo === 'entradaAno') return [f.entradaQuando, f.entradaAno];
	if (campo === 'entradaOutsideId') return [f.entradaQuando, f.entradaOutsideId];
	return f[campo as keyof Ficha];
};

/**
 * Os erros que ainda valem depois de a pessoa mexer na ficha. Só tira, nunca
 * põe: quem está digitando não é interrompido por um erro novo. No campo em que
 * ela mexeu, a mensagem passa a ser a do que falta agora.
 *
 * O que veio de fora (servidor, CEP que não existe) fica até ela mexer naquele
 * campo. Sem mudança, devolve o mesmo objeto.
 */
export function errosQueRestam(
	erros: Erros,
	antes: Ficha,
	agora: Ficha,
	etapa: Etapa,
	hoje: Date = new Date()
): Erros {
	const mexidos = Object.keys(erros).filter(
		(c) => JSON.stringify(valorDoCampo(c, antes)) !== JSON.stringify(valorDoCampo(c, agora))
	);
	if (mexidos.length === 0) return erros;
	const atuais = validarEtapa(etapa, agora, hoje);
	const restam = { ...erros };
	for (const c of mexidos) {
		if (atuais[c]) restam[c] = atuais[c];
		else delete restam[c];
	}
	return restam;
}

/** A primeira etapa que ainda impede o envio, ou null. */
export function primeiraPendente(ficha: Ficha, hoje: Date = new Date()): Etapa | null {
	return (
		etapasPara(ficha, hoje).find(
			(e) => e !== 'revisar' && Object.keys(validarEtapa(e, ficha, hoje)).length > 0
		) ?? null
	);
}

/** A etapa em que um campo apontado pelo servidor está. */
export function etapaDoCampo(campo: string | null | undefined): Etapa | null {
	if (!campo) return null;
	const mapa: Record<string, Etapa> = {
		nome: 'voce',
		apelido: 'voce',
		nascimento: 'voce',
		telefone: 'contato',
		email: 'contato',
		responsavel: 'contato',
		cep: 'regiao',
		comoConheceu: 'chegada',
		convidadoPor: 'chegada',
		entradaAno: 'chegada',
		entradaOutsideId: 'chegada',
		aindaSemOutside: 'chegada',
		dias: 'agenda',
		turnos: 'agenda',
		temConducao: 'agenda',
		podeDarCarona: 'agenda',
		talentos: 'talentos',
		foto: 'foto',
		draft: 'medidas',
		aceite: 'revisar'
	};
	return mapa[campo] ?? null;
}

/** Os campos que mostram o próprio erro embaixo. */
const CAMPOS_COM_ERRO = [
	'nome',
	'apelido',
	'nascimento',
	'telefone',
	'email',
	'cep',
	'entradaAno',
	'entradaOutsideId',
	'foto',
	'aceite'
];

/**
 * Onde a mensagem do servidor aparece: embaixo do campo, ou em `envio`, um
 * aviso no alto da etapa. Nenhum erro fica sem lugar.
 */
export function campoNaTela(campo: string): string {
	if (campo === 'responsavel') return 'responsavelNome';
	return CAMPOS_COM_ERRO.includes(campo) ? campo : 'envio';
}

/** Corpo para `POST /api/cadastro/publico/[token]`. Menor só manda o mínimo. */
export function paraEnvio(ficha: Ficha, hoje: Date = new Date()) {
	if (ehMenor(ficha, hoje)) {
		return {
			nome: ficha.nome.trim(),
			apelido: ficha.apelido.trim() || null,
			nascimento: ficha.nascimento,
			responsavel: { nome: ficha.responsavelNome.trim(), telefone: ficha.responsavelTelefone }
		};
	}
	const temAuto = Object.values(ficha.auto).some((n) => n !== null);
	const quando = ficha.entradaQuando;
	return {
		nome: ficha.nome.trim(),
		apelido: ficha.apelido.trim() || null,
		nascimento: ficha.nascimento,
		email: ficha.email.trim() || null,
		telefone: ficha.telefone,
		cep: ficha.cep,
		comoConheceu: ficha.comoConheceu,
		convidadoPor: perguntaQuemConvidou(ficha) ? ficha.convidadoPor.trim() || null : null,
		entradaAno:
			quando === 'agora'
				? hoje.getFullYear()
				: quando === 'antes' && ficha.entradaAno
					? Number(ficha.entradaAno)
					: null,
		entradaOutsideId: quando === 'outside' ? ficha.entradaOutsideId : null,
		aindaSemOutside: quando === null ? null : quando !== 'outside' && ficha.semOutside,
		dias: ficha.dias,
		turnos: ficha.turnos,
		temConducao: ficha.temConducao,
		podeDarCarona: ficha.temConducao ? ficha.podeDarCarona : null,
		talentos: ficha.talentos,
		draft: {
			alturaCm: alturaEmCm(ficha.alturaCm),
			pesoKg: ficha.pesoKg ? numero(ficha.pesoKg) : null,
			lateralidade: ficha.lateralidade,
			tamanhoCamiseta: ficha.tamanhoCamiseta,
			pontosFortes: ficha.pontosFortes.trim() || null,
			...(temAuto && { autoavaliacao: ficha.auto })
		},
		foto: ficha.foto,
		aceite: ficha.aceite
	};
}

// ---------------------------------------------------------------------------
// Rascunho no aparelho: fechar a aba no meio não perde o que foi preenchido.
// Some quando a ficha é enviada (ou se a pessoa pedir).
// ---------------------------------------------------------------------------

type Rascunho = { etapa: Etapa; ficha: Ficha; salvoEm: number };

/** Uma semana: rascunho mais velho que isso é descartado. */
const VALIDADE_RASCUNHO_MS = 7 * 24 * 60 * 60 * 1000;
const chave = (token: string) => `eagles:cadastro:${token}`;

export function salvarRascunho(token: string, etapa: Etapa, ficha: Ficha): void {
	const gravar = (f: Ficha) => {
		const r: Rascunho = { etapa, ficha: f, salvoEm: Date.now() };
		localStorage.setItem(chave(token), JSON.stringify(r));
	};
	try {
		gravar(ficha);
	} catch {
		// Sem espaço, quase sempre por causa da foto: guarda o resto. A foto
		// fica só na tela; se recarregar, a pessoa envia a foto de novo.
		try {
			if (ficha.foto) gravar({ ...ficha, foto: null });
		} catch {
			// Armazenamento cheio ou bloqueado (aba anônima): segue sem rascunho.
		}
	}
}

/** Até 23/12/2026 a pergunta era outra: a resposta guardada vira a de agora. */
function entradaDoRascunhoAntigo(f: Ficha & { entradaModo?: string | null }): Partial<Ficha> {
	if (!f.entradaModo) return {};
	return {
		entradaQuando: f.entradaModo === 'outside' ? 'outside' : 'antes',
		semOutside: f.entradaModo === 'sem_outside'
	};
}

export function lerRascunho(token: string): Rascunho | null {
	try {
		const bruto = localStorage.getItem(chave(token));
		if (!bruto) return null;
		const r = JSON.parse(bruto) as Rascunho;
		if (!r?.ficha || Date.now() - r.salvoEm > VALIDADE_RASCUNHO_MS) {
			localStorage.removeItem(chave(token));
			return null;
		}
		// Campos novos que o rascunho antigo não tinha ficam com o padrão.
		return {
			...r,
			etapa: (r.etapa as string) === 'draft' ? 'medidas' : r.etapa,
			ficha: {
				...FICHA_VAZIA,
				...entradaDoRascunhoAntigo(r.ficha),
				...r.ficha,
				auto: { ...FICHA_VAZIA.auto, ...r.ficha.auto }
			}
		};
	} catch {
		return null;
	}
}

export function apagarRascunho(token: string): void {
	try {
		localStorage.removeItem(chave(token));
	} catch {
		// nada a fazer
	}
}

// ---------------------------------------------------------------------------
// Ficha já enviada: o aparelho lembra só a data. Sem isso, quem reabre o link
// não sabe se foi, e envia de novo.
// ---------------------------------------------------------------------------

const VALIDADE_ENVIADA_MS = 30 * 24 * 60 * 60 * 1000;
const chaveEnviada = (token: string) => `eagles:cadastro-enviado:${token}`;

export function marcarEnviada(token: string, quando: Date = new Date()): void {
	try {
		localStorage.setItem(chaveEnviada(token), String(quando.getTime()));
	} catch {
		// Sem armazenamento: só não vai lembrar.
	}
}

/** Quando a ficha foi enviada deste aparelho por este link, se faz menos de 30 dias. */
export function lerEnviada(token: string, hoje: Date = new Date()): Date | null {
	try {
		const quando = Number(localStorage.getItem(chaveEnviada(token)));
		if (!quando) return null;
		if (hoje.getTime() - quando > VALIDADE_ENVIADA_MS) {
			localStorage.removeItem(chaveEnviada(token));
			return null;
		}
		return new Date(quando);
	} catch {
		return null;
	}
}
