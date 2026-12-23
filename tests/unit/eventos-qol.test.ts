import { describe, expect, it } from 'vitest';
import {
	extrairLocalDeUrlMaps,
	formatarCep,
	formatarEnderecoCep,
	normalizarCep,
	urlAbrirNoMapa,
	validarUrlLocal
} from '../../src/lib/shared/local-evento';
import {
	gerarArquivoIcs,
	nomeArquivoIcs,
	urlGoogleAgenda
} from '../../src/lib/shared/calendario-ics';
import { textoPadraoConvite } from '../../src/lib/shared/convite';
import {
	OPCOES_PADRAO,
	paraApi,
	somarMinutosLocal,
	sugerirProximaSemana,
	validar,
	type DadosFormulario
} from '../../src/lib/eventos/formulario';
import { gerarTextoEventoLocal } from '../../src/lib/server/ia/motor';

const formBase = (extra: Partial<DadosFormulario> = {}): DadosFormulario => ({
	title: 'PG de sexta',
	eventTypeId: 'tipo-1',
	groupId: '',
	inicio: '2026-12-18T19:00',
	fim: '',
	location: 'Rua das Acácias, 100 - Centro',
	locationUrl: '',
	responsiblePersonId: '',
	description: '',
	rsvpEnabled: true,
	rsvpOptions: [...OPCOES_PADRAO],
	audienceScope: 'all',
	audienceGroupIds: [],
	audiencePersonIds: [],
	...extra
});

describe('local-evento (CEP e Google Maps)', () => {
	it('normaliza e formata CEP', () => {
		expect(normalizarCep('12.345-678')).toBe('12345678');
		expect(formatarCep('12345678')).toBe('12345-678');
		expect(formatarCep('1234')).toBe('1234');
	});

	it('monta endereço legível a partir do ViaCEP', () => {
		expect(
			formatarEnderecoCep({
				logradouro: 'Rua das Acácias',
				bairro: 'Centro',
				cidade: 'Belém',
				uf: 'pa'
			})
		).toBe('Rua das Acácias - Centro, Belém/PA');
		expect(formatarEnderecoCep({ logradouro: null, bairro: null, cidade: 'Belém', uf: 'PA' })).toBe(
			'Belém/PA'
		);
	});

	it('valida apenas URLs http(s) seguras e sem credenciais', () => {
		expect(validarUrlLocal('https://maps.app.goo.gl/abc123')).toBe(
			'https://maps.app.goo.gl/abc123'
		);
		expect(validarUrlLocal('javascript:alert(1)')).toBeNull();
		expect(validarUrlLocal('https://user:pass@maps.google.com')).toBeNull();
		expect(validarUrlLocal('nao-e-url')).toBeNull();
		expect(validarUrlLocal('')).toBeNull();
	});

	it('extrai endereço de link completo do Google Maps e ignora coordenadas/links curtos', () => {
		expect(
			extrairLocalDeUrlMaps(
				'https://www.google.com/maps/place/Rua+das+Ac%C3%A1cias,+100+-+Centro/@-1.45,-48.50,17z'
			)
		).toBe('Rua das Acácias, 100 - Centro');
		expect(extrairLocalDeUrlMaps('https://maps.google.com/?q=Av+Nazare+500')).toBe('Av Nazare 500');
		expect(extrairLocalDeUrlMaps('https://maps.google.com/?q=-1.45,-48.50')).toBeNull();
		expect(extrairLocalDeUrlMaps('https://maps.app.goo.gl/abc123')).toBeNull();
	});

	it('gera link de abrir no mapa priorizando localUrl e caindo para busca por endereço', () => {
		expect(urlAbrirNoMapa('Rua X', 'https://maps.app.goo.gl/abc')).toBe(
			'https://maps.app.goo.gl/abc'
		);
		expect(urlAbrirNoMapa('Rua das Acácias, 100', null)).toBe(
			'https://www.google.com/maps/search/?api=1&query=Rua%20das%20Ac%C3%A1cias%2C%20100'
		);
		expect(urlAbrirNoMapa('', null)).toBeNull();
	});
});

describe('calendario-ics e convite com mapa', () => {
	it('gera arquivo .ics válido (RFC 5545) com duração padrão de 2h e escape correto', () => {
		const ics = gerarArquivoIcs(
			{
				id: 'ev-1',
				titulo: 'PG, Comunhão; Oração',
				inicio: '2026-12-18T22:00:00.000Z',
				local: 'Rua das Acácias, 100',
				localUrl: 'https://maps.app.goo.gl/abc',
				descricao: 'Linha 1\nLinha 2'
			},
			new Date('2026-12-11T15:00:00.000Z')
		);
		expect(ics).toContain('BEGIN:VCALENDAR\r\n');
		expect(ics).toContain('DTSTART:20261218T220000Z\r\n');
		expect(ics).toContain('DTEND:20261219T000000Z\r\n');
		expect(ics).toContain('SUMMARY:PG\\, Comunhão\\; Oração\r\n');
		expect(ics).toContain('LOCATION:Rua das Acácias\\, 100\r\n');
		expect(ics).toContain('Mapa: https://maps.app.goo.gl/abc');
		expect(ics).toContain('END:VCALENDAR\r\n');
	});

	it('gera link do Google Agenda e nome seguro de arquivo .ics', () => {
		const url = urlGoogleAgenda({
			id: 'ev-1',
			titulo: 'Reencontro Outside',
			inicio: '2026-12-18T22:00:00.000Z',
			fim: '2026-12-19T01:00:00.000Z',
			local: 'Salão Principal'
		});
		expect(url).toContain('https://calendar.google.com/calendar/render?');
		expect(url).toContain('dates=20261218T220000Z%2F20261219T010000Z');
		expect(nomeArquivoIcs('Reencontro Outside — Edição 2026!')).toBe(
			'reencontro-outside-edicao-2026.ics'
		);
	});

	it('texto padrão do convite inclui linha do Mapa só quando há localUrl', () => {
		const semMapa = textoPadraoConvite({
			titulo: 'PG',
			inicio: '2026-12-18T22:00:00.000Z',
			local: 'Casa do Fulano',
			ehPg: true,
			agora: new Date('2026-12-11T18:00:00.000Z')
		});
		expect(semMapa).not.toContain('🗺️ Mapa:');

		const comMapa = textoPadraoConvite({
			titulo: 'PG',
			inicio: '2026-12-18T22:00:00.000Z',
			local: 'Casa do Fulano',
			localUrl: 'https://maps.app.goo.gl/xyz',
			ehPg: true,
			agora: new Date('2026-12-11T18:00:00.000Z')
		});
		expect(comMapa).toContain('🗺️ Mapa: https://maps.app.goo.gl/xyz');
	});
});

describe('atalhos do formulário e validação de locationUrl', () => {
	it('soma minutos corretamente para atalhos de duração', () => {
		expect(somarMinutosLocal('2026-12-18T19:00', 90)).toBe('2026-12-18T20:30');
		expect(somarMinutosLocal('2026-12-18T19:00', 120)).toBe('2026-12-18T21:00');
		expect(somarMinutosLocal('', 120)).toBe('');
	});

	it('sugere +7 dias preservando a duração ao duplicar evento', () => {
		const res = sugerirProximaSemana(
			'2026-12-18T22:00:00.000Z',
			'2026-12-19T00:00:00.000Z',
			new Date('2026-12-11T15:00:00.000Z')
		);
		expect(res.inicio).toBeTruthy();
		expect(res.fim).toBeTruthy();
		const diff = new Date(res.fim).getTime() - new Date(res.inicio).getTime();
		expect(diff).toBe(2 * 60 * 60 * 1000);
	});

	it('valida e envia locationUrl em paraApi', () => {
		expect(
			validar(formBase({ locationUrl: 'javascript:alert(1)' }), { podeSemGrupo: true }).locationUrl
		).toBeDefined();
		expect(
			validar(formBase({ locationUrl: 'https://maps.app.goo.gl/ok' }), { podeSemGrupo: true })
		).toEqual({});
		expect(
			paraApi(formBase({ locationUrl: 'https://maps.app.goo.gl/ok' }), 'criar').locationUrl
		).toBe('https://maps.app.goo.gl/ok');
		expect(paraApi(formBase({ locationUrl: '' }), 'editar').locationUrl).toBeNull();
	});
});

describe('gerarTextoEventoLocal (variações sempre diferentes)', () => {
	it('gera convites diferentes a cada clique preservando data, horário, local e mapa', () => {
		const base = {
			tipo: 'convite' as const,
			titulo: 'PG de Sexta',
			ehPg: true,
			inicio: '2026-12-18T22:00:00.000Z',
			local: 'Rua das Acácias, 100 - Centro (Casa do Fulano)',
			localUrl: 'https://maps.app.goo.gl/casa-exemplo',
			tom: 'acolhedor' as const,
			agora: new Date('2026-12-11T18:00:00.000Z')
		};

		const v1 = gerarTextoEventoLocal({ ...base, variacao: 0 });
		const v2 = gerarTextoEventoLocal({ ...base, variacao: 1, textoAnterior: v1, anteriores: [v1] });
		const v3 = gerarTextoEventoLocal({
			...base,
			variacao: 2,
			textoAnterior: v2,
			anteriores: [v1, v2]
		});

		expect(new Set([v1, v2, v3]).size).toBe(3);
		for (const v of [v1, v2, v3]) {
			expect(v).toContain('📅 Data: Sexta-feira, 18/12');
			expect(v).toContain('⏰ Horário: 19h');
			expect(v).toContain('📍 Local: Rua das Acácias, 100 - Centro (Casa do Fulano)');
			expect(v).toContain('🗺️ Mapa: https://maps.app.goo.gl/casa-exemplo');
		}
	});

	it('gera descrições diferentes entre si para qualquer tipo de evento', () => {
		const base = {
			tipo: 'descricao' as const,
			titulo: 'Reencontro Outside',
			tipoEvento: 'Reencontro Outside',
			ehPg: false,
			local: 'Salão Principal',
			tom: 'animado' as const
		};
		const d1 = gerarTextoEventoLocal({ ...base, variacao: 0 });
		const d2 = gerarTextoEventoLocal({ ...base, variacao: 1, textoAnterior: d1, anteriores: [d1] });
		expect(d1).not.toBe(d2);
		expect(d1.length).toBeGreaterThan(20);
	});
});
