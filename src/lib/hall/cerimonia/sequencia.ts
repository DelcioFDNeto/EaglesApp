/**
 * A ordem da cerimônia: a abertura, os troféus do ano e, para cada categoria, o título, os
 * indicados, o suspense e o vencedor, até o encerramento.
 */
export type Etapa =
	| { tipo: 'abertura' }
	| { tipo: 'trofeus' }
	| { tipo: 'categoria' | 'indicados' | 'suspense' | 'vencedor'; indice: number }
	| { tipo: 'encerramento' };

export function montarSequencia(args: {
	temTrofeus: boolean;
	/** `direto`: a categoria vai do título ao suspense, sem mostrar os indicados. */
	categorias: { registros: number; direto?: boolean }[];
	aPartirDe?: number;
}): Etapa[] {
	const { temTrofeus, categorias, aPartirDe } = args;
	// Uma categoria que não existe começa do começo, com a abertura.
	const valida =
		aPartirDe !== undefined &&
		Number.isInteger(aPartirDe) &&
		aPartirDe >= 0 &&
		aPartirDe < categorias.length;
	const seq: Etapa[] = [];
	if (!valida) {
		seq.push({ tipo: 'abertura' });
		if (temTrofeus) seq.push({ tipo: 'trofeus' });
	}
	for (let indice = valida ? aPartirDe : 0; indice < categorias.length; indice++) {
		seq.push({ tipo: 'categoria', indice });
		// Com um registro só (o título direto) não há indicados para mostrar; com a
		// revelação direta, eles ficam escondidos até o fim.
		const { registros, direto } = categorias[indice]!;
		if (registros >= 2 && !direto) seq.push({ tipo: 'indicados', indice });
		seq.push({ tipo: 'suspense', indice });
		seq.push({ tipo: 'vencedor', indice });
	}
	seq.push({ tipo: 'encerramento' });
	return seq;
}

/** A etapa antes desta, sem passar pelo suspense de novo. No começo, fica no começo. */
export function indiceAnterior(seq: Etapa[], indice: number): number {
	let anterior = indice - 1;
	while (anterior > 0 && seq[anterior]?.tipo === 'suspense') anterior -= 1;
	return Math.max(0, anterior);
}

/** O texto do botão de avançar: o que vem a seguir. No encerramento não há botão. */
export function rotuloDoAvanco(seq: Etapa[], indice: number): string | null {
	const etapa = seq[indice];
	const proxima = seq[indice + 1];
	switch (etapa?.tipo) {
		case 'abertura':
			return 'Abrir a cortina';
		case 'trofeus':
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Primeira categoria';
		case 'categoria':
			return proxima?.tipo === 'suspense' ? 'Revelar vencedor' : 'Mostrar indicados';
		case 'indicados':
			return 'Revelar vencedor';
		case 'suspense':
			return 'Revelando…';
		case 'vencedor':
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Próxima categoria';
		default:
			return null;
	}
}
