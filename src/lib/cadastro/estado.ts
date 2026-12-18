/**
 * Estado do cadastro pelo link (lado da tela): etapas, validação de cada uma,
 * o corpo enviado à API e o rascunho guardado no aparelho.
 *
 * As regras de verdade estão no servidor (`$server/cadastro/ficha`); aqui é
 * cortesia: mostrar o erro antes de a pessoa apertar "Enviar". As mensagens
 * batem com as do servidor.
 */

import { IDADE_MINIMA, MAIORIDADE, dataDeNascimentoValida, idadeEm } from '$shared/idade';
import {
	ANO_ENTRADA_MINIMO,
	anoDeEntradaValido,
	anoEntradaMaximo,
	normalizarCep,
	type ModoEntradaEquipe
} from '$shared/cadastro';
import { telefoneValido } from '$shared/telefone';
import { ALTURA_MAX_CM, ALTURA_MIN_CM, PESO_MAX_KG, PESO_MIN_KG } from '$shared/atributos';

export type Autoavaliacao = {
	fisico: number | null;
	biblico: number | null;
	mental: number | null;
	coordenacaoMotora: number | null;
};

export type Ficha = {
	nome: string;
	apelido: string;
	nascimento: string;
	email: string;
	telefone: string;
	responsavelNome: string;
	responsavelTelefone: string;
	cep: string;
	regiao: { bairro: string | null; cidade: string; uf: string } | null;
	comoConheceu: string | null;
	convidadoPor: string;
	entradaModo: ModoEntradaEquipe | null;
	entradaAno: string;
	entradaOutsideId: string | null;
	dias: string[];
	turnos: string[];
	temConducao: boolean | null;
	podeDarCarona: boolean | null;
	talentos: string[];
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
	entradaModo: null,
	entradaAno: '',
	entradaOutsideId: null,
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

export type Etapa =
	| 'inicio'
	| 'voce'
	| 'contato'
	| 'regiao'
	| 'chegada'
	| 'agenda'
	| 'talentos'
	| 'foto'
	| 'draft'
	| 'revisar';

export const TITULO_ETAPA: Record<Etapa, string> = {
	inicio: 'Boas-vindas',
	voce: 'Quem é você',
	contato: 'Contato',
	regiao: 'Onde você mora',
	chegada: 'Como você chegou',
	agenda: 'Seus horários',
	talentos: 'Como você gosta de servir',
	foto: 'Sua foto',
	draft: 'Seu cartão do Draft',
	revisar: 'Conferir e enviar'
};

/** Idade a partir do campo, ou null se a data ainda não vale. */
export function idadeDa(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): number | null {
	return dataDeNascimentoValida(ficha.nascimento, hoje) ? idadeEm(ficha.nascimento, hoje) : null;
}

export function ehMenor(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): boolean {
	const idade = idadeDa(ficha, hoje);
	return idade !== null && idade < MAIORIDADE;
}

/**
 * As etapas de quem está preenchendo. 16 e 17 anos: só nome, nascimento e
 * responsável (ADR 0003); o resto da ficha nem aparece, nem a foto (RN-31).
 * A foto vem antes do Draft: o cartão do Draft já aparece com ela.
 */
export function etapasPara(ficha: Pick<Ficha, 'nascimento'>, hoje: Date = new Date()): Etapa[] {
	if (ehMenor(ficha, hoje)) return ['inicio', 'voce', 'contato', 'revisar'];
	return [
		'inicio',
		'voce',
		'contato',
		'regiao',
		'chegada',
		'agenda',
		'talentos',
		'foto',
		'draft',
		'revisar'
	];
}

export type Erros = Partial<Record<string, string>>;

const numero = (v: string) => Number(v.replace(',', '.'));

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
		if (!dataDeNascimentoValida(ficha.nascimento, hoje)) {
			e.nascimento = 'Informe sua data de nascimento.';
		} else if (idadeEm(ficha.nascimento, hoje) < IDADE_MINIMA) {
			e.nascimento = `A idade mínima para participar dos Eagles é ${IDADE_MINIMA} anos.`;
		}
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
		if (ficha.entradaModo === 'outside' && !ficha.entradaOutsideId) {
			e.entradaOutsideId = 'Escolha a edição do Outside (ou toque na opção acima para desmarcar).';
		}
		if (ficha.entradaModo === 'ano') {
			const ano = Number(ficha.entradaAno);
			if (!ficha.entradaAno || !anoDeEntradaValido(ano, hoje)) {
				e.entradaAno = `Escolha um ano entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo(hoje)}.`;
			}
		}
		if (ficha.entradaModo === 'sem_outside' && ficha.entradaAno) {
			const ano = Number(ficha.entradaAno);
			if (!anoDeEntradaValido(ano, hoje)) {
				e.entradaAno = `Escolha um ano entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo(hoje)}.`;
			}
		}
	}
	if (etapa === 'foto' && !ficha.foto) {
		e.foto = 'Envie uma foto sua para continuar.';
	}
	if (etapa === 'draft') {
		if (ficha.alturaCm) {
			const a = numero(ficha.alturaCm);
			if (!Number.isInteger(a) || a < ALTURA_MIN_CM || a > ALTURA_MAX_CM) {
				e.alturaCm = `Altura em centímetros, entre ${ALTURA_MIN_CM} e ${ALTURA_MAX_CM}.`;
			}
		}
		if (ficha.pesoKg) {
			const p = numero(ficha.pesoKg);
			if (Number.isNaN(p) || p < PESO_MIN_KG || p > PESO_MAX_KG) {
				e.pesoKg = `Peso em kg, entre ${PESO_MIN_KG} e ${PESO_MAX_KG}.`;
			}
		}
	}
	if (etapa === 'revisar' && !ehMenor(ficha, hoje) && !ficha.aceite) {
		e.aceite = 'Para enviar, confirme que está de acordo com o uso dos dados.';
	}
	return e;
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
		entradaAno: 'chegada',
		entradaOutsideId: 'chegada',
		aindaSemOutside: 'chegada',
		foto: 'foto',
		aceite: 'revisar'
	};
	return mapa[campo] ?? null;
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
	const altura = ficha.alturaCm ? numero(ficha.alturaCm) : null;
	const peso = ficha.pesoKg ? numero(ficha.pesoKg) : null;
	const entradaOutsideId = ficha.entradaModo === 'outside' ? ficha.entradaOutsideId : null;
	const aindaSemOutside =
		ficha.entradaModo === 'sem_outside'
			? true
			: ficha.entradaModo === 'outside' || ficha.entradaModo === 'ano'
				? false
				: null;
	const entradaAno =
		ficha.entradaModo === 'ano' || ficha.entradaModo === 'sem_outside'
			? ficha.entradaAno
				? Number(ficha.entradaAno)
				: null
			: null;
	return {
		nome: ficha.nome.trim(),
		apelido: ficha.apelido.trim() || null,
		nascimento: ficha.nascimento,
		email: ficha.email.trim() || null,
		telefone: ficha.telefone,
		cep: ficha.cep,
		comoConheceu: ficha.comoConheceu,
		convidadoPor: ficha.convidadoPor.trim() || null,
		entradaAno,
		entradaOutsideId,
		aindaSemOutside,
		dias: ficha.dias,
		turnos: ficha.turnos,
		temConducao: ficha.temConducao,
		podeDarCarona: ficha.temConducao ? ficha.podeDarCarona : null,
		talentos: ficha.talentos,
		draft: {
			alturaCm: altura,
			pesoKg: peso,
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
			ficha: { ...FICHA_VAZIA, ...r.ficha, auto: { ...FICHA_VAZIA.auto, ...r.ficha.auto } }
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
