import { beforeEach, describe, expect, it } from 'vitest';
import {
	checkRateLimit,
	devolverTentativa,
	resetRateLimits,
	type RateLimitRule
} from '../../src/lib/server/auth/ratelimit';

const REGRA: RateLimitRule = { limit: 3, windowSeconds: 60, blockSeconds: 600 };

describe('limite de tentativas', () => {
	beforeEach(() => resetRateLimits());

	it('tentativa devolvida não conta', () => {
		for (let i = 0; i < 10; i++) {
			expect(checkRateLimit('a', REGRA).allowed).toBe(true);
			devolverTentativa('a');
		}
	});

	it('devolve só a última: as outras continuam contando', () => {
		checkRateLimit('a', REGRA);
		checkRateLimit('a', REGRA);
		checkRateLimit('a', REGRA);
		devolverTentativa('a');
		expect(checkRateLimit('a', REGRA).allowed).toBe(true);
		expect(checkRateLimit('a', REGRA).allowed).toBe(false);
	});

	it('não libera quem já está bloqueado, nem quebra sem tentativa nenhuma', () => {
		devolverTentativa('ninguem');
		for (let i = 0; i < 4; i++) checkRateLimit('b', REGRA);
		devolverTentativa('b');
		expect(checkRateLimit('b', REGRA).allowed).toBe(false);
	});
});
