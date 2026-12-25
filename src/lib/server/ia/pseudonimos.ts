import { MAIORIDADE, idadeEm } from '$server/pessoas/menores';
import { outrasGrafias, semAcento, somDe } from './grafia';
import { NOMES_BIBLICOS, PALAVRAS_COMUNS } from './nomes-biblicos';

/**
 * Nome e contato de pessoa nunca vão à IA (ADR 0003): cada pessoa vira `[P1]`, `[P2]`…, cada
 * telefone, e-mail, documento, endereço ou link vira `[C1]`, `[C2]`…, e só o servidor sabe desfazer.
 *
 * - `Pseudonimos`: a conversa e os dados da equipe. O nome de menor volta como "participante P3".
 * - `NomesEscondidos`: o texto que alguém escreveu e recebe de volta (aviso, ata, convite). O nome
 *   volta do jeito que a pessoa escreveu.
 *
 * Quem são as pessoas vem de `nomes-conhecidos.ts`. O nome de quem não está em lugar nenhum do app
 * não tem como ser reconhecido.
 */

export type PessoaConhecida = {
	id: string;
	nome: string;
	nascimento: string | null;
	/** O jeito como a chamam. */
	apelido?: string | null;
	/** Escrito à mão onde cabe também "Banda de Louvor": uma palavra só do nome não conta. */
	digitado?: true;
	/** É só citada no app. Com o mesmo nome de alguém da equipe, vale quem é da equipe. */
	deFora?: true;
};

// ---------------------------------------------------------------------------
// Achar nomes e contatos no texto
// ---------------------------------------------------------------------------

const palavrasDe = (texto: string) => semAcento(texto).split(/[^\p{L}]+/u);

const VARIANTES: Record<string, string> = {
	a: 'aáàâã',
	e: 'eéèê',
	i: 'iíì',
	o: 'oóòôõ',
	u: 'uúùü',
	c: 'cç'
};

function corpoSemAcento(palavra: string): string {
	return semAcento(palavra)
		.split('')
		.map((ch) => {
			if (VARIANTES[ch]) return `[${VARIANTES[ch]}]`;
			return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		})
		.join('');
}

/**
 * Regex da palavra inteira, sem diferenciar acento nem maiúscula. Com
 * `foraDeReferencia`, não pega a palavra numa referência bíblica: antes de um
 * capítulo ("João 3:16") nem depois do número do livro ("1 Pedro").
 */
function padraoSemAcento(palavra: string, foraDeReferencia = false): RegExp {
	const antes = foraDeReferencia ? '(?<!\\p{L})(?<![1-3]\\s+)' : '(?<!\\p{L})';
	const depois = foraDeReferencia ? '(?!\\p{L})(?!\\s*\\d)' : '(?!\\p{L})';
	return new RegExp(`${antes}${corpoSemAcento(palavra)}${depois}`, 'giu');
}

/** Duas ou mais partes seguidas do mesmo nome ("Pedro Henrique", "Camila Nascimento"). */
function padraoSequencia(partes: readonly string[]): RegExp {
	const alternativas = [...partes]
		.sort((a, b) => b.length - a.length)
		.map(corpoSemAcento)
		.join('|');
	return new RegExp(
		`(?<!\\p{L})(?:${alternativas})(?:\\s+(?:(?:d[aeo]s?|del)\\s+)?(?:${alternativas}))+(?!\\p{L})`,
		'giu'
	);
}

const CONECTIVOS = new Set(['das', 'dos', 'del']);
const comMaiuscula = (palavra: string) => palavra.charAt(0).toUpperCase() + palavra.slice(1);

type Padrao = { padrao: RegExp; tamanho: number };
type Nome = {
	pessoa: PessoaConhecida;
	nome: string;
	marcador: string;
	menor: boolean;
	deFora: boolean;
	/** As palavras do nome e do apelido, como estão no cadastro. */
	escritas: string[];
	/** Se nenhuma destas palavras está no texto, o nome também não está. */
	palavras: string[];
	inteiro: Padrao[];
	sequencia: Padrao[];
	/** `comum`: nome bíblico ou palavra comum, que de adulto pode passar sozinho. */
	sozinhas: Array<Padrao & { comum: boolean }>;
};

/** "Bia/Bea" e "Bia ou Bea" são dois jeitos de chamar a mesma pessoa. */
const apelidosDe = (apelido: string | null | undefined) =>
	(apelido ?? '')
		.split(/[/,;()|"“”]|\sou\s/)
		.map((x) => x.trim())
		.filter((x) => /^\p{L}{2}/u.test(x));

function lerNome(pessoa: PessoaConhecida, marcador: string, menor: boolean): Nome {
	const { nome, digitado, deFora = false } = pessoa;
	const apelidos = apelidosDe(pessoa.apelido);
	const lido: Nome = {
		pessoa,
		nome,
		marcador,
		menor,
		deFora,
		escritas: [nome, ...apelidos].flatMap((x) => x.trim().split(/\s+/)),
		palavras: palavrasDe([nome, ...apelidos].join(' ')).filter(Boolean),
		inteiro: [],
		sequencia: [],
		sozinhas: []
	};
	const biblico = (parte: string) => NOMES_BIBLICOS.has(semAcento(parte));
	const sozinha = (parte: string, padrao: RegExp) =>
		lido.sozinhas.push({
			padrao,
			tamanho: parte.length,
			comum: !menor && (biblico(parte) || PALAVRAS_COMUNS.has(semAcento(parte)))
		});
	const ler = (forma: string, soJuntas: boolean) => {
		const escritas = forma.trim().split(/\s+/);
		// As partes que contam: 3+ letras, sem "das", "dos" e "del".
		const partes = escritas.filter((p) => p.length >= 3 && !CONECTIVOS.has(p.toLowerCase()));
		const tamanho = forma.length;
		if (escritas.length > 1) {
			lido.inteiro.push({ padrao: padraoSemAcento(forma.trim()), tamanho });
		}
		if (partes.length > 1) lido.sequencia.push({ padrao: padraoSequencia(partes), tamanho });
		if (soJuntas && escritas.length > 1) return;
		for (const parte of partes) sozinha(parte, padraoSemAcento(parte, biblico(parte)));
	};
	ler(nome, Boolean(digitado));
	for (const apelido of apelidos) {
		ler(apelido, true);
		// "Ju" e o "Zé" de "Zé do Louvor": só com a maiúscula, para "já" e "louvor" passarem.
		const escritas = apelido.split(/\s+/);
		if (escritas.length === 1 && apelido.length > 2) continue;
		const partes = escritas.length === 1 ? [comMaiuscula(apelido)] : escritas;
		for (const parte of partes.filter((x) => /^\p{Lu}\p{L}+$/u.test(x))) {
			sozinha(parte, new RegExp(`(?<!\\p{L})${parte}(?!\\p{L})`, 'gu'));
		}
	}
	return lido;
}

/** Os nomes que este texto escreve de outro jeito ("Victor Sousa"), com as palavras dele junto. */
function comOutraGrafia(texto: string, nomes: readonly Nome[]): Nome[] {
	const trocas = outrasGrafias(
		texto,
		nomes.flatMap((n) => n.escritas)
	);
	if (trocas.length === 0) return [];
	return nomes.flatMap(({ pessoa, marcador, menor, escritas }) => {
		const outras = trocas.filter(([, w]) => escritas.includes(w)).map(([escrita]) => escrita);
		if (outras.length === 0) return [];
		return lerNome({ ...pessoa, nome: [pessoa.nome, ...outras].join(' ') }, marcador, menor);
	});
}

/** Troca cada nome achado: primeiro os inteiros, depois duas partes juntas, depois uma só. */
function trocarNomes(
	texto: string,
	nomes: readonly Nome[],
	por: (nome: Nome, escrito: string) => string,
	sozinhas: 'nenhuma' | 'sem as comuns' | 'todas'
): string {
	const noTexto = new Set(palavrasDe(texto));
	const possiveis = [
		...nomes.filter((n) => n.palavras.some((w) => noTexto.has(w))),
		...comOutraGrafia(texto, nomes)
	];
	const passadas = [
		possiveis.flatMap((nome) => nome.inteiro.map((x) => ({ ...x, nome }))),
		possiveis.flatMap((nome) => nome.sequencia.map((x) => ({ ...x, nome }))),
		sozinhas === 'nenhuma'
			? []
			: possiveis.flatMap((nome) =>
					nome.sozinhas.filter((x) => sozinhas === 'todas' || !x.comum).map((x) => ({ ...x, nome }))
				)
	];
	let saida = texto;
	for (const passada of passadas) {
		passada.sort((a, b) => b.tamanho - a.tamanho || Number(a.nome.deFora) - Number(b.nome.deFora));
		for (const { padrao, nome } of passada) {
			saida = saida.replace(padrao, (escrito) => por(nome, escrito));
		}
	}
	return saida;
}

/**
 * Link, e-mail, perfil de rede, documento, chave Pix, CEP, telefone e endereço com número. Data,
 * hora, valor e versículo não entram.
 */
const CONTATO = new RegExp(
	[
		'(?:https?://|www\\.)[^\\s<>]*[^\\s<>.,;:!?)\\]\'"]',
		// Sem o "https://": "wa.me/…", "instagram.com/…".
		'(?:[\\p{L}\\d-]+\\.)+\\p{L}{2,}/[^\\s<>]*[^\\s<>.,;:!?)\\]\'"]',
		'[\\p{L}\\d._%+-]+@[\\p{L}\\d-]+(?:\\.[\\p{L}\\d-]+)+',
		'(?<![\\p{L}\\d._%+-])@[\\p{L}\\d_](?:[\\p{L}\\d._]*[\\p{L}\\d_])?',
		'(?<![\\da-f-])[\\da-f]{8}(?:-[\\da-f]{4}){3}-[\\da-f]{12}(?![\\da-f-])',
		...[
			// CNPJ, CPF e RG.
			'\\d{2}\\.?\\d{3}\\.?\\d{3}/\\d{4}-?\\d{2}',
			'\\d{3}[\\s.]?\\d{3}[\\s.]?\\d{3}[\\s-]?\\d{2}',
			'\\d{1,2}\\.\\d{3}\\.\\d{3}-[\\dx]',
			'(?:\\+?55[\\s.-]?)?\\(?\\d{2}\\)?[\\s.-]?(?:9[\\s.-]?)?\\d{4}[\\s.-]?\\d{4}(?!/)',
			'9\\d{4}[\\s-]\\d{4}',
			'(?!20)[2-5]\\d{3}-\\d{4}',
			// CEP.
			'\\d{2}\\.?\\d{3}-\\d{3}',
			// Conta, documento ou telefone escrito de outro jeito.
			'\\d{7,}'
		].map((x) => `(?<![\\d/.,-])${x}(?!\\d)`),
		'(?<!\\p{L})(?:rua|avenida|av\\.|travessa|trav\\.|tv\\.|alameda|rodovia)\\s[^,\\n]{2,60}(?:,\\s*(?:n[º°.]\\s*)?|\\sn[º°.]\\s*)\\d{1,5}(?![\\d:h/]|\\s+de\\s)'
	].join('|'),
	'giu'
);

// ---------------------------------------------------------------------------
// Códigos
// ---------------------------------------------------------------------------

/** `[P3]`, ou `P3` de quem esqueceu os colchetes. "participante P3" já é o nome visível. */
const CODIGO = /\[([PC]\d+)\]|(?<![\p{L}\d(]|participante )([PC]\d+)(?![\p{L}\d)])/gu;
/** `[P2, P1]`: o modelo juntou dois códigos. */
const CODIGOS_JUNTOS = /\[\s*[PC]\d+(?:\s*(?:,|;|\/|\be\b)\s*[PC]\d+)+\s*\]/gu;
/** O fim do texto que chega aos poucos: `[`, `[P3, `, `P` ou `P1`, que pode ser `P12`. */
const CODIGO_PELA_METADE = /(?:\[[^\]\n]{0,40}|(?<![\p{L}\d])[PC]\d*)$/u;

/** `por` recebe o código e se ele veio sem colchetes; `null` deixa como está. */
function trocarCodigos(
	texto: string,
	por: (codigo: string, solto: boolean) => string | null | undefined
): string {
	return texto
		.replace(CODIGOS_JUNTOS, (lista) =>
			lista
				.slice(1, -1)
				.trim()
				.replace(/[PC]\d+/g, '[$&]')
		)
		.replace(
			CODIGO,
			(escrito, a?: string, b?: string) => por(`[${a ?? b}]`, a === undefined) ?? escrito
		);
}

/** Os códigos de pessoa e contato presentes no texto (só o servidor os põe lá). */
export function codigosEnviados(texto: string): Set<string> {
	return new Set(texto.match(/\[[PC]\d+\]/g) ?? []);
}

/**
 * O que o modelo precisa saber dos códigos deste texto; `null` sem nenhum. Só cita os que foram:
 * com um exemplo na instrução, o modelo pequeno escreve o exemplo, e a resposta se perde.
 */
export function regraDosCodigos(texto: string): string | null {
	const codigos = [...codigosEnviados(texto)];
	if (codigos.length === 0) return null;
	return `Nomes e contatos estão em código: ${codigos.join(', ')}. Escreva o código igual, com os colchetes, e nenhum outro.`;
}

/** O que a pessoa escreveu, com a grafia do cadastro: "beltrana" → "Beltrana", "Victor" → "Vitor". */
function comGrafia({ escritas }: Nome, escrito: string): string {
	const doCadastro = new Map(escritas.map((w) => [somDe(w), w]));
	return escrito
		.split(/\s+/)
		.map((w) => doCadastro.get(somDe(w)) ?? w)
		.join(' ');
}

/** Registro das pessoas e dos contatos de uma conversa. Os nomes reais nunca saem do servidor. */
export class Pseudonimos {
	private readonly porId = new Map<string, Nome>();
	private readonly porMarcador = new Map<string, Nome>();
	private readonly contatos = new Map<string, string>();
	/** O que cada código enviado escondeu; de um nome, a forma mais completa. */
	private readonly escritos = new Map<string, string>();
	/** Alguém escreveu "P2" no texto: sem colchetes, já não dá para saber se é código. */
	private codigoAmbiguo = false;

	marcar(id: string, nome: string, nascimento: string | null): string {
		return this.registrar({ id, nome, nascimento }).marcador;
	}

	conhecer(pessoas: readonly PessoaConhecida[]): void {
		for (const p of pessoas) this.registrar(p);
	}

	private registrar(pessoa: PessoaConhecida): Nome {
		const existente = this.porId.get(pessoa.id);
		if (existente) return existente;
		const { nascimento } = pessoa;
		const menor = nascimento !== null && idadeEm(nascimento) < MAIORIDADE;
		const novo = lerNome(pessoa, `[P${this.porId.size + 1}]`, menor);
		this.porId.set(pessoa.id, novo);
		this.porMarcador.set(novo.marcador, novo);
		return novo;
	}

	/** O código de quem aparece nos dados que vão à IA. */
	codigoDe(id: string, nome: string, nascimento: string | null): string {
		const marcador = this.marcar(id, nome, nascimento);
		this.guardar(marcador, nome);
		return marcador;
	}

	/** O nome como a pessoa que pergunta o vê: de menor, "participante Pn". */
	nomeVisivel(id: string, nome: string, nascimento: string | null): string {
		const { marcador, menor } = this.registrar({ id, nome, nascimento });
		return menor ? participante(marcador) : nome;
	}

	/**
	 * Tira nomes e contatos de texto livre (mensagens do chat, títulos, atas), sem diferenciar
	 * acento nem maiúscula; com a inicial maiúscula, nem a grafia ("Victor" é o Vitor). Prefere
	 * trocar uma palavra a mais a deixar um nome passar:
	 * - o nome inteiro e duas ou mais partes seguidas dele sempre viram código;
	 * - cada parte com 3+ letras sozinha também vira, menos a referência bíblica
	 *   ("João 3:16", "1 Pedro") e, de adulto, o nome bíblico ou a palavra comum
	 *   da lista (`nomes-biblicos.ts`), para a pergunta sobre a Bíblia chegar
	 *   inteira. Nome de menor não tem essa exceção (ADR 0003), nem o texto que
	 *   fala da equipe (`semExcecao`).
	 * Um `[Pn]` escrito por alguém vira `(Pn)`: só o servidor põe códigos no
	 * texto, e só eles voltam como nome.
	 */
	limparTexto(texto: string, { semExcecao = false } = {}): string {
		const proprio = texto.replace(/\[([pc]\d+)\]/gi, (_, c: string) => `(${c.toUpperCase()})`);
		this.codigoAmbiguo ||= proprio.search(CODIGO) >= 0;
		return trocarNomes(
			this.semContatos(proprio),
			[...this.porId.values()],
			(nome, escrito) => this.guardar(nome.marcador, escrito),
			semExcecao ? 'todas' : 'sem as comuns'
		);
	}

	/** Última rede: só o nome inteiro e duas ou mais partes dele. Os códigos do servidor ficam. */
	semNomesInteiros(texto: string): string {
		return trocarNomes(
			texto,
			[...this.porId.values()],
			(nome, escrito) => this.guardar(nome.marcador, escrito),
			'nenhuma'
		);
	}

	private semContatos(texto: string): string {
		return texto.replace(CONTATO, (escrito) => {
			const marcador = this.contatos.get(escrito) ?? `[C${this.contatos.size + 1}]`;
			this.contatos.set(escrito, marcador);
			return this.guardar(marcador, escrito);
		});
	}

	private guardar(marcador: string, escrito: string): string {
		if (escrito.length > (this.escritos.get(marcador)?.length ?? 0)) {
			this.escritos.set(marcador, escrito);
		}
		return marcador;
	}

	/** Título ou endereço como foi escrito, com os nomes de menores trocados por "participante Pn". */
	semMenores(texto: string): string {
		return trocarNomes(
			texto,
			[...this.porId.values()].filter((n) => n.menor),
			(nome) => participante(nome.marcador),
			'todas'
		);
	}

	/**
	 * Troca os códigos pelo que eles escondem. O nome volta como a pessoa o disse: "Beltrana" não vira
	 * "Beltrana Rocha", que pode ser outra. Com `somente`, troca apenas esses: um código que o
	 * servidor não enviou fica como está, em vez de virar o nome de alguém.
	 */
	revelar(texto: string, somente?: ReadonlySet<string>): string {
		return trocarCodigos(texto, (codigo, solto) => {
			if (solto && (this.codigoAmbiguo || !somente)) return null;
			if (somente && !somente.has(codigo)) return null;
			const nome = this.porMarcador.get(codigo);
			const escrito = this.escritos.get(codigo);
			if (!nome) return escrito;
			if (nome.menor) return participante(codigo);
			return escrito ? comGrafia(nome, escrito) : nome.nome;
		}).replaceAll('participante participante ', 'participante ');
	}

	/**
	 * `revelar` enquanto o texto chega: recebe cada pedaço e devolve o que já dá para mostrar. O que
	 * ainda pode ser um código pela metade espera o pedaço seguinte.
	 */
	aosPoucos(somente: ReadonlySet<string>): (pedaco: string) => string {
		let chegou = '';
		let mostrado = '';
		return (pedaco) => {
			chegou = (chegou + pedaco).trimStart();
			const inteiro = this.revelar(chegou.replace(CODIGO_PELA_METADE, ''), somente);
			if (!inteiro.startsWith(mostrado)) return '';
			const novo = inteiro.slice(mostrado.length);
			mostrado = inteiro;
			return novo;
		};
	}

	/** O texto como foi escrito; `null` se traz um código que não saiu daqui. */
	comoEscrito(texto: string): string | null {
		let inventou = false;
		const saida = trocarCodigos(texto, (codigo, solto) => {
			if (solto && this.codigoAmbiguo) return null;
			const escrito = this.escritos.get(codigo);
			inventou ||= escrito === undefined && !solto;
			return escrito;
		});
		return inventou ? null : saida;
	}
}

const participante = (marcador: string) => `participante ${marcador.slice(1, -1)}`;

/** Esconde os nomes do que vai ao provedor e devolve, na resposta, o que a pessoa tinha escrito. */
export class NomesEscondidos {
	private readonly p = new Pseudonimos();

	constructor(equipe: readonly PessoaConhecida[]) {
		this.p.conhecer(equipe);
	}

	esconder(texto: string): string {
		return this.p.limparTexto(texto, { semExcecao: true });
	}

	/** `null` quando a resposta traz um código que não saiu daqui: ela não serve. */
	mostrar(texto: string): string | null {
		return this.p.comoEscrito(texto);
	}
}
