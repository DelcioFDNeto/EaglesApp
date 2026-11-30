/**
 * Cadastro pelo link: opções e regras que o formulário público e o servidor
 * compartilham. Mudar um rótulo aqui muda os dois lados.
 */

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
