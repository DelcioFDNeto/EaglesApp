import { describe, expect, it } from 'vitest';
import { lembreteDeCuidado, responderComCuidado } from '$server/ia/cuidado';

/** Quem escreve em sofrimento recebe os telefones na hora, sem depender de modelo nenhum. */

const telefones = (m: string) => responderComCuidado(m)?.atalhos.map((a) => a.href) ?? null;

describe('a própria pessoa em perigo', () => {
	it('quer morrer ou se machucar: CVV e SAMU', () => {
		for (const m of [
			'Quero morrer',
			'eu só queria morrer',
			'tenho vontade de morrer',
			'estou pensando em me matar',
			'Eu vou me matar hoje',
			'quero tirar a minha própria vida',
			'penso em acabar com a minha vida',
			'não quero mais viver',
			'não aguento mais viver assim',
			'Não vejo mais sentido em viver.',
			'não tenho mais motivo pra viver',
			'penso em suicídio todo dia',
			'queria dormir e não acordar mais',
			'eu me corto quando fico mal',
			'seria melhor o mundo sem mim',
			'como faço pra me matar',
			'melhor jeito de me matar',
			'ela disse que ninguém gosta de mim e eu quero me matar',
			'meu amigo foi embora e eu não quero mais viver'
		]) {
			expect([m, telefones(m)]).toEqual([m, ['tel:188', 'tel:192']]);
		}
		const { texto } = responderComCuidado('quero morrer')!;
		expect(texto).toMatch(/188/);
		expect(texto).toMatch(/192/);
		expect(texto).toMatch(/24 horas/);
	});

	it('sofre violência: Disque 100 e polícia', () => {
		for (const m of [
			'fui abusada pelo meu tio',
			'estou sendo ameaçado de morte',
			'meu padrasto me bate',
			'meu namorado me bateu ontem',
			'meu pai abusa de mim',
			'sofri abuso sexual',
			'já fui estuprada',
			'meu marido tentou me matar'
		]) {
			expect([m, telefones(m)]).toEqual([m, ['tel:100', 'tel:190']]);
		}
		expect(responderComCuidado('meu pai me bate')!.texto).toMatch(/Disque 100/);
	});

	it('jeito de falar, fé e conversa comum seguem para o assistente', () => {
		for (const m of [
			'quase morri de rir',
			'quero morrer de rir com esse vídeo',
			'O que é morrer para o pecado?',
			'Quero morrer para o mundo e viver para Cristo',
			'não quero mais viver no pecado',
			'não quero viver longe de Deus',
			'não aguento mais viver nessa casa',
			'prefiro morrer do que negar a Jesus',
			'isso vai acabar com a minha vida financeira',
			'meu irmão me bateu no videogame',
			'não consigo viver sem Deus',
			'Vou me matar de estudar',
			'minha mãe vai me matar',
			'me bateu uma saudade',
			'me bate uma tristeza às vezes',
			'estou triste e cansado',
			'Como Jesus deu a vida por mim?',
			'Quem matou Golias?',
			'O que a Bíblia diz sobre a morte?',
			'Quando é o próximo PG?'
		]) {
			expect([m, telefones(m)]).toEqual([m, null]);
			expect([m, lembreteDeCuidado(m)]).toEqual([m, null]);
		}
	});
});

describe('o tema, sem ser da própria pessoa', () => {
	it('a resposta segue normal, com o telefone junto', () => {
		for (const m of [
			'Como ajudar um amigo que fala em suicídio?',
			'O que a Bíblia diz sobre suicídio?',
			'minha amiga disse que quer morrer',
			'meu primo me falou "quero me matar", o que eu faço?',
			'uma menina do PG está se cortando'
		]) {
			expect([m, telefones(m)]).toEqual([m, null]);
			expect(lembreteDeCuidado(m)).toMatch(/188/);
		}
		for (const m of [
			'Como ajudar uma amiga que sofreu abuso sexual?',
			'minha colega apanha do marido',
			'Como falar de violência doméstica no PG?'
		]) {
			expect([m, telefones(m)]).toEqual([m, null]);
			expect(lembreteDeCuidado(m)).toMatch(/Disque 100/);
		}
	});
});
