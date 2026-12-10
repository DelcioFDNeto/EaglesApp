import { spawnSync } from 'node:child_process';
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * Cópia das fotos e vídeos para fora da VPS (deploy/backup/midias.sh), com um rclone de mentira
 * no PATH: ele anota cada chamada e o remoto crypt do momento, responde OBSCURECIDO ao
 * `obscure`, lista as pastas de removidas que o teste mandar e falha no comando pedido.
 */
const PASTA_SCRIPTS = resolve(__dirname, '../../deploy/backup');
const MIDIAS_SH = join(PASTA_SCRIPTS, 'midias.sh');

const RCLONE_FALSO = `#!/bin/sh
if [ "$1" = obscure ]; then
	[ "$2" = - ] && cat > "$REGISTRO.senha"
	echo OBSCURECIDO
	exit 0
fi
printf '%s\\n' "$*" >> "$REGISTRO"
printf '%s|%s|%s\\n' "$RCLONE_CONFIG_MIDIASCRYPT_TYPE" "$RCLONE_CONFIG_MIDIASCRYPT_REMOTE" \\
	"$RCLONE_CONFIG_MIDIASCRYPT_PASSWORD" >> "$REGISTRO.remoto"
[ "$1" = "\${FALHAR_EM:-}" ] && exit 1
if [ "$1" = lsf ]; then
	[ -n "\${REMOVIDAS_AUSENTE:-}" ] && exit 3
	printf '%s\\n' \${REMOVIDAS:-}
fi
exit 0
`;

let pasta: string;
let registro: string;
let acervo: string;

beforeEach(() => {
	pasta = mkdtempSync(join(tmpdir(), 'backup-midias-'));
	mkdirSync(join(pasta, 'bin'));
	writeFileSync(join(pasta, 'bin', 'rclone'), RCLONE_FALSO);
	chmodSync(join(pasta, 'bin', 'rclone'), 0o755);
	registro = join(pasta, 'chamadas.log');
	acervo = join(pasta, 'midias', 'acervo');
	mkdirSync(acervo, { recursive: true });
});

afterEach(() => {
	rmSync(pasta, { recursive: true, force: true });
});

function rodar(env: Record<string, string>, argumentos: string[] = []) {
	return spawnSync('sh', [MIDIAS_SH, ...argumentos], {
		encoding: 'utf8',
		env: {
			PATH: `${join(pasta, 'bin')}:${process.env.PATH}`,
			REGISTRO: registro,
			BACKUP_SENHA: 'senha-do-backup-com-mais-de-16',
			DATA: '2026-12-10_0300',
			MIDIAS_DIR: acervo,
			...env
		}
	});
}

const chamadas = () =>
	existsSync(registro) ? readFileSync(registro, 'utf8').trim().split('\n') : [];

describe('midias.sh — cópia das mídias', () => {
	it('sem destino, avisa e não chama o rclone', () => {
		const r = rodar({ REMOTO: '' });
		expect(r.status, r.stderr).toBe(0);
		expect(r.stdout).toContain('mídias sem cópia externa');
		expect(chamadas()).toEqual([]);
	});

	it('com destino, sincroniza criptografado e guarda os removidos por 90 dias', () => {
		const r = rodar({
			REMOTO: 'b2:balde/eagles',
			// 91, 90 e 9 dias antes de DATA; e uma pasta que não é de data, que fica.
			REMOVIDAS: '2026-09-10_0300/ 2026-09-11_0300/ 2026-12-01_0300/ outra-pasta/'
		});
		expect(r.status, r.stderr).toBe(0);
		expect(chamadas()).toEqual([
			`sync ${acervo} midiascrypt:atual --backup-dir midiascrypt:removidas/2026-12-10_0300`,
			'lsf --dirs-only midiascrypt:removidas',
			'purge midiascrypt:removidas/2026-09-10_0300'
		]);
		// O remoto crypt aponta para <REMOTO>/midias, com a senha do backup obscurecida…
		expect(readFileSync(`${registro}.remoto`, 'utf8').trim().split('\n')).toEqual(
			Array(3).fill('crypt|b2:balde/eagles/midias|OBSCURECIDO')
		);
		// …que chega ao rclone pela entrada, não pela linha de comando (visível no ps).
		expect(readFileSync(`${registro}.senha`, 'utf8')).toBe('senha-do-backup-com-mais-de-16');
	});

	it('a retenção das removidas é a mesma do banco (BACKUP_RETENCAO_REMOTA_DIAS)', () => {
		const r = rodar({
			REMOTO: 'b2:balde/eagles',
			BACKUP_RETENCAO_REMOTA_DIAS: '8',
			REMOVIDAS: '2026-12-01_0300/ 2026-12-02_0300/'
		});
		expect(r.status, r.stderr).toBe(0);
		expect(chamadas().slice(2)).toEqual(['purge midiascrypt:removidas/2026-12-01_0300']);
	});

	it('sem nada removido ainda (a pasta não existe no destino), segue sem erro', () => {
		const r = rodar({ REMOTO: 'b2:balde/eagles', REMOVIDAS_AUSENTE: '1' });
		expect(r.status, r.stderr).toBe(0);
		expect(chamadas()).toHaveLength(2);
	});

	it('sem a pasta do acervo (nenhuma mídia pronta ainda), avisa e não chama o rclone', () => {
		const r = rodar({ REMOTO: 'b2:balde/eagles', MIDIAS_DIR: join(pasta, 'nao-existe') });
		expect(r.status, r.stderr).toBe(0);
		expect(r.stdout).toContain('nenhuma mídia para copiar');
		expect(chamadas()).toEqual([]);
	});

	it('rclone falhando faz o script sair com erro', () => {
		const r = rodar({ REMOTO: 'b2:balde/eagles', FALHAR_EM: 'sync' });
		expect(r.status).not.toBe(0);
		expect(chamadas()).toEqual([expect.stringMatching(/^sync /)]);
	});

	it('falha ao listar ou ao apagar as removidas também sai com erro', () => {
		for (const comando of ['lsf', 'purge']) {
			rmSync(registro, { force: true });
			const r = rodar({
				REMOTO: 'b2:balde/eagles',
				FALHAR_EM: comando,
				REMOVIDAS: '2026-01-01_0300/'
			});
			expect(r.status, comando).not.toBe(0);
			// A falha veio do passo certo (e não, por exemplo, de o script nem rodar).
			expect(chamadas().at(-1), comando).toMatch(new RegExp(`^${comando} `));
		}
	});

	it('restaurar copia o acervo criptografado de volta para a pasta das mídias', () => {
		const r = rodar({ REMOTO: 'b2:balde/eagles' }, ['restaurar']);
		expect(r.status, r.stderr).toBe(0);
		expect(chamadas()).toEqual([`copy midiascrypt:atual ${acervo}`]);
		expect(readFileSync(`${registro}.remoto`, 'utf8').trim()).toBe(
			'crypt|b2:balde/eagles/midias|OBSCURECIDO'
		);
	});

	it('restaurar sem destino externo falha com o motivo', () => {
		const r = rodar({ REMOTO: '' }, ['restaurar']);
		expect(r.status).not.toBe(0);
		expect(r.stderr).toContain('sem cópia externa configurada');
		expect(chamadas()).toEqual([]);
	});
});

describe('scripts do backup', () => {
	it('backup.sh, restaurar.sh e midias.sh passam no sh -n', () => {
		for (const script of ['backup.sh', 'restaurar.sh', 'midias.sh']) {
			const r = spawnSync('sh', ['-n', join(PASTA_SCRIPTS, script)], { encoding: 'utf8' });
			expect(r.status, `${script}: ${r.stderr}`).toBe(0);
		}
	});

	it('o backup copia as mídias depois de o banco chegar ao destino e antes de marcar sucesso', () => {
		const backup = readFileSync(join(PASTA_SCRIPTS, 'backup.sh'), 'utf8');
		const copia = backup.indexOf('"$(dirname "$0")/midias.sh" || falhar');
		expect(copia).toBeGreaterThan(-1);
		expect(copia).toBeGreaterThan(backup.indexOf('log "cópia externa conferida"'));
		expect(copia).toBeLessThan(backup.indexOf('ultimo-sucesso.txt"'));
		expect(backup).toContain('falhar "a cópia das mídias falhou."');
		expect(readFileSync(join(PASTA_SCRIPTS, 'Dockerfile'), 'utf8')).toContain(
			'COPY deploy/backup/midias.sh /usr/local/bin/midias.sh'
		);
	});
});
