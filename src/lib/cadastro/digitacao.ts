/**
 * O que acontece enquanto a pessoa digita na ficha: as barras da data, os
 * parênteses do celular, a vírgula da altura.
 *
 * Regra de todas as máscaras: o separador só aparece quando há número depois
 * dele. Assim, apagar sempre anda e ninguém fica preso numa barra.
 */

import { normalizarTelefone } from '$shared/telefone';

const soDigitos = (v: string) => v.replace(/\D/g, '');

// --- Data de nascimento -----------------------------------------------------

/**
 * "10052002" → "10/05/2002". Aceita também "5/3/2001" e a data do preenchimento
 * automático (AAAA-MM-DD). `apagando`: não completa zeros enquanto se corrige.
 */
export function mascararData(bruto: string, apagando = false): string {
	let v = bruto.trim();
	const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
	if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
	// A barra digitada depois de um número só completa o zero: "5/" é dia 05.
	if (!apagando) v = v.replace(/^(\d)\D/, '0$1/').replace(/^(\d\d)\D(\d)\D/, '$1/0$2/');
	const d = soDigitos(v).slice(0, 8);
	return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
}

/** Do campo para a ficha: AAAA-MM-DD quando completa; antes disso, o que foi digitado. */
export function dataDoCampo(texto: string): string {
	const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
	return m ? `${m[3]}-${m[2]}-${m[1]}` : texto;
}

/** Da ficha para o campo. */
export function campoDaData(valor: string): string {
	return mascararData(valor);
}

// --- Celular e CEP ----------------------------------------------------------

/** "(91) 98888-7766" para celular, "(91) 3333-4444" para fixo. */
export function mascararCelular(bruto: string): string {
	const d = normalizarTelefone(soDigitos(bruto).replace(/^0+/, '')).slice(0, 11);
	if (!d) return '';
	if (d.length <= 2) return `(${d}`;
	const numero = d.slice(2);
	// Celular começa por 9: o traço já nasce no lugar e não pula no último número.
	const corte = numero[0] === '9' || numero.length > 8 ? 5 : 4;
	const fim = numero.slice(corte);
	return `(${d.slice(0, 2)}) ${numero.slice(0, corte)}${fim && `-${fim}`}`;
}

export function mascararCep(bruto: string): string {
	const d = soDigitos(bruto).slice(0, 8);
	return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

// --- Altura e peso ----------------------------------------------------------

/** "175" e "1,75" viram "1,75": quem pensa em metro ou em centímetro acerta. */
export function mascararAltura(bruto: string): string {
	const d = soDigitos(bruto).slice(0, 3);
	return d.length > 1 ? `${d[0]},${d.slice(1)}` : d;
}

/** "1,75" ou "175" → 175. Vazio → null; o que não é número → NaN. */
export function alturaEmCm(texto: string): number | null {
	const t = texto.trim();
	if (!t) return null;
	const n = Number(t.replace(',', '.'));
	return /[.,]/.test(t) ? Math.round(n * 100) : n;
}

/** Até três números e uma casa depois da vírgula. */
export function mascararPeso(bruto: string): string {
	const v = bruto.replace(/\./g, ',').replace(/[^\d,]/g, '');
	const [inteiro = '', ...resto] = v.split(',');
	const decimal = v.includes(',') ? `,${resto.join('').slice(0, 1)}` : '';
	return `${inteiro.slice(0, 3)}${decimal}`;
}

// --- Cursor -----------------------------------------------------------------

/** Quantos números há antes da posição `ate`. */
export function contarDigitos(texto: string, ate: number): number {
	return soDigitos(texto.slice(0, ate)).length;
}

/** A posição logo depois do n-ésimo número do texto já mascarado. */
export function cursorDepoisDe(texto: string, n: number): number {
	if (n <= 0) return 0;
	let vistos = 0;
	for (let i = 0; i < texto.length; i++) {
		if (/\d/.test(texto[i]!) && ++vistos === n) return i + 1;
	}
	return texto.length;
}
