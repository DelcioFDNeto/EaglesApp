/**
 * A ordem da cerimônia: a abertura, opcionalmente a introdução narrativa, os troféus/prêmios do ano,
 * opcionalmente a apresentação geral das categorias da noite e, para cada categoria, o título, os
 * indicados, o suspense e o vencedor, até o encerramento e, se estiverem ligados, os créditos.
 */
export type Etapa =
	| { tipo: 'abertura' }
	| { tipo: 'introducao' }
	| { tipo: 'categorias' }
	| { tipo: 'trofeus' }
	| { tipo: 'trofeu'; indiceTrofeu: number }
	| { tipo: 'categoria' | 'indicados' | 'suspense' | 'vencedor'; indice: number }
	| { tipo: 'encerramento' }
	| { tipo: 'creditos' };

export function montarSequencia(args: {
	temTrofeus: boolean;
	/** Quantidade de troféus do ano (usada quando `trofeusUmPorUm` está ativo). */
	qtdTrofeus?: number;
	/** Exibe cada troféu/conquista em uma etapa individual 3D com foto e descrição. */
	trofeusUmPorUm?: boolean;
	/** Exibe a etapa global de introdução narrativa (ex.: crawl Star Wars ou abertura cinema). */
	temIntroducao?: boolean;
	/** Exibe o painel com todas as categorias da edição antes das premiações. */
	mostrarCategorias?: boolean;
	/** `direto`: a categoria vai do título ao suspense, sem mostrar os indicados. */
	categorias: { registros: number; direto?: boolean }[];
	aPartirDe?: number;
	/** Créditos com cada categoria e quem venceu, depois do encerramento (só se houver categorias). */
	temCreditos?: boolean;
}): Etapa[] {
	const {
		temTrofeus,
		qtdTrofeus = temTrofeus ? 1 : 0,
		trofeusUmPorUm = false,
		temIntroducao = false,
		mostrarCategorias = false,
		categorias,
		aPartirDe,
		temCreditos = false
	} = args;
	// Uma categoria que não existe começa do começo, com a abertura.
	const valida =
		aPartirDe !== undefined &&
		Number.isInteger(aPartirDe) &&
		aPartirDe >= 0 &&
		aPartirDe < categorias.length;
	const seq: Etapa[] = [];
	if (!valida) {
		seq.push({ tipo: 'abertura' });
		if (temIntroducao) seq.push({ tipo: 'introducao' });
		if (temTrofeus) {
			if (trofeusUmPorUm && qtdTrofeus > 0) {
				for (let indiceTrofeu = 0; indiceTrofeu < qtdTrofeus; indiceTrofeu++) {
					seq.push({ tipo: 'trofeu', indiceTrofeu });
				}
			} else {
				seq.push({ tipo: 'trofeus' });
			}
		}
		if (mostrarCategorias && categorias.length > 0) seq.push({ tipo: 'categorias' });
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
	if (temCreditos && categorias.length > 0) seq.push({ tipo: 'creditos' });
	return seq;
}

/** A etapa antes desta, sem passar pelo suspense de novo. No começo, fica no começo. */
export function indiceAnterior(seq: Etapa[], indice: number): number {
	let anterior = indice - 1;
	while (anterior > 0 && seq[anterior]?.tipo === 'suspense') anterior -= 1;
	return Math.max(0, anterior);
}

/** O texto do botão de avançar: o que vem a seguir. Na última etapa não há botão. */
export function rotuloDoAvanco(seq: Etapa[], indice: number): string | null {
	const etapa = seq[indice];
	const proxima = seq[indice + 1];
	switch (etapa?.tipo) {
		case 'abertura':
			return 'Abrir a cortina';
		case 'introducao':
			if (proxima?.tipo === 'trofeus' || proxima?.tipo === 'trofeu') return 'Troféus do ano';
			if (proxima?.tipo === 'categorias') return 'Ver categorias';
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Primeira categoria';
		case 'trofeus':
			if (proxima?.tipo === 'categorias') return 'Ver categorias';
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Primeira categoria';
		case 'trofeu':
			if (proxima?.tipo === 'trofeu') return 'Próximo troféu';
			if (proxima?.tipo === 'categorias') return 'Ver categorias';
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Primeira categoria';
		case 'categorias':
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Primeira categoria';
		case 'categoria':
			return proxima?.tipo === 'suspense' ? 'Revelar vencedor' : 'Mostrar indicados';
		case 'indicados':
			return 'Revelar vencedor';
		case 'suspense':
			return 'Revelando…';
		case 'vencedor':
			return proxima?.tipo === 'encerramento' ? 'Encerrar' : 'Próxima categoria';
		case 'encerramento':
			return proxima?.tipo === 'creditos' ? 'Ver créditos' : null;
		default:
			return null;
	}
}
