import { eq } from 'drizzle-orm';
import type { Database } from '$server/db';
import { emblema } from '$server/db/schema';
import { comoSeGanha, type Cor, type Forma, type Regra, type Simbolo } from '$shared/emblemas';

type Inicial = {
	nome: string;
	descricao: string;
	simbolo: Simbolo;
	forma: Forma;
	cor: Cor;
	regra: Regra | null;
	meta: number | null;
	ordem: number;
};

type Desenho = readonly [Simbolo, Forma, Cor];
const doApp = (nome: string, [simbolo, forma, cor]: Desenho, regra: Regra, meta?: number) => ({
	nome,
	descricao: comoSeGanha(regra, meta),
	simbolo,
	forma,
	cor,
	regra,
	meta: meta ?? null
});
const daLideranca = (nome: string, [simbolo, forma, cor]: Desenho, descricao: string) => ({
	nome,
	descricao,
	simbolo,
	forma,
	cor,
	regra: null,
	meta: null
});

/**
 * Os emblemas com que a equipe começa, na ordem em que aparecem. A mesma lista está na migração 0054
 * (equipes que já existiam). A liderança muda, para de entregar, apaga e cria outros.
 */
export const EMBLEMAS_INICIAIS: readonly Inicial[] = [
	doApp('Cara conhecida', ['retrato', 'redondo', 'turquesa'], 'foto'),
	doApp('Palavra dada', ['joinha', 'escudo', 'verde'], 'respostas', 1),
	doApp('Sempre à mão', ['celular', 'hexagono', 'roxo'], 'instalou'),
	doApp('Na escuta', ['sino', 'selo', 'laranja'], 'alertas'),
	doApp('Boas-vindas ao ninho', ['porta', 'flamula', 'vermelho'], 'chegada'),
	doApp('Voo de reconhecimento', ['bussola', 'losango', 'azul'], 'tour'),
	doApp('Primeiro voo', ['aguia', 'redondo', 'vermelho'], 'presencas', 1),
	doApp('De casa', ['casa', 'escudo', 'dourado'], 'presencas', 10),
	doApp('Olhar atento', ['camera', 'hexagono', 'rosa'], 'momentos', 1),
	doApp('Mãos à obra', ['prancheta', 'flamula', 'turquesa'], 'servicos', 1),
	doApp('Coração de servo', ['coracao', 'selo', 'vermelho'], 'servicos', 10),
	doApp('Vestiu a camisa', ['camisa', 'escudo', 'azul'], 'ficha-draft'),
	doApp('Raízes', ['arvore', 'redondo', 'verde'], 'anos', 3),
	doApp('Ninho pronto', ['ninho', 'hexagono', 'dourado'], 'app-pronto'),
	daLideranca(
		'Trouxe um amigo',
		['amigos', 'selo', 'roxo'],
		'Trazer alguém para conhecer a equipe.'
	),
	daLideranca(
		'Mão estendida',
		['maos', 'losango', 'laranja'],
		'Ajudar alguém da equipe na hora em que precisou.'
	)
].map((e, i) => ({ ...e, ordem: i + 1 }));

/** Só para a equipe que ainda não tem nenhum: o que a liderança montou nunca é mexido. */
export async function garantirEmblemasIniciais(banco: Database, teamId: string): Promise<void> {
	const [existente] = await banco
		.select({ id: emblema.id })
		.from(emblema)
		.where(eq(emblema.teamId, teamId))
		.limit(1);
	if (existente) return;
	await banco
		.insert(emblema)
		.values(EMBLEMAS_INICIAIS.map((e) => ({ ...e, teamId })))
		.onConflictDoNothing();
}
