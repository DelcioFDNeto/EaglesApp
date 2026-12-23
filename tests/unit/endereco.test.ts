import { describe, expect, it } from 'vitest';
import { caminhoDoEvento, enderecoParaLinks } from '../../src/lib/shared/endereco';

describe('endereço dos links que saem do aparelho', () => {
	it('usa o endereço oficial: no aplicativo nativo a página abre em https://localhost', () => {
		expect(enderecoParaLinks('https://app.exemplo.test', 'https://localhost')).toBe(
			'https://app.exemplo.test'
		);
		expect(enderecoParaLinks('https://app.exemplo.test/', 'https://outro.exemplo.test')).toBe(
			'https://app.exemplo.test'
		);
	});

	it('sem endereço oficial em HTTPS (desenvolvimento), usa o da página', () => {
		expect(enderecoParaLinks(undefined, 'http://192.168.0.10:5173')).toBe(
			'http://192.168.0.10:5173'
		);
		expect(enderecoParaLinks('http://localhost:5173', 'http://192.168.0.10:5173')).toBe(
			'http://192.168.0.10:5173'
		);
		expect(enderecoParaLinks('', 'http://localhost:5173')).toBe('http://localhost:5173');
	});

	it('o caminho do encontro é só o identificador', () => {
		expect(caminhoDoEvento('018f0000-0000-7000-8000-000000000001')).toBe(
			'/eventos/018f0000-0000-7000-8000-000000000001'
		);
	});
});
