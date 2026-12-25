/**
 * Uma isca em cada coluna de texto do banco: a palavra só existe ali, e achá-la numa saída diz de
 * que coluna o dado saiu. Tabela e coluna nova entram sozinhas. O que o banco só aceita com um valor
 * de lista (situação, tipo, chave) tem o valor em `FIXAS`, ou fica com o padrão da coluna.
 */
import type { PGlite } from '@electric-sql/pglite';

/** `null`: fica vazia. */
const FIXAS: Record<string, unknown> = {
	'ai_suggestion.kind': 'redacao_aviso',
	'announcement.target_role_key': null,
	'announcement.target_status': null,
	'award_audio.slot': null,
	'award_entry_member.person_id': null,
	'cadastro_recebido.decidido_em': null,
	'conquista.chave': 'chegada',
	'consent.action': 'concedido',
	'consent.granted_by': 'responsavel',
	'consent.kind': 'dados_cadastrais',
	'contribution_rule.role_key': 'membro',
	'contribution_rule.from_month': '2026-01',
	'contribution_rule.until_month': null,
	'custom_field_def.key': 'alergia',
	'custom_field_def.field_type': 'texto',
	'custom_field_def.options': null,
	'escala.resposta': 'nao_posso',
	'event.cancelled_at': null,
	'event_audience.person_id': null,
	'event_registration.option': 'confirmado',
	'event_series.frequency': 'semanal',
	'evento_midia.tipo': 'foto',
	'fila_envio.canal': 'push',
	'file_asset.mime_type': 'image/jpeg',
	'file_asset.scope': 'perfil_foto',
	'finance_approval.decision': 'aprovado',
	'finance_approval.level': 'lider',
	'finance_category.kind': 'entrada',
	'finance_category.system_kind': null,
	'finance_contributor.start_month': '2026-01',
	'finance_contributor.end_month': null,
	'finance_transaction.kind': 'entrada',
	'finance_transaction.reference_month': null,
	'finance_transaction.reverses_transaction_id': null,
	'group_member.role_key': 'membro',
	'group_member_history.from_group_id': null,
	'journey_stage.key': 'membro',
	'lider_hall.person_id': null,
	'lider_hall_periodo.inicio_ano': 2015,
	'lider_hall_periodo.fim_ano': 2017,
	'mandato_lider.fim': '2028-12-26',
	'mandato_lider.motivo_encerramento': null,
	'notification.kind': 'sistema',
	'person_attribute.dominant_side': 'destro',
	'person_attribute.shirt_size': 'M',
	'person_profile.aviso_acompanhamento': null,
	'person_profile.emblemas_na_carta': null,
	'person_profile.role_key': 'membro',
	'rsvp_history.option': 'confirmado',
	'trophy.art_format': null
};

/** Tabelas do próprio sistema, sem dado de ninguém. */
const DO_SISTEMA = new Set([
	'permission',
	'role',
	'role_permission',
	'feature_flag',
	'person_role',
	'team'
]);

/** Colunas em que alguém escreve o nome de uma pessoa, com a frase que costuma vir em volta. */
const NOMES: Record<string, (nome: string) => string> = {
	'person.full_name': (n) => n,
	'person_profile.apelido': (n) => n.split(' ')[0]!,
	'person_profile.responsavel_nome': (n) => n,
	'person_profile.convidado_por': (n) => `foi a ${n}, da escola`,
	'person_profile.siblings': (n) => `Tenho um irmão, ${n}, de 12 anos`,
	'person_profile.family_ties': (n) => `Casado com ${n}`,
	'cadastro_pendente.nome': (n) => n,
	'cadastro_recebido.nome': (n) => n,
	'consent.guardian_name': (n) => n,
	'escala.nome_livre': (n) => n,
	'award_entry_member.typed_name': (n) => n,
	'lider_hall.nome': (n) => n
};

type Coluna = {
	tabela: string;
	coluna: string;
	tipo: string;
	vazia: boolean;
	padrao: string | null;
	gerada: boolean;
	aponta: string | null;
};
type Isca = { valor: unknown; achar: string[] };

const pascal = (nome: string) =>
	nome.replace(/(?:^|_)(\w)/g, (_, letra: string) => letra.toUpperCase());
const deTexto = (c: Coluna) => ['text', 'jsonb', 'text[]'].includes(c.tipo);
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** O que foi posto em cada coluna. */
export class Iscas {
	private readonly colunas = new Map<string, string>();

	guardar(coluna: string, valores: readonly string[]): void {
		for (const v of valores) this.colunas.set(v.toLowerCase(), coluna);
	}

	/** De que colunas veio o que está neste texto. */
	achar(texto: string): string[] {
		const t = texto.toLowerCase();
		const achadas = [...this.colunas].filter(([valor]) => t.includes(valor));
		return [...new Set(achadas.map(([, coluna]) => coluna))].sort();
	}

	/** Tudo o que foi posto numa coluna. */
	de(coluna: string): string[] {
		return [...this.colunas].filter(([, c]) => c === coluna).map(([valor]) => valor);
	}

	get total(): number {
		return new Set(this.colunas.values()).size;
	}
}

let telefones = 0;

/** A isca de uma coluna de texto na linha `n`; `null` se ela não leva nenhuma. */
function iscaDe(c: Coluna, n: number): Isca | null {
	const chave = `${c.tabela}.${c.coluna}`;
	if (!deTexto(c) || chave in FIXAS || c.gerada) return null;
	// O padrão de uma lista ("aberta", "manual") não é texto de ninguém.
	if (c.tipo === 'text' && c.padrao && /'[^']+'::text/.test(c.padrao)) return null;

	const palavra = `Isca${pascal(c.tabela)}${pascal(c.coluna)}${String.fromCharCode(65 + n)}`;
	const nome = `${palavra} Sobrenome${palavra}`;
	if (chave in NOMES) {
		const valor = NOMES[chave]!(nome);
		return { valor, achar: valor.includes(nome) ? nome.split(' ') : [palavra] };
	}
	if (chave === 'cadastro_recebido.respostas') {
		const responsavel = { nome, telefone: '91 97777-0000' };
		return { valor: JSON.stringify({ responsavel }), achar: nome.split(' ') };
	}
	if (chave === 'event.rsvp_options') {
		const opcoes = [
			{ key: 'confirmado', label: 'Vou' },
			{ key: 'talvez', label: palavra }
		];
		return { valor: JSON.stringify(opcoes), achar: [palavra] };
	}
	if (c.tipo === 'jsonb') return { valor: JSON.stringify({ isca: palavra }), achar: [palavra] };
	if (c.tipo === 'text[]') return { valor: [palavra], achar: [palavra] };

	const valor = /phone$|whatsapp$|telefone$|masked$/.test(c.coluna)
		? `91 9${8000 + (telefones += 1)}-1234`
		: /email$/.test(c.coluna)
			? `${palavra}@exemplo.test`
			: /_url$|^href$/.test(c.coluna)
				? `https://${palavra.toLowerCase()}.test/x`
				: c.coluna === 'cep'
					? `660${10 + n}-120`
					: palavra;
	return { valor, achar: [valor] };
}

export async function espalharIscas(cliente: PGlite): Promise<Iscas> {
	const iscas = new Iscas();
	const linhas = async <T>(sql: string) => (await cliente.query<T>(sql)).rows;

	const colunas = await linhas<Coluna>(`
		SELECT c.table_name AS tabela, c.column_name AS coluna,
			CASE WHEN c.data_type = 'ARRAY' THEN 'text[]' ELSE c.data_type END AS tipo,
			c.is_nullable = 'YES' AS vazia, c.column_default AS padrao,
			c.is_generated = 'ALWAYS' AS gerada,
			(SELECT f.confrelid::regclass::text FROM pg_constraint f
				JOIN pg_attribute a ON a.attrelid = f.conrelid AND a.attnum = ANY (f.conkey)
				WHERE f.contype = 'f' AND f.conrelid = format('public.%I', c.table_name)::regclass
					AND a.attname = c.column_name LIMIT 1) AS aponta
		FROM information_schema.columns c
		JOIN information_schema.tables t USING (table_schema, table_name)
		WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
		ORDER BY c.table_name, c.ordinal_position`);
	const semUpdate = await linhas<{ t: string }>(`
		SELECT DISTINCT event_object_table AS t FROM information_schema.triggers
		WHERE event_manipulation = 'UPDATE' AND trigger_name ~ 'sem_update|imutavel'`);

	const porTabela = new Map<string, Coluna[]>();
	for (const c of colunas) {
		if (DO_SISTEMA.has(c.tabela)) continue;
		porTabela.set(c.tabela, [...(porTabela.get(c.tabela) ?? []), c]);
	}
	const quantas = new Map<string, number>();
	for (const tabela of porTabela.keys()) {
		const [x] = await linhas<{ n: number }>(`SELECT count(*)::int AS n FROM "${tabela}"`);
		quantas.set(tabela, x!.n);
	}

	// Primeiro as linhas que já existem: cada coluna precisa pegar em pelo menos uma.
	const semIsca: string[] = [];
	for (const [tabela, cols] of porTabela) {
		const n = quantas.get(tabela)!;
		if (n === 0 || semUpdate.some((x) => x.t === tabela)) continue;
		for (const c of cols) {
			if (!iscaDe(c, 0)) continue;
			const recusas: string[] = [];
			for (let i = 0; i < n; i++) {
				const { valor, achar } = iscaDe(c, i)!;
				const linha = `SELECT ctid FROM "${tabela}" ORDER BY "${cols[0]!.coluna}" OFFSET ${i} LIMIT 1`;
				try {
					await cliente.query(`UPDATE "${tabela}" SET "${c.coluna}" = $1 WHERE ctid = (${linha})`, [
						valor
					]);
					iscas.guardar(`${tabela}.${c.coluna}`, achar);
				} catch (e) {
					recusas.push(mensagem(e));
				}
			}
			if (recusas.length === n) semIsca.push(`${tabela}.${c.coluna}: ${recusas[0]}`);
		}
	}
	if (semIsca.length > 0) {
		throw new Error(`Colunas sem isca (ajuste FIXAS):\n${semIsca.join('\n')}`);
	}

	/** O valor de uma coluna que não leva isca, para a linha nova existir. */
	const paraExistir = async (c: Coluna): Promise<unknown> => {
		const chave = `${c.tabela}.${c.coluna}`;
		if (chave in FIXAS) return FIXAS[chave];
		if (c.gerada) return undefined;
		if (c.aponta) {
			const alvo = c.aponta.replaceAll('"', '');
			const [linha] = await linhas<{ id: string }>(`SELECT id FROM "${alvo}" LIMIT 1`);
			if (!linha && !c.vazia) throw new Error(`falta uma linha em ${alvo}`);
			return linha?.id ?? null;
		}
		if (c.padrao !== null || c.vazia) return undefined;
		if (c.tipo === 'uuid') return crypto.randomUUID();
		if (c.tipo === 'date') return '2026-12-26';
		if (c.tipo.startsWith('timestamp')) return '2026-12-26T22:30:00Z';
		if (c.tipo === 'boolean') return true;
		return c.coluna === 'year' ? 2026 : 1;
	};

	// Depois uma linha em cada tabela vazia, na ordem em que uma depende da outra.
	let faltam = [...porTabela.keys()].filter((t) => quantas.get(t) === 0);
	while (faltam.length > 0) {
		const recusas = new Map<string, string>();
		for (const tabela of faltam) {
			try {
				const campos: Array<[string, unknown]> = [];
				const novas: Array<[string, string[]]> = [];
				for (const c of porTabela.get(tabela)!) {
					const isca = iscaDe(c, 0);
					const valor = isca ? isca.valor : await paraExistir(c);
					if (valor !== undefined) campos.push([c.coluna, valor]);
					if (isca) novas.push([`${tabela}.${c.coluna}`, isca.achar]);
				}
				const nomes = campos.map(([coluna]) => `"${coluna}"`).join(', ');
				const marcas = campos.map((_, i) => `$${i + 1}`).join(', ');
				await cliente.query(
					`INSERT INTO "${tabela}" (${nomes}) VALUES (${marcas})`,
					campos.map(([, v]) => v)
				);
				for (const [coluna, achar] of novas) iscas.guardar(coluna, achar);
			} catch (e) {
				recusas.set(tabela, mensagem(e));
			}
		}
		if (recusas.size === faltam.length) {
			const lista = [...recusas].map(([t, m]) => `${t}: ${m}`).join('\n');
			throw new Error(`Sem linha para a isca (ajuste FIXAS):\n${lista}`);
		}
		faltam = [...recusas.keys()];
	}
	return iscas;
}

/** As tabelas em que este trecho aparece, em qualquer coluna. */
export async function tabelasCom(cliente: PGlite, trecho: string): Promise<string[]> {
	const { rows } = await cliente.query<{ tabela: string }>(`
		SELECT table_name AS tabela FROM information_schema.tables
		WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`);
	const achadas: string[] = [];
	for (const { tabela } of rows) {
		const { rows: linhas } = await cliente.query(
			`SELECT 1 FROM "${tabela}" linha WHERE linha::text ILIKE $1 LIMIT 1`,
			[`%${trecho}%`]
		);
		if (linhas.length > 0) achadas.push(tabela);
	}
	return achadas;
}
