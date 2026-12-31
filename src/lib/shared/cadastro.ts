/**
 * Cadastro pelo link: opções e regras que o formulário público e o servidor
 * compartilham. Mudar um rótulo aqui muda os dois lados.
 */

/** Por que alguém do cadastro pode ser a mesma pessoa da ficha ou do pedido de acesso. */
export const MOTIVO_SEMELHANTE = {
	telefone: 'mesmo telefone',
	email: 'mesmo e-mail',
	nome: 'mesmo nome'
} as const;

export const COMO_CONHECEU = [
	{ chave: 'amigo', rotulo: 'Um amigo ou alguém da família me convidou' },
	{ chave: 'redes', rotulo: 'Pelas redes sociais' },
	{ chave: 'igreja', rotulo: 'Na igreja' },
	{ chave: 'evento', rotulo: 'Num evento dos Eagles' },
	{ chave: 'outro', rotulo: 'De outro jeito' }
] as const;
export type ComoConheceu = (typeof COMO_CONHECEU)[number]['chave'];

export const DIAS = [
	{ chave: 'seg', rotulo: 'Seg' },
	{ chave: 'ter', rotulo: 'Ter' },
	{ chave: 'qua', rotulo: 'Qua' },
	{ chave: 'qui', rotulo: 'Qui' },
	{ chave: 'sex', rotulo: 'Sex' },
	{ chave: 'sab', rotulo: 'Sáb' },
	{ chave: 'dom', rotulo: 'Dom' }
] as const;
export type Dia = (typeof DIAS)[number]['chave'];

export const TURNOS = [
	{ chave: 'manha', rotulo: 'Manhã' },
	{ chave: 'tarde', rotulo: 'Tarde' },
	{ chave: 'noite', rotulo: 'Noite' }
] as const;
export type Turno = (typeof TURNOS)[number]['chave'];

export const TALENTOS = [
	{ chave: 'musica', rotulo: 'Música e louvor' },
	{ chave: 'cozinha', rotulo: 'Cozinha' },
	{ chave: 'recepcao', rotulo: 'Recepção e acolhimento' },
	{ chave: 'midia', rotulo: 'Fotos, vídeo e redes' },
	{ chave: 'som', rotulo: 'Som e tecnologia' },
	{ chave: 'esporte', rotulo: 'Esportes e gincanas' },
	{ chave: 'oracao', rotulo: 'Oração' },
	{ chave: 'ensino', rotulo: 'Ensino e mensagem' },
	{ chave: 'artes', rotulo: 'Teatro e artes' },
	{ chave: 'organizacao', rotulo: 'Organização e logística' }
] as const;
export type Talento = (typeof TALENTOS)[number]['chave'];

/** Rótulo de uma chave, ou a própria chave se ela sair da lista. */
export function rotuloDe(
	lista: ReadonlyArray<{ chave: string; rotulo: string }>,
	chave: string | null | undefined
): string {
	if (!chave) return '';
	return lista.find((i) => i.chave === chave)?.rotulo ?? chave;
}

/** "01310-100" ou "01310100" → "01310100"; null se não tiver 8 dígitos. */
export function normalizarCep(valor: string): string | null {
	const digitos = valor.replace(/\D/g, '');
	return digitos.length === 8 ? digitos : null;
}

/** "01310100" → "01310-100". */
export function formatarCep(cep: string): string {
	const d = cep.replace(/\D/g, '');
	return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cep;
}

/** Por que o CEP é pedido. Aparece no formulário e no texto de uso dos dados. */
export const MOTIVO_CEP =
	'Usamos o CEP só para logística: saber em que regiões as pessoas moram e escolher ' +
	'locais das programações mais perto de todo mundo. Não pedimos o endereço completo.';

// ---------------------------------------------------------------------------
// Entrada na equipe: ano ou edição do Outside (tempo de equipe)
// ---------------------------------------------------------------------------

/** Primeiro ano disponível para informar entrada nos Eagles. */
export const ANO_ENTRADA_MINIMO = 2015;

export function anoEntradaMaximo(hoje: Date = new Date()): number {
	return Math.max(ANO_ENTRADA_MINIMO, hoje.getFullYear());
}

/** Lista de anos válidos de entrada, do mais recente para o mais antigo. */
export function anosDeEntrada(hoje: Date = new Date()): number[] {
	const max = anoEntradaMaximo(hoje);
	const lista: number[] = [];
	for (let ano = max; ano >= ANO_ENTRADA_MINIMO; ano--) lista.push(ano);
	return lista;
}

export function anoDeEntradaValido(
	ano: number | null | undefined,
	hoje: Date = new Date()
): boolean {
	if (ano === null || ano === undefined) return false;
	return Number.isInteger(ano) && ano >= ANO_ENTRADA_MINIMO && ano <= anoEntradaMaximo(hoje);
}

export type EdicaoOutside = {
	id: string;
	ano: number;
	nome: string;
	posicao?: number;
	arquivada?: boolean;
	pessoas?: number;
};

export type EntradaEquipe = {
	ano: number | null;
	outsideId: string | null;
	outsideNome: string | null;
	aindaSemOutside: boolean | null;
};

export type ModoEntradaEquipe = 'outside' | 'ano' | 'sem_outside';

/**
 * Rótulo amigável de uma edição do Outside, sem repetir "Outside" nem o ano
 * quando o nome cadastrado pela liderança já os inclui.
 */
export function rotuloEdicaoOutside(edicao: Pick<EdicaoOutside, 'ano' | 'nome'>): string {
	const nome = edicao.nome.trim();
	const anoStr = String(edicao.ano);
	if (!nome) return `Outside ${anoStr}`;
	if (/^outside\b/i.test(nome)) {
		return nome.includes(anoStr) ? nome : `${nome} (${anoStr})`;
	}
	return `Outside ${anoStr} · ${nome}`;
}

/** Tempo aproximado na equipe a partir do ano de entrada ("este ano", "há 1 ano", "há 4 anos"). */
export function tempoNaEquipe(
	ano: number | null | undefined,
	hoje: Date = new Date()
): string | null {
	if (!ano || !Number.isInteger(ano)) return null;
	const diff = hoje.getFullYear() - ano;
	if (diff <= 0) return 'este ano';
	if (diff === 1) return 'há 1 ano';
	return `há ${diff} anos`;
}

/**
 * Texto pronto para exibir a entrada da pessoa na equipe em fichas, revisão,
 * perfil e listas. Devolve `null` se nada foi preenchido.
 */
export function formatarEntradaEquipe(
	entrada: Partial<EntradaEquipe> | null | undefined,
	opcoes: { comTempo?: boolean; primeiraPessoa?: boolean; hoje?: Date } = {}
): string | null {
	if (!entrada) return null;
	const ano = entrada.ano ?? null;
	const outsideNome = entrada.outsideNome?.trim() || null;
	const semOutside = entrada.aindaSemOutside === true;
	const textoSem = opcoes.primeiraPessoa
		? 'Ainda não fui a um Outside'
		: 'Ainda não foi a um Outside';
	const sufixoTempo = opcoes.comTempo && ano ? ` (${tempoNaEquipe(ano, opcoes.hoje)})` : '';

	if (outsideNome && ano) {
		return `${rotuloEdicaoOutside({ ano, nome: outsideNome })}${sufixoTempo}`;
	}
	if (semOutside) {
		if (ano) {
			const detalheSem = opcoes.primeiraPessoa
				? 'ainda não fui a um Outside'
				: 'ainda não foi a um Outside';
			return `Desde ${ano}${sufixoTempo} · ${detalheSem}`;
		}
		return textoSem;
	}
	if (ano) {
		return `Desde ${ano}${sufixoTempo}`;
	}
	return null;
}

/**
 * As edições do Outside que o seletor oferece: as ativas e a da pessoa, mesmo arquivada. A API só
 * manda as arquivadas para quem gerencia as edições; para os demais, a da pessoa vem dos dados dela.
 */
export function edicoesParaEscolher(
	edicoes: EdicaoOutside[],
	atual: EntradaEquipe | null | undefined
): EdicaoOutside[] {
	const id = atual?.outsideId;
	const lista = edicoes.filter((e) => !e.arquivada || e.id === id);
	if (!atual || !id || atual.ano === null || lista.some((e) => e.id === id)) return lista;
	const dela = { id, ano: atual.ano, nome: atual.outsideNome ?? '' };
	return [...lista, dela].sort((a, b) => b.ano - a.ano);
}

/** Deduz o modo selecionado na UI a partir dos valores persistidos. */
export function modoDeEntrada(
	entrada: Partial<Pick<EntradaEquipe, 'ano' | 'outsideId' | 'aindaSemOutside'>> | null | undefined
): ModoEntradaEquipe | null {
	if (!entrada) return null;
	if (entrada.outsideId) return 'outside';
	if (entrada.aindaSemOutside === true) return 'sem_outside';
	if (entrada.ano !== null && entrada.ano !== undefined) return 'ano';
	return null;
}

/**
 * Converte o estado do seletor de entrada para o payload da API, validando se
 * o modo escolhido teve o complemento necessário selecionado.
 */
export function montarPayloadEntrada(
	estado: { modo: ModoEntradaEquipe | ''; outsideId: string; ano: string },
	hoje: Date = new Date()
):
	| {
			ok: true;
			payload: {
				entradaAno: number | null;
				entradaOutsideId: string | null;
				aindaSemOutside: boolean | null;
			};
	  }
	| { ok: false; erro: string } {
	if (estado.modo === 'outside') {
		if (!estado.outsideId) {
			return { ok: false, erro: 'Selecione a edição do Outside ou altere a opção acima.' };
		}
		return {
			ok: true,
			payload: {
				entradaAno: null,
				entradaOutsideId: estado.outsideId,
				aindaSemOutside: false
			}
		};
	}
	if (estado.modo === 'ano') {
		const n = Number(estado.ano);
		if (!estado.ano || !anoDeEntradaValido(n, hoje)) {
			return {
				ok: false,
				erro: `Selecione um ano entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo(hoje)}.`
			};
		}
		return {
			ok: true,
			payload: {
				entradaAno: n,
				entradaOutsideId: null,
				aindaSemOutside: false
			}
		};
	}
	if (estado.modo === 'sem_outside') {
		let n: number | null = null;
		if (estado.ano) {
			n = Number(estado.ano);
			if (!anoDeEntradaValido(n, hoje)) {
				return {
					ok: false,
					erro: `Selecione um ano entre ${ANO_ENTRADA_MINIMO} e ${anoEntradaMaximo(hoje)}.`
				};
			}
		}
		return {
			ok: true,
			payload: {
				entradaAno: n,
				entradaOutsideId: null,
				aindaSemOutside: true
			}
		};
	}
	return {
		ok: true,
		payload: {
			entradaAno: null,
			entradaOutsideId: null,
			aindaSemOutside: null
		}
	};
}

type EntradaPayload = Extract<ReturnType<typeof montarPayloadEntrada>, { ok: true }>['payload'];

/** O payload depois de guardado, como a API o devolve: para a tela não esperar por ela. */
export function entradaGuardada(entrada: EntradaPayload, edicoes: EdicaoOutside[]) {
	const id = entrada.entradaOutsideId;
	const edicao = edicoes.find((e) => e.id === id);
	// Fora da lista, só a edição arquivada que a pessoa já tinha: a entrada não mudou.
	if (id && !edicao) return {};
	return {
		...entrada,
		// Quem entrou por um Outside entrou no ano dele.
		entradaAno: edicao?.ano ?? entrada.entradaAno,
		entradaOutsideNome: edicao?.nome ?? null
	};
}
