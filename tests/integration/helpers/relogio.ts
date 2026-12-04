import { vi } from 'vitest';

/**
 * Relógio fixo num horário de Brasília para testes que passam por
 * `notificarPessoa`: a janela de silêncio (22h–7h BRT) segura os avisos, e um
 * teste que usa a hora real falha à noite (em CI e em máquinas em UTC).
 *
 * Só `Date` é trocado, e ele continua andando: timers, promessas e o PGlite
 * seguem reais. Devolva o relógio com `vi.useRealTimers()`.
 */
export function fixarHoraEmBrasilia(hora: number, agora = new Date()): Date {
	const dia = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'America/Sao_Paulo',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(agora);
	const instante = new Date(`${dia}T${String(hora).padStart(2, '0')}:00:00-03:00`);
	vi.useFakeTimers({ now: instante, toFake: ['Date'], shouldAdvanceTime: true });
	return instante;
}
