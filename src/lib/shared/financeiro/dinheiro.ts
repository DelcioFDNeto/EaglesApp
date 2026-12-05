/**
 * Dinheiro em centavos inteiros (Módulo 09, seção 12.3): nenhum float em soma,
 * subtração ou saldo. Puro, para a API e para a tela.
 */

/**
 * Converte uma entrada textual em reais (ex.: "125,50", "1.200,00", "50") para
 * centavos inteiros sem usar aritmética de ponto flutuante.
 * Retorna `null` se inválido ou <= 0.
 */
export function reaisParaCentavos(valorTexto: string): number | null {
	const limpo = valorTexto
		.trim()
		.replace(/^R\$\s*/i, '')
		.replace(/\s+/g, '');
	if (!limpo) return null;

	// Aceita formato pt-BR (1.234,56) ou ponto decimal (1234.56)
	let normalizado = limpo;
	if (limpo.includes(',')) {
		normalizado = limpo.replace(/\./g, '').replace(',', '.');
	}

	if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) {
		return null;
	}

	const [reaisParte, centavosParte = ''] = normalizado.split('.');
	const reais = Number.parseInt(reaisParte ?? '0', 10);
	const centavos = Number.parseInt(centavosParte.padEnd(2, '0'), 10);

	if (!Number.isSafeInteger(reais) || !Number.isSafeInteger(centavos)) {
		return null;
	}

	const total = reais * 100 + centavos;
	return total > 0 && Number.isSafeInteger(total) ? total : null;
}

/**
 * Formata centavos inteiros para exibição pt-BR (ex.: 12550 -> "R$ 125,50", -500 -> "-R$ 5,00").
 */
export function formatarCentavos(cents: number): string {
	const inteiro = Math.trunc(cents);
	const negativo = inteiro < 0;
	const abs = Math.abs(inteiro);
	const reais = Math.floor(abs / 100);
	const resto = abs % 100;
	const reaisFmt = reais.toLocaleString('pt-BR');
	const restoFmt = String(resto).padStart(2, '0');
	return `${negativo ? '-' : ''}R$ ${reaisFmt},${restoFmt}`;
}
