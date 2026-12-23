# Fotos sem localização — design

**Data:** 22/12/2026
**Situação:** aprovado e implementado em 22/12/2026

## 1. Por quê

A foto tirada no celular pode levar junto o lugar, a data e o aparelho. As imagens dos eventos já perdem isso no serviço de mídias, mas a foto de comprovante e a de termo assinado são guardadas como chegam (`docs/07`, B1). Quem baixa o arquivo pode ler onde ela foi tirada: a casa de quem fez a compra, ou a da família que assinou o termo.

O aparelho só refaz a foto que passa de 3 MB. A menor vai inteira.

## 2. O que foi aprovado

| #   | Decisão                                                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | A foto **nova** de comprovante ou termo sai sem lugar, data e aparelho antes de ser guardada.                                                                                                           |
| D2  | Quem limpa é o **serviço de mídias**, como nas imagens dos anexos. Se ele estiver desligado ou fora do ar, **a própria API limpa**: o envio não para.                                                   |
| D3  | As fotos **já guardadas** (comprovantes, termos e imagens dos anexos de evento) são limpas sozinhas depois do deploy. Só muda a que tem dados escondidos. A troca não tem volta.                        |
| D4  | **Perfil, Hall e ficha do cadastro:** o WebP pequeno, que passava com a localização, também é refeito. A foto que o servidor não consegue abrir é recusada, com aviso; antes, era guardada assim mesmo. |
| D5  | Nada muda nas telas. **PDF continua como vem.**                                                                                                                                                         |

## 3. Abordagens

- **Serviço de mídias, com a API de reserva (escolhida).** A imagem é refeita no container isolado, e o comprovante não passa a depender dele. Custo: com o serviço desligado, quem abre a imagem é a API, como já faz com a foto de perfil.
- **Só o serviço de mídias**, como nos anexos. Mais isolado, mas sem o serviço no ar ninguém anexaria um comprovante, o que hoje funciona.
- **Só apagar os dados, sem refazer a imagem.** Ela ficaria idêntica, mas o app teria de entender por dentro três formatos de arquivo, e nada garantiria que o resto é mesmo uma imagem.

Para as guardadas, a alternativa era não mexer nelas. Elas continuariam com a localização.

## 4. Decisões de construção (minhas, ajustáveis)

- **Uma coluna nova, `file_asset.limpa_em` (migração `0048`):** diz quando a foto foi limpa ou conferida. Sem ela, a rotina leria todos os arquivos a cada rodada.
- **Quando a limpeza das guardadas roda:** um minuto depois de a API subir e a cada 6 horas, uma foto por vez, junto com a limpeza que já existe.
- **Como sabe que há dados escondidos:** procura nos bytes as marcas que os três formatos usam para guardar esses dados (EXIF, XMP, IPTC e os textos do PNG), sem abrir a imagem.
- **O endereço da foto não muda**, então o lançamento e o consentimento continuam apontando para ela. Mudam o tamanho e, às vezes, o formato e a extensão do nome.
- **Foto guardada que não abre** fica como está e aparece na contagem do log.
- **Tamanho da foto limpa:** o lado maior vai até 4096 px, como já era nos anexos. A imagem comprida (a captura de tela com rolagem) é a exceção: só encolhe se o lado menor passar de 2048 px. Com o limite antigo, uma de 1080×20000 sairia com 221 px de largura e a letra borrada, e a troca das guardadas não tem volta. Vale para comprovante, termo e anexo.
- **Na API de reserva**, a foto vira WebP com a mesma regra de tamanho e compressão rápida: na mais forte, uma foto de 12 MP levava mais de 7 segundos; assim, menos de 1. Se não couber em 3 MB, diminui de lado até caber.
- **O que é "não abre":** a regra do serviço de mídias. O aviso é o mesmo, venha do serviço ou da API: "Não foi possível abrir esta foto. Tire outra ou escolha um arquivo diferente." Um defeito que os programas toleram, relatado em fotos de celulares Samsung, não barra a foto; arquivo cortado, sim.
- **Imagem de anexo continua só no serviço de mídias** (E-17). Se ele estiver desligado, as guardadas esperam a próxima rodada, e o log diz quantas são.
- **Anexo pela rota geral de arquivos é recusado**, como já era a arte do convite. Nenhuma tela mandava por ali, e o arquivo não abria para ninguém.

## 5. Fora do escopo

- PDF: pode trazer autor e programa, que não são o lugar da foto.
- Fotos de perfil, do Hall e das fichas **já guardadas**: já eram refeitas, menos o WebP pequeno. Se alguém enviou um com localização, ele fica como está.
- As cópias de segurança feitas antes da limpeza: guardam as fotos como estavam, até vencerem.
- A redução no aparelho: a foto com mais de 3 MB continua sendo reduzida antes do envio, com o lado maior em até 2560 px, inclusive a captura comprida.

## 6. Plano

1. **Foto nova** de comprovante e termo.
2. **Fotos já guardadas:** migração e rotina periódica.
3. **Perfil, Hall e ficha.**
4. **Fechamento:** teste de navegador, documentos, verificação completa.

Cada parte começa pelo teste que falha.
