#!/bin/sh
# Cópia das fotos e vídeos dos momentos para fora da VPS. O backup.sh chama depois do banco.
#
#   midias.sh             espelha o acervo das mídias no destino externo
#   midias.sh restaurar   traz o acervo de volta do destino (ver restaurar.sh)
#
# O acervo (`acervo/` do serviço de mídias: só o que ele gerou, já limpo) vai para
# `<destino>/midias`, criptografado pelo próprio rclone (remoto `crypt`, senha BACKUP_SENHA):
# nomes e conteúdo saem cifrados, e só o que mudou é enviado. O que sumiu do acervo (removido no
# app) vai para `removidas/<DATA>` e sai depois de BACKUP_RETENCAO_REMOTA_DIAS (padrão 90), a
# mesma retenção do banco. A idade conta pela data da pasta, não pela do arquivo: o rclone guarda
# a data original, e uma foto antiga removida hoje sairia do destino no mesmo dia.
#
# Recebe REMOTO (o destino, já configurado pelo backup.sh), BACKUP_SENHA, DATA (AAAA-MM-DD_HHMM),
# MIDIAS_DIR (padrão /midias/acervo) e, se houver, RCLONE_CONFIG.

set -eu

MODO=${1:-copiar}
PASTA=${MIDIAS_DIR:-/midias/acervo}
DATA=${DATA:-$(date +%Y-%m-%d_%H%M)}
RETENCAO=${BACKUP_RETENCAO_REMOTA_DIAS:-90}
ERROS=$(mktemp)
trap 'rm -f "$ERROS"' EXIT

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }
falhar() {
	log "ERRO: $*" >&2
	exit 1
}

# Dias desde 1970-01-01 de uma data AAAA-MM-DD, só com a aritmética do sh (sem `date -d`, que
# muda de uma imagem para outra).
dia_da_data() {
	_ano=${1%%-*}
	_resto=${1#*-}
	_mes=${_resto%%-*}
	_dia=${_resto#*-}
	_mes=${_mes#0}
	_dia=${_dia#0}
	if [ "$_mes" -le 2 ]; then
		_ano=$((_ano - 1))
		_mes=$((_mes + 9))
	else
		_mes=$((_mes - 3))
	fi
	_era=$((_ano / 400))
	_ano=$((_ano - _era * 400))
	echo $((_era * 146097 + _ano * 365 + _ano / 4 - _ano / 100 + (153 * _mes + 2) / 5 + _dia - 1 - 719468))
}

# Remoto `crypt` por variáveis, por cima do destino: nenhuma configuração gravada em disco.
configurar_crypt() {
	export RCLONE_CONFIG_MIDIASCRYPT_TYPE=crypt
	export RCLONE_CONFIG_MIDIASCRYPT_REMOTE="$REMOTO/midias"
	# A senha entra pela entrada padrão, para não aparecer na lista de processos.
	RCLONE_CONFIG_MIDIASCRYPT_PASSWORD=$(printf '%s' "$BACKUP_SENHA" | rclone obscure -)
	export RCLONE_CONFIG_MIDIASCRYPT_PASSWORD
}

case "$MODO" in
	copiar | restaurar) ;;
	*) falhar "uso: midias.sh [restaurar]" ;;
esac

if [ -z "${REMOTO:-}" ]; then
	[ "$MODO" = copiar ] || falhar "sem cópia externa configurada: não há de onde trazer as mídias."
	log "mídias sem cópia externa"
	exit 0
fi
[ -n "${BACKUP_SENHA:-}" ] || falhar "BACKUP_SENHA não definida."

# --- Restauração -------------------------------------------------------------
if [ "$MODO" = restaurar ]; then
	mkdir -p "$PASTA" 2> /dev/null || true
	[ -d "$PASTA" ] && [ -w "$PASTA" ] \
		|| falhar "não dá para gravar em $PASTA: monte o volume das mídias sem ':ro' para restaurar (veja restaurar.sh)."
	configurar_crypt
	log "trazendo as mídias de $REMOTO/midias para $PASTA…"
	rclone copy midiascrypt:atual "$PASTA" || falhar "não foi possível trazer as mídias de $REMOTO."
	# O serviço de mídias roda sem privilégios: os arquivos ficam com o dono da pasta do volume.
	chown -R "$(ls -nd "$(dirname "$PASTA")" | awk '{ print $3 ":" $4 }')" "$PASTA"
	log "mídias restauradas em $PASTA"
	exit 0
fi

# --- Cópia -------------------------------------------------------------------
# A pasta nasce com a primeira mídia pronta: antes disso não há o que copiar.
if [ ! -d "$PASTA" ]; then
	log "nenhuma mídia para copiar ($PASTA ainda não existe)"
	exit 0
fi

configurar_crypt
log "sincronizando as mídias com $REMOTO/midias…"
rclone sync "$PASTA" midiascrypt:atual --backup-dir "midiascrypt:removidas/$DATA" \
	|| falhar "a sincronização das mídias com $REMOTO falhou."

# Retenção das removidas, pela data no nome da pasta.
if LISTA=$(rclone lsf --dirs-only midiascrypt:removidas 2> "$ERROS"); then
	:
else
	codigo=$?
	# 3 é "pasta não encontrada": nada foi removido até hoje.
	if [ "$codigo" -ne 3 ]; then
		cat "$ERROS" >&2
		falhar "não foi possível listar as mídias removidas em $REMOTO."
	fi
	LISTA=""
fi

HOJE=$(dia_da_data "${DATA%%_*}")
set -f
for item in $LISTA; do
	nome=${item%/}
	case "$nome" in
		[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]_[0-9][0-9][0-9][0-9]) ;;
		*) continue ;;
	esac
	if [ $((HOJE - $(dia_da_data "${nome%%_*}"))) -gt "$RETENCAO" ]; then
		rclone purge "midiascrypt:removidas/$nome" \
			|| falhar "não foi possível apagar as mídias removidas em $nome."
		log "mídias removidas em ${nome%%_*} apagadas do destino (mais de $RETENCAO dias)"
	fi
done
set +f

log "mídias copiadas para $REMOTO/midias"
